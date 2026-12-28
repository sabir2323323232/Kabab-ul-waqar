import React, { useEffect, useRef, useState } from 'react';
import {
  PoolBall,
  PoolBallGroup,
  PoolCueDef,
  PoolMode,
  PoolShotRecord,
  PoolStats,
  PoolTableDef,
} from '../../types/models';
import {
  applyCueShot,
  areBallsMoving,
  BALL_COLORS,
  BALL_R,
  cloneBalls,
  computeAimPreview,
  findSafeCueBallSpot,
  isValidCuePlacement,
  planBotPoolShot,
  POCKETS,
  resolvePoolShot,
  ShotResolution,
  stepPoolPhysics,
  StepEvents,
  TABLE_H,
  TABLE_W,
} from '../../game/poolPhysics';
import { poolAudio } from '../../game/poolAudio';

interface PoolCanvasProps {
  mode: PoolMode;
  tableTheme: PoolTableDef;
  cueDef: PoolCueDef;
  cueStats: PoolStats;
  initialBalls: PoolBall[];
  ballsSyncKey: string; // changes when authoritative remote balls replace local state
  isMyTurn: boolean;
  isBotTurn: boolean;
  activeBotDifficulty?: 'easy' | 'medium' | 'pro';
  activeShooterGroup: PoolBallGroup;
  myGroup?: PoolBallGroup;
  groupsAssigned: boolean;
  ballInHand: boolean;
  spinX: number;
  spinY: number;
  paused?: boolean;
  remoteShot?: PoolShotRecord | null;
  onShotStart?: (shot: Omit<PoolShotRecord, 'seq' | 'shooterId' | 'ts'>) => void;
  onShotSettled: (result: {
    balls: PoolBall[];
    resolution: ShotResolution;
    pottedIds: number[];
    wasBot: boolean;
  }) => void;
  onPowerChange?: (power01: number) => void;
  powerTriggerRef?: React.MutableRefObject<((power01: number) => void) | null>;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

const RAIL_PAD = 28;
// Upright straight portrait table (width = TABLE_H, height = TABLE_W)
const LOGICAL_W = TABLE_H + RAIL_PAD * 2;
const LOGICAL_H = TABLE_W + RAIL_PAD * 2;

export function PoolCanvas({
  mode,
  tableTheme,
  cueDef,
  cueStats,
  initialBalls,
  ballsSyncKey,
  isMyTurn,
  isBotTurn,
  activeBotDifficulty = 'medium',
  activeShooterGroup,
  myGroup = 'any',
  groupsAssigned,
  ballInHand,
  spinX,
  spinY,
  paused = false,
  remoteShot,
  onShotStart,
  onShotSettled,
  onPowerChange,
  powerTriggerRef,
}: PoolCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [draggingPower, setDraggingPower] = useState(false);
  const [powerDisplay, setPowerDisplay] = useState(0);

  // Refs for 60Hz loop decoupling
  const ballsRef = useRef<PoolBall[]>(cloneBalls(initialBalls));
  const aimAngleRef = useRef<number>(0);
  const aimPowerRef = useRef<number>(0);
  const isShootingRef = useRef<boolean>(false);
  const isCurrentShotBotRef = useRef<boolean>(false);
  const isCurrentShotRemoteRef = useRef<boolean>(false);
  const ballsBeforeShotRef = useRef<PoolBall[]>(cloneBalls(initialBalls));
  const shotEventsRef = useRef<StepEvents>({
    pottedIds: [],
    firstHitBallId: null,
    ballCollisions: [],
    railHits: [],
  });
  const activeSpinRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const cueStrikeAnimRef = useRef<number>(0); // 0..1 forward snap
  const draggingCueBallRef = useRef<boolean>(false);
  const aimingPointerRef = useRef<boolean>(false);
  const grabAngleOffsetRef = useRef<number>(0);
  const handleHintPulseRef = useRef<number>(0);
  const powerStartYRef = useRef<number | null>(null);
  const botTimerRef = useRef<number | null>(null);
  const lastRemoteSeqRef = useRef<number>(0);

  // Zero-GC particle ring buffer
  const particlesRef = useRef<Particle[]>(
    Array.from({ length: 48 }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.4,
      color: '#FDE68A',
      size: 3,
    }))
  );
  const particleCursorRef = useRef<number>(0);

  const propsRef = useRef({
    mode,
    tableTheme,
    cueDef,
    cueStats,
    isMyTurn,
    isBotTurn,
    activeBotDifficulty,
    activeShooterGroup,
    myGroup,
    groupsAssigned,
    ballInHand,
    spinX,
    spinY,
    paused,
    onShotStart,
    onShotSettled,
    onPowerChange,
  });

  useEffect(() => {
    propsRef.current = {
      mode,
      tableTheme,
      cueDef,
      cueStats,
      isMyTurn,
      isBotTurn,
      activeBotDifficulty,
      activeShooterGroup,
      myGroup,
      groupsAssigned,
      ballInHand,
      spinX,
      spinY,
      paused,
      onShotStart,
      onShotSettled,
      onPowerChange,
    };
  }, [
    mode,
    tableTheme,
    cueDef,
    cueStats,
    isMyTurn,
    isBotTurn,
    activeBotDifficulty,
    activeShooterGroup,
    myGroup,
    groupsAssigned,
    ballInHand,
    spinX,
    spinY,
    paused,
    onShotStart,
    onShotSettled,
    onPowerChange,
  ]);

  // Sync authoritative balls from parent / RTDB
  useEffect(() => {
    if (!isShootingRef.current) {
      ballsRef.current = cloneBalls(initialBalls);
    }
  }, [ballsSyncKey, initialBalls]);

  function spawnParticles(x: number, y: number, color: string, count: number, speed = 150) {
    const pool = particlesRef.current;
    for (let i = 0; i < count; i++) {
      const p = pool[particleCursorRef.current];
      particleCursorRef.current = (particleCursorRef.current + 1) % pool.length;
      const a = Math.random() * Math.PI * 2;
      const s = (0.3 + Math.random() * 0.7) * speed;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * s;
      p.vy = Math.sin(a) * s;
      p.life = 0;
      p.maxLife = 0.28 + Math.random() * 0.26;
      p.color = color;
      p.size = 2 + Math.random() * 2.5;
    }
  }

  function launchShot(
    angle: number,
    power01: number,
    spinXVal: number,
    spinYVal: number,
    origin: 'local' | 'bot' | 'remote'
  ) {
    if (isShootingRef.current || propsRef.current.paused) return;
    const clampedPower = Math.max(0.12, Math.min(1, power01));
    const cue = ballsRef.current.find((b) => b.id === 0);
    if (!cue || cue.potted) {
      const spot = findSafeCueBallSpot(ballsRef.current);
      if (cue) {
        cue.potted = false;
        cue.x = spot.x;
        cue.y = spot.y;
        cue.vx = 0;
        cue.vy = 0;
      }
    }

    ballsBeforeShotRef.current = cloneBalls(ballsRef.current);
    shotEventsRef.current = {
      pottedIds: [],
      firstHitBallId: null,
      ballCollisions: [],
      railHits: [],
    };
    activeSpinRef.current = {
      x: spinXVal * (0.4 + propsRef.current.cueStats.spin * 0.08),
      y: spinYVal * (0.4 + propsRef.current.cueStats.spin * 0.08),
    };
    aimAngleRef.current = angle;
    cueStrikeAnimRef.current = 1;
    isShootingRef.current = true;
    isCurrentShotBotRef.current = origin === 'bot';
    isCurrentShotRemoteRef.current = origin === 'remote';
    aimPowerRef.current = 0;
    setPowerDisplay(0);
    propsRef.current.onPowerChange?.(0);

    if (origin === 'local' && cue) {
      propsRef.current.onShotStart?.({
        angle,
        power: clampedPower,
        spinX: spinXVal,
        spinY: spinYVal,
        cueX: cue.x,
        cueY: cue.y,
      });
    }

    poolAudio.cueStrike(clampedPower);
    applyCueShot(ballsRef.current, angle, clampedPower, propsRef.current.cueStats.force);
    if (cue) {
      spawnParticles(cue.x, cue.y, '#FFFFFF', 6, 95);
    }
  }

  // Expose shoot trigger to external Power Bar / Space key
  useEffect(() => {
    if (powerTriggerRef) {
      powerTriggerRef.current = (power01: number) => {
        if (!propsRef.current.isMyTurn || isShootingRef.current) return;
        launchShot(aimAngleRef.current, power01, propsRef.current.spinX, propsRef.current.spinY, 'local');
      };
    }
    return () => {
      if (powerTriggerRef) powerTriggerRef.current = null;
    };
  });

  // Execute incoming remote online shot from another friend
  useEffect(() => {
    if (!remoteShot || remoteShot.seq <= lastRemoteSeqRef.current) return;
    lastRemoteSeqRef.current = remoteShot.seq;
    if (isMyTurn) return; // local shooter already launched it
    const cue = ballsRef.current.find((b) => b.id === 0);
    if (cue) {
      cue.potted = false;
      cue.x = remoteShot.cueX;
      cue.y = remoteShot.cueY;
      cue.vx = 0;
      cue.vy = 0;
    }
    launchShot(remoteShot.angle, remoteShot.power, remoteShot.spinX, remoteShot.spinY, 'remote');
  }, [remoteShot, isMyTurn]);

  // Bot automatic turn execution
  useEffect(() => {
    if (botTimerRef.current) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
    if (!isBotTurn || paused || isShootingRef.current) return;

    botTimerRef.current = window.setTimeout(() => {
      if (!propsRef.current.isBotTurn || isShootingRef.current || propsRef.current.paused) return;
      const cue = ballsRef.current.find((b) => b.id === 0);
      if (cue && (cue.potted || propsRef.current.ballInHand)) {
        const spot = findSafeCueBallSpot(ballsRef.current);
        cue.potted = false;
        cue.x = spot.x;
        cue.y = spot.y;
        cue.vx = 0;
        cue.vy = 0;
      }
      const plan = planBotPoolShot(
        ballsRef.current,
        propsRef.current.activeShooterGroup,
        propsRef.current.mode,
        propsRef.current.activeBotDifficulty
      );
      aimAngleRef.current = plan.angle;
      // Short visual pull-back then strike
      aimPowerRef.current = plan.power;
      botTimerRef.current = window.setTimeout(() => {
        launchShot(plan.angle, plan.power, 0, 0, 'bot');
      }, 420);
    }, 680);

    return () => {
      if (botTimerRef.current) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
  }, [isBotTurn, ballsSyncKey, paused]);

  // Keyboard fine-aim + Space shoot
  useEffect(() => {
    const keys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'KeyA' || e.code === 'KeyD') {
        keys.add(e.code);
      }
      if (e.code === 'Space' && propsRef.current.isMyTurn && !isShootingRef.current && !propsRef.current.paused) {
        e.preventDefault();
        launchShot(aimAngleRef.current, 0.72, propsRef.current.spinX, propsRef.current.spinY, 'local');
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    const onBlur = () => keys.clear();

    const interval = window.setInterval(() => {
      if (!propsRef.current.isMyTurn || isShootingRef.current || propsRef.current.paused) return;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) aimAngleRef.current -= 0.022;
      if (keys.has('ArrowRight') || keys.has('KeyD')) aimAngleRef.current += 0.022;
    }, 16);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Coordinate converter: viewport -> canonical physics table space (upright portrait -90deg)
  function clientToTable(clientX: number, clientY: number): { x: number; y: number } {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * LOGICAL_W;
    const sy = ((clientY - rect.top) / rect.height) * LOGICAL_H;
    return {
      x: TABLE_W - (sy - RAIL_PAD),
      y: sx - RAIL_PAD,
    };
  }

  // Distance from a point P to line segment A-B (for grabbing the wooden cue stick / handle)
  function distToSegment(
    px: number,
    py: number,
    ax: number,
    ay: number,
    bx: number,
    by: number
  ): number {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay);
    const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
    return Math.hypot(px - (ax + t * abx), py - (ay + t * aby));
  }

  function isPointOnCueStick(pt: { x: number; y: number }, cue: PoolBall): boolean {
    const angle = aimAngleRef.current;
    const backX = Math.cos(angle + Math.PI);
    const backY = Math.sin(angle + Math.PI);
    const pullOffset = 22 + aimPowerRef.current * 82 - cueStrikeAnimRef.current * 14;
    const cueLen = 210;

    // Circular grip handle sits at pullOffset + 148
    const handleX = cue.x + backX * (pullOffset + 148);
    const handleY = cue.y + backY * (pullOffset + 148);
    if (Math.hypot(pt.x - handleX, pt.y - handleY) <= 58) return true;

    // Whole wooden stick shaft segment generous touch zone
    const tipX = cue.x + backX * pullOffset;
    const tipY = cue.y + backY * pullOffset;
    const buttX = cue.x + backX * (pullOffset + cueLen);
    const buttY = cue.y + backY * (pullOffset + cueLen);
    return distToSegment(pt.x, pt.y, tipX, tipY, buttX, buttY) <= 44;
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!propsRef.current.isMyTurn || isShootingRef.current || propsRef.current.paused) return;
    const pt = clientToTable(e.clientX, e.clientY);
    const cue = ballsRef.current.find((b) => b.id === 0);
    if (!cue || cue.potted) return;

    // Ball-in-hand: allow dragging the white cue ball itself
    if (propsRef.current.ballInHand && Math.hypot(pt.x - cue.x, pt.y - cue.y) < BALL_R * 2.4) {
      e.currentTarget.setPointerCapture(e.pointerId);
      draggingCueBallRef.current = true;
      return;
    }

    // ONLY rotate when the user actually grabs the wooden cue stick / handle!
    if (isPointOnCueStick(pt, cue)) {
      e.currentTarget.setPointerCapture(e.pointerId);
      aimingPointerRef.current = true;
      const handAngleToCue = Math.atan2(cue.y - pt.y, cue.x - pt.x);
      grabAngleOffsetRef.current = aimAngleRef.current - handAngleToCue;
      return;
    }

    // Tapped empty felt / unrelated ball: do NOT move stick, flash handle hint briefly
    handleHintPulseRef.current = 1;
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!propsRef.current.isMyTurn || isShootingRef.current || propsRef.current.paused) return;
    const pt = clientToTable(e.clientX, e.clientY);
    const cue = ballsRef.current.find((b) => b.id === 0);
    if (!cue) return;

    if (draggingCueBallRef.current && propsRef.current.ballInHand) {
      const clampedX = Math.max(BALL_R + 8, Math.min(TABLE_W - BALL_R - 8, pt.x));
      const clampedY = Math.max(BALL_R + 8, Math.min(TABLE_H - BALL_R - 8, pt.y));
      if (isValidCuePlacement(ballsRef.current, clampedX, clampedY)) {
        cue.x = clampedX;
        cue.y = clampedY;
        cue.potted = false;
      }
      return;
    }

    if (aimingPointerRef.current && !cue.potted) {
      // Pivot stick naturally from the back handle around the cue ball with zero jump
      const d = Math.hypot(cue.x - pt.x, cue.y - pt.y);
      if (d > 14) {
        const handAngleToCue = Math.atan2(cue.y - pt.y, cue.x - pt.x);
        aimAngleRef.current = handAngleToCue + grabAngleOffsetRef.current;
      }
    }
  }

  function handlePointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    draggingCueBallRef.current = false;
    aimingPointerRef.current = false;
  }

  // Main render + physics loop (mounted ONCE)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    function drawTable(t: PoolTableDef) {
      if (!ctx) return;

      // Outer wooden frame shadow (landscape canonical coords rotated upright)
      const W = TABLE_W + RAIL_PAD * 2;
      const H = TABLE_H + RAIL_PAD * 2;
      ctx.save();
      ctx.fillStyle = '#090D0B';
      ctx.fillRect(0, 0, W, H);

      // Hardwood rail body
      const railGrad = ctx.createLinearGradient(0, 0, W, H);
      railGrad.addColorStop(0, t.railInner);
      railGrad.addColorStop(0.5, t.railOuter);
      railGrad.addColorStop(1, '#120C08');
      roundRect(ctx, 4, 4, W - 8, H - 8, 28);
      ctx.fillStyle = railGrad;
      ctx.fill();

      // Subtle inner trim gold line
      roundRect(ctx, 14, 14, W - 28, H - 28, 22);
      ctx.strokeStyle = t.trimGold;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.55;
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Corner brass plates
      const corners = [
        [8, 8],
        [W - 52, 8],
        [8, H - 52],
        [W - 52, H - 52],
      ];
      ctx.fillStyle = t.pocketRim;
      corners.forEach(([cx, cy]) => {
        roundRect(ctx, cx, cy, 44, 44, 14);
        ctx.fill();
      });

      // Diamond rail sights
      ctx.fillStyle = t.diamondColor;
      const dxPositions = [1, 2, 3, 5, 6, 7];
      dxPositions.forEach((n) => {
        const px = RAIL_PAD + (TABLE_W / 8) * n;
        drawDiamond(ctx, px, RAIL_PAD * 0.48, 5);
        drawDiamond(ctx, px, H - RAIL_PAD * 0.48, 5);
      });
      [1, 2, 3].forEach((n) => {
        const py = RAIL_PAD + (TABLE_H / 4) * n;
        drawDiamond(ctx, RAIL_PAD * 0.48, py, 5);
        drawDiamond(ctx, W - RAIL_PAD * 0.48, py, 5);
      });

      // Cushion lip bevel
      ctx.fillStyle = t.cushionColor;
      roundRect(ctx, RAIL_PAD - 10, RAIL_PAD - 10, TABLE_W + 20, TABLE_H + 20, 12);
      ctx.fill();

      // Playing baize felt with radial overhead lamp glow
      ctx.save();
      roundRect(ctx, RAIL_PAD, RAIL_PAD, TABLE_W, TABLE_H, 6);
      ctx.clip();

      const feltGrad = ctx.createRadialGradient(
        RAIL_PAD + TABLE_W / 2,
        RAIL_PAD + TABLE_H / 2,
        60,
        RAIL_PAD + TABLE_W / 2,
        RAIL_PAD + TABLE_H / 2,
        TABLE_W * 0.65
      );
      feltGrad.addColorStop(0, t.feltCenter);
      feltGrad.addColorStop(1, t.feltEdge);
      ctx.fillStyle = feltGrad;
      ctx.fillRect(RAIL_PAD, RAIL_PAD, TABLE_W, TABLE_H);

      // Subtle baize inset shadow along cushions
      ctx.strokeStyle = 'rgba(0,0,0,0.34)';
      ctx.lineWidth = 14;
      ctx.strokeRect(RAIL_PAD, RAIL_PAD, TABLE_W, TABLE_H);

      // Headstring (baulk) line & spots
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(RAIL_PAD + 245, RAIL_PAD);
      ctx.lineTo(RAIL_PAD + 245, RAIL_PAD + TABLE_H);
      ctx.stroke();

      // Center foot spot & break dot
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(RAIL_PAD + 245, RAIL_PAD + TABLE_H / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(RAIL_PAD + 720, RAIL_PAD + TABLE_H / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Pockets (dark leather well + brass crescent)
      POCKETS.forEach((p) => {
        const px = RAIL_PAD + p.x;
        const py = RAIL_PAD + p.y;
        ctx.beginPath();
        ctx.arc(px, py, p.r + 5, 0, Math.PI * 2);
        ctx.fillStyle = t.pocketRim;
        ctx.fill();

        const wellGrad = ctx.createRadialGradient(px, py, 2, px, py, p.r + 2);
        wellGrad.addColorStop(0, '#020303');
        wellGrad.addColorStop(0.75, '#0F0F0F');
        wellGrad.addColorStop(1, '#2B2118');
        ctx.beginPath();
        ctx.arc(px, py, p.r + 1, 0, Math.PI * 2);
        ctx.fillStyle = wellGrad;
        ctx.fill();
      });

      ctx.restore();
    }

    function drawBall(b: PoolBall) {
      if (!ctx || b.potted) return;
      const x = RAIL_PAD + b.x;
      const y = RAIL_PAD + b.y;
      const meta = BALL_COLORS[b.id] || { color: '#FFFFFF', stripe: false };

      // Ground contact shadow
      ctx.beginPath();
      ctx.ellipse(x + 3, y + 4.5, BALL_R * 0.96, BALL_R * 0.86, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, BALL_R, 0, Math.PI * 2);
      ctx.clip();

      if (meta.stripe) {
        // White base + rich center stripe band
        ctx.fillStyle = '#FBF9F4';
        ctx.fillRect(x - BALL_R, y - BALL_R, BALL_R * 2, BALL_R * 2);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((b.spinZ || 0) * 0.14);
        ctx.fillStyle = meta.color;
        ctx.fillRect(-BALL_R, -BALL_R * 0.56, BALL_R * 2, BALL_R * 1.12);
        ctx.restore();
      } else {
        ctx.fillStyle = meta.color;
        ctx.fillRect(x - BALL_R, y - BALL_R, BALL_R * 2, BALL_R * 2);
      }

      // Glossy spherical shading
      const shade = ctx.createRadialGradient(
        x - BALL_R * 0.35,
        y - BALL_R * 0.38,
        BALL_R * 0.12,
        x,
        y,
        BALL_R
      );
      shade.addColorStop(0, 'rgba(255,255,255,0.48)');
      shade.addColorStop(0.32, 'rgba(255,255,255,0.06)');
      shade.addColorStop(0.75, 'rgba(0,0,0,0.12)');
      shade.addColorStop(1, 'rgba(0,0,0,0.52)');
      ctx.fillStyle = shade;
      ctx.fillRect(x - BALL_R, y - BALL_R, BALL_R * 2, BALL_R * 2);

      // Number medallion (balls 1..15) counter-rotated so digits read large & upright
      if (b.id > 0) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, 0, BALL_R * 0.56, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0B0F17';
        ctx.font = `800 ${BALL_R * 0.78}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(b.id), 0, 0.8);
        ctx.restore();
      } else {
        // Red cue-ball training dot for spin feedback
        ctx.fillStyle = 'rgba(220, 38, 38, 0.82)';
        ctx.beginPath();
        ctx.arc(
          x + propsRef.current.spinX * 7,
          y + propsRef.current.spinY * 7,
          2.8,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      // Dim opponent's balls clearly so YOUR balls stand out unmistakably
      const p = propsRef.current;
      const showOwnership = p.mode !== '4p' && p.groupsAssigned && p.myGroup !== 'any' && b.id > 0;
      const isSolid = b.id >= 1 && b.id <= 7;
      const isStripe = b.id >= 9 && b.id <= 15;
      const isMine =
        showOwnership &&
        ((p.myGroup === 'solids' && isSolid) || (p.myGroup === 'stripes' && isStripe));
      const isOpp =
        showOwnership &&
        ((p.myGroup === 'solids' && isStripe) || (p.myGroup === 'stripes' && isSolid));
      const myRemaining = showOwnership
        ? ballsRef.current.some(
            (x) =>
              !x.potted &&
              ((p.myGroup === 'solids' && x.id >= 1 && x.id <= 7) ||
                (p.myGroup === 'stripes' && x.id >= 9 && x.id <= 15))
          )
        : true;
      const isReadyEight = showOwnership && b.id === 8 && !myRemaining;

      if (isOpp) {
        ctx.fillStyle = 'rgba(8, 10, 14, 0.48)';
        ctx.fillRect(x - BALL_R, y - BALL_R, BALL_R * 2, BALL_R * 2);
      }

      ctx.restore();

      const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.007);

      // Ownership indicator rings — unmistakably bright pulsing glow on YOUR balls
      if (isMine) {
        ctx.save();
        // Soft emerald outer halo
        ctx.beginPath();
        ctx.arc(x, y, BALL_R + 4 + pulse * 2.5, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(52, 211, 153, ${0.4 + pulse * 0.4})`;
        ctx.lineWidth = 4;
        ctx.stroke();

        // Sharp bright inner ring
        ctx.beginPath();
        ctx.arc(x, y, BALL_R + 1.8, 0, Math.PI * 2);
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      } else if (isReadyEight) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, BALL_R + 4.5 + pulse * 3, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(251, 191, 36, ${0.55 + pulse * 0.4})`;
        ctx.lineWidth = 4.2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, BALL_R + 2, 0, Math.PI * 2);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();
      } else if (isOpp) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, BALL_R + 2, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
        ctx.lineWidth = 1.9;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.restore();
      } else {
        // Thin outer rim for razor visibility
        ctx.beginPath();
        ctx.arc(x, y, BALL_R, 0, Math.PI * 2);
        ctx.strokeStyle = b.id === 0 ? 'rgba(255,255,255,0.65)' : 'rgba(0,0,0,0.28)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }

    function drawAimAndCue() {
      if (!ctx) return;
      const p = propsRef.current;
      if (isShootingRef.current || (!p.isMyTurn && !p.isBotTurn)) return;

      const cue = ballsRef.current.find((b) => b.id === 0);
      if (!cue || cue.potted) return;

      const angle = aimAngleRef.current;
      const preview = computeAimPreview(ballsRef.current, angle);
      const aimFactor = 0.35 + (p.cueStats.aim / 10) * 0.72;

      if (preview && p.isMyTurn) {
        const cx = RAIL_PAD + cue.x;
        const cy = RAIL_PAD + cue.y;
        const hx = RAIL_PAD + preview.hitX;
        const hy = RAIL_PAD + preview.hitY;

        // Primary sight line
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.88)';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(hx, hy);
        ctx.stroke();
        ctx.setLineDash([]);

        // Check whether aimed ball belongs to player or opponent (foul warning!)
        let isFoulTarget = false;
        if (
          preview.targetBallId !== null &&
          p.mode !== '4p' &&
          p.groupsAssigned &&
          p.myGroup !== 'any'
        ) {
          const tid = preview.targetBallId;
          const myRemaining = ballsRef.current.some(
            (x) =>
              !x.potted &&
              ((p.myGroup === 'solids' && x.id >= 1 && x.id <= 7) ||
                (p.myGroup === 'stripes' && x.id >= 9 && x.id <= 15))
          );
          if (tid === 8) {
            isFoulTarget = myRemaining;
          } else if (p.myGroup === 'solids') {
            isFoulTarget = tid >= 9 && tid <= 15;
          } else if (p.myGroup === 'stripes') {
            isFoulTarget = tid >= 1 && tid <= 7;
          }
        }

        // Ghost ball impact circle
        ctx.beginPath();
        ctx.arc(hx, hy, BALL_R, 0, Math.PI * 2);
        ctx.strokeStyle =
          preview.targetBallId === null
            ? 'rgba(255,255,255,0.5)'
            : isFoulTarget
            ? '#F87171'
            : '#FEF08A';
        ctx.lineWidth = isFoulTarget ? 3 : 2.2;
        ctx.stroke();

        // Red X warning inside ghost ball when aiming at opponent's ball
        if (isFoulTarget) {
          ctx.strokeStyle = '#EF4444';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(hx - 7, hy - 7);
          ctx.lineTo(hx + 7, hy + 7);
          ctx.moveTo(hx + 7, hy - 7);
          ctx.lineTo(hx - 7, hy + 7);
          ctx.stroke();
        }

        // Target object ball trajectory & cue deflection scaled by Aim stat
        if (preview.targetBallId !== null) {
          const targetBall = ballsRef.current.find((b) => b.id === preview.targetBallId);
          if (targetBall) {
            const tx = RAIL_PAD + targetBall.x;
            const ty = RAIL_PAD + targetBall.y;
            const len = 115 * aimFactor;

            ctx.strokeStyle = isFoulTarget ? '#F87171' : '#34D399';
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.lineTo(tx + preview.targetDirX * len, ty + preview.targetDirY * len);
            ctx.stroke();

            // Cue ball deflection line
            ctx.strokeStyle = 'rgba(255,255,255,0.62)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(hx, hy);
            ctx.lineTo(hx + preview.cueDeflectX * (len * 0.55), hy + preview.cueDeflectY * (len * 0.55));
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Ball-in-hand highlight ring
      if (p.ballInHand && p.isMyTurn) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(RAIL_PAD + cue.x, RAIL_PAD + cue.y, BALL_R + 7, 0, Math.PI * 2);
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([5, 5]);
        ctx.stroke();
        ctx.restore();
      }

      // Cue stick with realistic tapered profile & pull-back
      const pullOffset = 22 + aimPowerRef.current * 82 - cueStrikeAnimRef.current * 14;
      const cueLen = 210;
      const cueDef = p.cueDef;

      ctx.save();
      ctx.translate(RAIL_PAD + cue.x, RAIL_PAD + cue.y);
      ctx.rotate(angle + Math.PI);

      // Subtle shadow beneath stick
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(pullOffset + 4, 3, cueLen, 7);

      // Leather tip
      ctx.fillStyle = cueDef.tipColor;
      ctx.beginPath();
      ctx.roundRect(pullOffset, -3.5, 6, 7, 2);
      ctx.fill();

      // White ferrule
      ctx.fillStyle = cueDef.ringColor;
      ctx.fillRect(pullOffset + 6, -3.5, 8, 7);

      // Tapered shaft
      ctx.fillStyle = cueDef.shaftColor;
      ctx.beginPath();
      ctx.moveTo(pullOffset + 14, -3.5);
      ctx.lineTo(pullOffset + 108, -5);
      ctx.lineTo(pullOffset + 108, 5);
      ctx.lineTo(pullOffset + 14, 3.5);
      ctx.closePath();
      ctx.fill();

      // Joint ring
      ctx.fillStyle = cueDef.accentColor;
      ctx.fillRect(pullOffset + 108, -5.2, 7, 10.4);

      // Decorated butt handle
      ctx.fillStyle = cueDef.buttColor;
      ctx.beginPath();
      ctx.moveTo(pullOffset + 115, -5);
      ctx.lineTo(pullOffset + cueLen, -7.4);
      ctx.lineTo(pullOffset + cueLen, 7.4);
      ctx.lineTo(pullOffset + 115, 5);
      ctx.closePath();
      ctx.fill();

      // Accent inlay stripes
      ctx.fillStyle = cueDef.accentColor;
      ctx.fillRect(pullOffset + 150, -6, 6, 12);
      ctx.fillRect(pullOffset + 188, -6.8, 9, 13.6);

      // Rubber bumper cap
      ctx.fillStyle = '#09090B';
      ctx.fillRect(pullOffset + cueLen, -6.5, 5, 13);

      // Visible circular hand-grip handle on the cue stick ("Danda ka hath") for aiming left/right
      if (p.isMyTurn && !isShootingRef.current) {
        const hx = pullOffset + 148;
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.008);
        const flashBoost = handleHintPulseRef.current;

        // Soft glowing ring (pulses brightly if player tapped empty felt!)
        ctx.beginPath();
        ctx.arc(hx, 0, 20 + pulse * 4 + flashBoost * 10, 0, Math.PI * 2);
        ctx.fillStyle = aimingPointerRef.current
          ? 'rgba(251, 191, 36, 0.38)'
          : `rgba(251, 191, 36, ${0.14 + pulse * 0.14 + flashBoost * 0.3})`;
        ctx.fill();
        ctx.strokeStyle = aimingPointerRef.current ? '#FFFFFF' : '#FDE047';
        ctx.lineWidth = aimingPointerRef.current ? 3 : 2.2;
        ctx.stroke();

        // Inner grip knob with upright rotation arrows
        ctx.beginPath();
        ctx.arc(hx, 0, 12.5, 0, Math.PI * 2);
        ctx.fillStyle = aimingPointerRef.current ? '#FBBF24' : 'rgba(17, 24, 39, 0.92)';
        ctx.fill();
        ctx.strokeStyle = '#FBBF24';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.save();
        ctx.translate(hx, 0);
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = aimingPointerRef.current ? '#111827' : '#FEF08A';
        ctx.font = '900 13px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⇄', 0, 0.5);
        ctx.restore();
      }

      ctx.restore();
    }

    function drawParticles(dt: number) {
      if (!ctx) return;
      const pool = particlesRef.current;
      for (let i = 0; i < pool.length; i++) {
        const pt = pool[i];
        if (!pt.active) continue;
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          pt.active = false;
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.92;
        pt.vy *= 0.92;
        const alpha = 1 - pt.life / pt.maxLife;
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(RAIL_PAD + pt.x, RAIL_PAD + pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function tick(now: number) {
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      if (cueStrikeAnimRef.current > 0) {
        cueStrikeAnimRef.current = Math.max(0, cueStrikeAnimRef.current - dt * 6);
      }
      if (handleHintPulseRef.current > 0) {
        handleHintPulseRef.current = Math.max(0, handleHintPulseRef.current - dt * 1.8);
      }

      if (isShootingRef.current && !propsRef.current.paused) {
        const prevColLen = shotEventsRef.current.ballCollisions.length;
        const prevRailLen = shotEventsRef.current.railHits.length;
        const prevPotLen = shotEventsRef.current.pottedIds.length;

        stepPoolPhysics(ballsRef.current, dt, {
          spinX: activeSpinRef.current.x,
          spinY: activeSpinRef.current.y,
          trackEvents: shotEventsRef.current,
        });

        // Sound + particle feedback on new collisions
        for (let i = prevColLen; i < shotEventsRef.current.ballCollisions.length; i++) {
          const c = shotEventsRef.current.ballCollisions[i];
          poolAudio.ballClack(c.speed);
          if (c.speed > 180) spawnParticles(c.x, c.y, '#FFFFFF', 4, 90);
        }
        for (let i = prevRailLen; i < shotEventsRef.current.railHits.length; i++) {
          const r = shotEventsRef.current.railHits[i];
          poolAudio.railThud(r.speed);
        }
        for (let i = prevPotLen; i < shotEventsRef.current.pottedIds.length; i++) {
          const pid = shotEventsRef.current.pottedIds[i];
          poolAudio.pocketDrop();
          const b = ballsRef.current.find((x) => x.id === pid);
          if (b) {
            spawnParticles(b.x, b.y, '#FDE047', 12, 160);
          }
        }

        // Check if turn settled
        if (!areBallsMoving(ballsRef.current)) {
          isShootingRef.current = false;
          const wasRemote = isCurrentShotRemoteRef.current;
          const wasBot = isCurrentShotBotRef.current;

          // If cue ball scratched, restore safely on table
          const cue = ballsRef.current.find((b) => b.id === 0);
          if (cue && cue.potted) {
            const spot = findSafeCueBallSpot(ballsRef.current);
            cue.potted = false;
            cue.x = spot.x;
            cue.y = spot.y;
            cue.vx = 0;
            cue.vy = 0;
          }

          if (!wasRemote) {
            const res = resolvePoolShot({
              mode: propsRef.current.mode,
              ballsBeforeShot: ballsBeforeShotRef.current,
              ballsAfterShot: ballsRef.current,
              pottedIds: shotEventsRef.current.pottedIds,
              firstHitBallId: shotEventsRef.current.firstHitBallId,
              shooterGroup: propsRef.current.activeShooterGroup,
              groupsAssigned: propsRef.current.groupsAssigned,
            });
            if (res.foul) poolAudio.foulTone();
            propsRef.current.onShotSettled({
              balls: cloneBalls(ballsRef.current),
              resolution: res,
              pottedIds: [...shotEventsRef.current.pottedIds],
              wasBot,
            });
          }
        }
      }

      // Draw upright straight portrait table (rotate canonical landscape -90deg)
      if (ctx) {
        ctx.save();
        ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
        ctx.translate(0, LOGICAL_H);
        ctx.rotate(-Math.PI / 2);
        drawTable(propsRef.current.tableTheme);
        for (const b of ballsRef.current) drawBall(b);
        drawAimAndCue();
        drawParticles(dt);
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(tick);
    }

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Pull-back cue stick drag handlers (works smoothly with thumb on mobile & mouse on desktop)
  function updatePowerFromDrag(clientY: number, trackHeight: number, release = false) {
    if (!isMyTurn || isShootingRef.current || paused) return;
    const startY = powerStartYRef.current ?? clientY;
    const travel = Math.max(120, trackHeight * 0.78);
    const frac = Math.max(0, Math.min(1, (clientY - startY) / travel));
    aimPowerRef.current = frac;
    setPowerDisplay(frac);
    onPowerChange?.(frac);
    if (release) {
      powerStartYRef.current = null;
      setDraggingPower(false);
      if (frac >= 0.08) {
        // Scale release power strictly by how far the user pulled the stick back
        launchShot(aimAngleRef.current, Math.max(0.12, frac), spinX, spinY, 'local');
      } else {
        aimPowerRef.current = 0;
        setPowerDisplay(0);
        onPowerChange?.(0);
      }
    }
  }

  const powerPct = Math.round(powerDisplay * 100);
  const powerLabel =
    powerPct === 0
      ? 'KHENCHO'
      : powerPct < 35
      ? 'Slow'
      : powerPct < 70
      ? 'Medium'
      : powerPct < 92
      ? 'Tez!'
      : 'FULL!';

  return (
    <div
      ref={containerRef}
      className="flex items-center justify-center gap-1.5 sm:gap-3 w-full h-full min-h-0 select-none overflow-hidden"
    >
      {/* Main High-DPI Upright Straight Pool Table Canvas */}
      <div className="relative h-full max-h-[780px] min-h-0 flex items-center justify-center rounded-2xl overflow-hidden shadow-2xl border-2 border-[#C89246]/50 bg-[#090D0B]">
        <canvas
          ref={canvasRef}
          data-testid="pool-canvas"
          width={LOGICAL_W}
          height={LOGICAL_H}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="block h-full w-auto max-w-[calc(100vw-66px)] aspect-[556/1056] cursor-crosshair touch-none"
        />
      </div>

      {/* Play-Store Pull-Back Cue Stick Power Meter — VISIBLE ON MOBILE & DESKTOP */}
      <div className="flex flex-col items-center justify-between w-[48px] sm:w-[60px] h-full max-h-[580px] min-h-0 shrink-0 py-0.5">
        <div className="text-center leading-tight shrink-0">
          <span
            className={`block text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider ${
              powerPct > 75
                ? 'text-[#F87171]'
                : powerPct > 35
                ? 'text-[#FBBF24]'
                : 'text-[#6EE7B7]'
            }`}
          >
            {powerLabel}
          </span>
          <span className="font-mono text-[11px] sm:text-xs font-bold text-white tabular-nums">
            {powerPct}%
          </span>
        </div>

        <div
          role="slider"
          aria-label="Danda peeche khencho aur choro"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={powerPct}
          tabIndex={0}
          onPointerDown={(e) => {
            if (!isMyTurn || isShootingRef.current || paused) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            powerStartYRef.current = e.clientY;
            setDraggingPower(true);
            aimPowerRef.current = 0;
            setPowerDisplay(0);
            onPowerChange?.(0);
          }}
          onPointerMove={(e) => {
            if (draggingPower) {
              const rect = e.currentTarget.getBoundingClientRect();
              updatePowerFromDrag(e.clientY, rect.height, false);
            }
          }}
          onPointerUp={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            if (draggingPower) {
              const rect = e.currentTarget.getBoundingClientRect();
              updatePowerFromDrag(e.clientY, rect.height, true);
            }
          }}
          onPointerCancel={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            powerStartYRef.current = null;
            setDraggingPower(false);
            aimPowerRef.current = 0;
            setPowerDisplay(0);
            onPowerChange?.(0);
          }}
          className={`relative w-12 sm:w-14 flex-1 min-h-[160px] my-1.5 rounded-2xl border-2 bg-[#140F0C] overflow-hidden touch-none shadow-inner flex flex-col items-center ${
            isMyTurn && !paused
              ? draggingPower
                ? 'border-[#FBBF24] cursor-grabbing shadow-[0_0_16px_rgba(251,191,36,0.35)]'
                : 'border-[#C89246] cursor-grab'
              : 'border-white/15 opacity-40 cursor-not-allowed'
          }`}
        >
          {/* Power gradient gauge track background */}
          <div
            style={{
              height: `${Math.round(powerDisplay * 100)}%`,
              background:
                powerDisplay > 0.78
                  ? 'linear-gradient(180deg, #F59E0B 0%, #DC2626 100%)'
                  : powerDisplay > 0.42
                  ? 'linear-gradient(180deg, #10B981 0%, #F59E0B 100%)'
                  : 'linear-gradient(180deg, #059669 0%, #34D399 100%)',
            }}
            className="absolute inset-x-0 top-0 transition-[height] duration-75 opacity-85"
          />

          {/* Subtle tick marks for Slow / Med / Fast */}
          <div className="pointer-events-none absolute inset-x-1.5 top-[25%] h-px bg-white/15" />
          <div className="pointer-events-none absolute inset-x-1.5 top-[50%] h-px bg-white/25" />
          <div className="pointer-events-none absolute inset-x-1.5 top-[75%] h-px bg-white/20" />

          {/* Miniature vertical Cue Stick ("Danda") that physically slides down as user pulls */}
          <div
            style={{
              transform: `translateY(${Math.round(powerDisplay * 125)}%)`,
            }}
            className="relative z-10 flex flex-col items-center pt-1.5 transition-transform duration-75 pointer-events-none w-full"
          >
            {/* Cue Tip & Ferrule */}
            <div
              style={{ backgroundColor: cueDef.tipColor }}
              className="w-2.5 h-1.5 rounded-t-sm"
            />
            <div
              style={{ backgroundColor: cueDef.ringColor }}
              className="w-2.5 h-1.5"
            />
            {/* Shaft */}
            <div
              style={{ backgroundColor: cueDef.shaftColor }}
              className="w-2.5 h-14 sm:h-16 shadow"
            />
            {/* Grip Handle Ring */}
            <div
              className={`my-0.5 px-1.5 py-1 rounded-md border text-[8px] font-black tracking-tight shadow-md ${
                isMyTurn && !draggingPower
                  ? 'bg-[#FBBF24] border-white text-[#111827] animate-bounce'
                  : 'bg-[#F59E0B] border-white/80 text-[#111827]'
              }`}
            >
              ↓
            </div>
            {/* Joint & Butt */}
            <div
              style={{ backgroundColor: cueDef.accentColor }}
              className="w-3 h-1.5"
            />
            <div
              style={{ backgroundColor: cueDef.buttColor }}
              className="w-3.5 h-24 sm:h-28 rounded-b-sm shadow"
            />
          </div>

          {/* Idle pull hint inside track */}
          {isMyTurn && !draggingPower && powerPct === 0 && (
            <div className="pointer-events-none absolute bottom-2 inset-x-0 text-center text-[8px] font-extrabold uppercase tracking-wider text-[#FDE68A]/90 leading-tight">
              Neeche
              <br />
              Khencho
            </div>
          )}
        </div>

        <span className="text-[9px] font-bold text-[#94A3B8] text-center leading-tight shrink-0">
          {draggingPower ? 'Choro!' : 'Pull ↓'}
        </span>
      </div>
    </div>
  );
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawDiamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fill();
}
