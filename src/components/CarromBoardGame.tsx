import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crown, LogOut, Plus, Trophy, Users, Volume2, VolumeX } from 'lucide-react';
import { CarromCoin, CarromRoom } from '../types/models';
import {
  CARROM_BOARD_SIZE,
  CARROM_CENTER,
  CARROM_COIN_RADIUS,
  CARROM_MARGIN,
  CARROM_MAX_SHOT_SPEED,
  CARROM_PLAY_MAX,
  CARROM_PLAY_MIN,
  CARROM_POCKET_RADIUS,
  CARROM_POCKETS,
  CARROM_STRIKER_RADIUS,
  CARROM_WIN_REWARD_POINTS,
  CarromBody,
  computeAiCarromShot,
  createInitialCarromCoins,
  getBaselineForSeat,
  getCarromScores,
  resolveCarromTurn,
  stepCarromPhysics,
} from '../game/carromRules';
import {
  broadcastCarromShot,
  commitCarromTurnState,
  createCarromRoom,
  joinCarromRoom,
  leaveCarromRoom,
  subscribeCarromRooms,
} from '../services/realtimeStore';
import {
  isSoundEnabled,
  playPocketDrop,
  playVictoryFanfare,
  playWoodClack,
  setSoundEnabled,
  unlockAudio,
} from '../game/soundEffects';

interface PocketFx {
  x: number;
  y: number;
  color: string;
  life: number;
}

export function CarromBoardGame({
  playerId,
  playerName,
  tableName,
  onChangeIdentity,
  autoStartPractice = false,
}: {
  playerId: string;
  playerName: string;
  tableName: string;
  onChangeIdentity: (name: string, table: string) => void;
  autoStartPractice?: boolean;
}) {
  const [rooms, setRooms] = useState<CarromRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [mode, setMode] = useState<'lobby' | 'room' | 'practice'>('lobby');
  const [roomNameInput, setRoomNameInput] = useState('');
  const [roomCap, setRoomCap] = useState<2 | 4>(2);
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(!isSoundEnabled());

  const [sliderPos, setSliderPos] = useState(0.5); // 0..1 along baseline
  const [turnSeat, setTurnSeat] = useState(0);
  const [queenPendingTeam, setQueenPendingTeam] = useState<'white' | 'black' | null>(null);
  const [queenOwnerTeam, setQueenOwnerTeam] = useState<'white' | 'black' | null>(null);
  const [scores, setScores] = useState({ white: 0, black: 0, whiteLeft: 9, blackLeft: 9 });
  const [callout, setCallout] = useState('');
  const [winnerInfo, setWinnerInfo] = useState<{ team: 'white' | 'black'; name: string; isMe: boolean } | null>(null);
  const [isAnimating, setIsAnimating] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const coinsRef = useRef<CarromCoin[]>(createInitialCarromCoins());
  const strikerRef = useRef<CarromBody>({
    id: 'striker',
    x: CARROM_CENTER,
    y: getBaselineForSeat(0).fixed,
    vx: 0,
    vy: 0,
    radius: CARROM_STRIKER_RADIUS,
    mass: 1.55,
    isStriker: true,
    pocketed: false,
  });

  const aimRef = useRef<{ active: boolean; dragX: number; dragY: number }>({
    active: false,
    dragX: 0,
    dragY: 0,
  });
  const animatingRef = useRef(false);
  const shotPocketedRef = useRef<string[]>([]);
  const fxRef = useRef<PocketFx[]>([]);
  const lastProcessedShotSeqRef = useRef(0);
  const aiTimerRef = useRef<number | null>(null);
  const shooterTeamRef = useRef<'white' | 'black'>('white');
  const shooterIdRef = useRef<string>(playerId);
  const boardGrainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const shotRafRef = useRef<number | null>(null);
  const modeRef = useRef<'lobby' | 'room' | 'practice'>('lobby');
  const activeRoomRef = useRef<CarromRoom | null>(null);
  const turnSeatRef = useRef(0);
  const queenPendingRef = useRef<'white' | 'black' | null>(null);
  const queenOwnerRef = useRef<'white' | 'black' | null>(null);
  const myTeamRef = useRef<'white' | 'black'>('white');
  const playerNameRef = useRef(playerName);

  useEffect(() => subscribeCarromRooms(setRooms), []);

  const activeRoom = useMemo(
    () => (activeRoomId ? rooms.find((r) => r.id === activeRoomId) || null : null),
    [rooms, activeRoomId]
  );

  const mySeat = useMemo(() => {
    if (mode === 'practice') return 0;
    return activeRoom?.players?.[playerId]?.seat ?? 0;
  }, [mode, activeRoom, playerId]);

  const myTeam: 'white' | 'black' = mySeat % 2 === 0 ? 'white' : 'black';
  useEffect(() => {
    modeRef.current = mode;
    activeRoomRef.current = activeRoom;
    turnSeatRef.current = turnSeat;
    queenPendingRef.current = queenPendingTeam;
    queenOwnerRef.current = queenOwnerTeam;
    myTeamRef.current = myTeam;
    playerNameRef.current = playerName;
  }, [mode, activeRoom, turnSeat, queenPendingTeam, queenOwnerTeam, myTeam, playerName]);

  useEffect(() => () => {
    if (shotRafRef.current) cancelAnimationFrame(shotRafRef.current);
    if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
  }, []);
  const currentTurnTeam: 'white' | 'black' = turnSeat % 2 === 0 ? 'white' : 'black';
  const isMyTurn =
    !winnerInfo &&
    !isAnimating &&
    ((mode === 'practice' && turnSeat === 0) ||
      (mode === 'room' && activeRoom?.status === 'playing' && turnSeat === mySeat));

  const placeStrikerOnBaseline = useCallback((seat: number, normalizedPos: number) => {
    const base = getBaselineForSeat(seat);
    const val = base.min + Math.max(0, Math.min(1, normalizedPos)) * (base.max - base.min);
    strikerRef.current = {
      id: 'striker',
      x: base.axis === 'x' ? val : base.fixed,
      y: base.axis === 'x' ? base.fixed : val,
      vx: 0,
      vy: 0,
      radius: CARROM_STRIKER_RADIUS,
      mass: 1.55,
      isStriker: true,
      pocketed: false,
    };
  }, []);

  const showToast = useCallback((text: string) => {
    setCallout(text);
    window.setTimeout(() => {
      setCallout((prev) => (prev === text ? '' : prev));
    }, 2000);
  }, []);

  // Pre-render gorgeous static wooden Carrom board layer once for silky 60fps
  const getStaticBoardCanvas = useCallback(() => {
    if (boardGrainCanvasRef.current) return boardGrainCanvasRef.current;
    const off = document.createElement('canvas');
    off.width = CARROM_BOARD_SIZE;
    off.height = CARROM_BOARD_SIZE;
    const ctx = off.getContext('2d');
    if (!ctx) return off;

    // 1. Rich Walnut Wood Frame
    const frameGrad = ctx.createLinearGradient(0, 0, CARROM_BOARD_SIZE, CARROM_BOARD_SIZE);
    frameGrad.addColorStop(0, '#512A18');
    frameGrad.addColorStop(0.5, '#34190C');
    frameGrad.addColorStop(1, '#220F07');
    ctx.fillStyle = frameGrad;
    ctx.fillRect(0, 0, CARROM_BOARD_SIZE, CARROM_BOARD_SIZE);

    // Subtle brass frame edge trim
    ctx.strokeStyle = 'rgba(217,164,65,0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, CARROM_BOARD_SIZE - 8, CARROM_BOARD_SIZE - 8);

    // Brass corner rivets
    const rivets = [
      [18, 18],
      [CARROM_BOARD_SIZE - 18, 18],
      [18, CARROM_BOARD_SIZE - 18],
      [CARROM_BOARD_SIZE - 18, CARROM_BOARD_SIZE - 18],
    ];
    for (const [rx, ry] of rivets) {
      ctx.fillStyle = '#B8893A';
      ctx.beginPath();
      ctx.arc(rx, ry, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F5D687';
      ctx.beginPath();
      ctx.arc(rx - 1.2, ry - 1.2, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Warm Polished Birch Playing Surface
    const playW = CARROM_PLAY_MAX - CARROM_PLAY_MIN;
    const surfGrad = ctx.createRadialGradient(CARROM_CENTER, CARROM_CENTER, 30, CARROM_CENTER, CARROM_CENTER, 360);
    surfGrad.addColorStop(0, '#F5E4C3');
    surfGrad.addColorStop(0.7, '#E6CEA1');
    surfGrad.addColorStop(1, '#CEB07B');
    ctx.fillStyle = surfGrad;
    ctx.fillRect(CARROM_PLAY_MIN, CARROM_PLAY_MIN, playW, playW);

    // Subtle natural wood grain lines
    ctx.save();
    ctx.beginPath();
    ctx.rect(CARROM_PLAY_MIN, CARROM_PLAY_MIN, playW, playW);
    ctx.clip();
    ctx.strokeStyle = 'rgba(130,86,38,0.065)';
    ctx.lineWidth = 2;
    for (let y = CARROM_PLAY_MIN; y < CARROM_PLAY_MAX; y += 9) {
      ctx.beginPath();
      ctx.moveTo(CARROM_PLAY_MIN, y);
      ctx.bezierCurveTo(
        CARROM_CENTER - 90,
        y + Math.sin(y * 0.05) * 4,
        CARROM_CENTER + 90,
        y - Math.cos(y * 0.04) * 4,
        CARROM_PLAY_MAX,
        y
      );
      ctx.stroke();
    }
    ctx.restore();

    // Inner bevel shadow around playing surface
    ctx.strokeStyle = 'rgba(30,14,6,0.5)';
    ctx.lineWidth = 4;
    ctx.strokeRect(CARROM_PLAY_MIN, CARROM_PLAY_MIN, playW, playW);

    // 3. Hand-painted Classic Compass Rose Center Star
    ctx.save();
    ctx.translate(CARROM_CENTER, CARROM_CENTER);

    ctx.strokeStyle = '#3B2314';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#7F1D1D';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 68, 0, Math.PI * 2);
    ctx.stroke();

    // 8-point compass star
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 4);
      ctx.fillStyle = i % 2 === 0 ? '#7F1D1D' : '#2C1B12';
      ctx.beginPath();
      ctx.moveTo(0, -64);
      ctx.lineTo(10, -14);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = i % 2 === 0 ? '#C2410C' : '#573620';
      ctx.beginPath();
      ctx.moveTo(0, -64);
      ctx.lineTo(-10, -14);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Center ruby circle
    ctx.fillStyle = '#991B1B';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#D9A441';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // 4. Diagonal Corner Aim Arrows
    for (const p of CARROM_POCKETS) {
      const ang = Math.atan2(CARROM_CENTER - p.y, CARROM_CENTER - p.x);
      const x1 = p.x + Math.cos(ang) * 44;
      const y1 = p.y + Math.sin(ang) * 44;
      const x2 = p.x + Math.cos(ang) * 145;
      const y2 = p.y + Math.sin(ang) * 145;
      ctx.strokeStyle = '#3B2314';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Arrowhead near center
      ctx.fillStyle = '#3B2314';
      ctx.beginPath();
      ctx.arc(x1 + Math.cos(ang) * 16, y1 + Math.sin(ang) * 16, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Four Baselines with Crimson/Gold End Circles
    for (let s = 0; s < 4; s++) {
      const base = getBaselineForSeat(s);
      ctx.strokeStyle = '#3B2314';
      ctx.lineWidth = 2;
      if (base.axis === 'x') {
        ctx.beginPath();
        ctx.moveTo(base.min, base.fixed - 13);
        ctx.lineTo(base.max, base.fixed - 13);
        ctx.moveTo(base.min, base.fixed + 13);
        ctx.lineTo(base.max, base.fixed + 13);
        ctx.stroke();

        for (const cx of [base.min, base.max]) {
          ctx.fillStyle = '#B91C1C';
          ctx.beginPath();
          ctx.arc(cx, base.fixed, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#3B2314';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#FDE68A';
          ctx.beginPath();
          ctx.arc(cx, base.fixed, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.beginPath();
        ctx.moveTo(base.fixed - 13, base.min);
        ctx.lineTo(base.fixed - 13, base.max);
        ctx.moveTo(base.fixed + 13, base.min);
        ctx.lineTo(base.fixed + 13, base.max);
        ctx.stroke();

        for (const cy of [base.min, base.max]) {
          ctx.fillStyle = '#B91C1C';
          ctx.beginPath();
          ctx.arc(base.fixed, cy, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#3B2314';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#FDE68A';
          ctx.beginPath();
          ctx.arc(base.fixed, cy, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 6. Recessed Velvet Pockets with Brass Rims
    for (const p of CARROM_POCKETS) {
      ctx.fillStyle = '#B8893A';
      ctx.beginPath();
      ctx.arc(p.x, p.y, CARROM_POCKET_RADIUS + 4, 0, Math.PI * 2);
      ctx.fill();

      const pGrad = ctx.createRadialGradient(p.x - 4, p.y - 4, 3, p.x, p.y, CARROM_POCKET_RADIUS);
      pGrad.addColorStop(0, '#050404');
      pGrad.addColorStop(0.8, '#17110E');
      pGrad.addColorStop(1, '#2D2119');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, CARROM_POCKET_RADIUS, 0, Math.PI * 2);
      ctx.fill();
    }

    boardGrainCanvasRef.current = off;
    return off;
  }, []);

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Static board layer
    ctx.drawImage(getStaticBoardCanvas(), 0, 0);

    // Subtle glowing highlight on active player's baseline
    if (!winnerInfo && !animatingRef.current) {
      const activeBase = getBaselineForSeat(turnSeat);
      ctx.save();
      ctx.strokeStyle = currentTurnTeam === 'white' ? 'rgba(255,255,255,0.65)' : 'rgba(15,23,42,0.55)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      if (activeBase.axis === 'x') {
        ctx.moveTo(activeBase.min, activeBase.fixed);
        ctx.lineTo(activeBase.max, activeBase.fixed);
      } else {
        ctx.moveTo(activeBase.fixed, activeBase.min);
        ctx.lineTo(activeBase.fixed, activeBase.max);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Pocket ripples VFX
    for (const f of fxRef.current) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.life);
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 16 + (1 - f.life) * 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Draw Coins
    for (const c of coinsRef.current) {
      if (c.pocketed) continue;
      // Drop shadow
      ctx.fillStyle = 'rgba(20,10,4,0.34)';
      ctx.beginPath();
      ctx.arc(c.x + 2, c.y + 3, CARROM_COIN_RADIUS, 0, Math.PI * 2);
      ctx.fill();

      // Coin body
      const g = ctx.createRadialGradient(
        c.x - 4,
        c.y - 4,
        2,
        c.x,
        c.y,
        CARROM_COIN_RADIUS
      );
      if (c.color === 'white') {
        g.addColorStop(0, '#FFFFFF');
        g.addColorStop(0.65, '#F5E6C8');
        g.addColorStop(1, '#BFA47A');
      } else if (c.color === 'black') {
        g.addColorStop(0, '#57534E');
        g.addColorStop(0.55, '#1C1917');
        g.addColorStop(1, '#09090B');
      } else {
        g.addColorStop(0, '#FDA4AF');
        g.addColorStop(0.45, '#DC2626');
        g.addColorStop(1, '#7F1D1D');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c.x, c.y, CARROM_COIN_RADIUS, 0, Math.PI * 2);
      ctx.fill();

      // Lathe concentric grooves
      ctx.strokeStyle =
        c.color === 'white'
          ? 'rgba(130,90,45,0.4)'
          : c.color === 'black'
          ? 'rgba(255,255,255,0.22)'
          : 'rgba(253,224,71,0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(c.x, c.y, CARROM_COIN_RADIUS - 3.5, 0, Math.PI * 2);
      ctx.stroke();

      if (c.color === 'red') {
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(c.x, c.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw Aim Slingshot & Power Arc when dragging striker
    const st = strikerRef.current;
    if (aimRef.current.active && !st.pocketed && isMyTurn) {
      const dx = st.x - aimRef.current.dragX;
      const dy = st.y - aimRef.current.dragY;
      const dist = Math.hypot(dx, dy);
      const powerRatio = Math.min(1, dist / 145);

      if (dist > 8) {
        const nx = dx / dist;
        const ny = dy / dist;

        // Glowing power ring around striker
        ctx.strokeStyle = powerRatio > 0.75 ? '#EF4444' : powerRatio > 0.4 ? '#F59E0B' : '#22C55E';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(st.x, st.y, CARROM_STRIKER_RADIUS + 6 + powerRatio * 20, 0, Math.PI * 2);
        ctx.stroke();

        // Dotted forward aim line
        ctx.save();
        ctx.strokeStyle = 'rgba(26,18,12,0.75)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([7, 7]);
        ctx.beginPath();
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(st.x + nx * (90 + powerRatio * 185), st.y + ny * (90 + powerRatio * 185));
        ctx.stroke();
        ctx.restore();

        // Pullback rubber line
        ctx.strokeStyle = 'rgba(185,28,28,0.8)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(aimRef.current.dragX, aimRef.current.dragY);
        ctx.stroke();
      }
    }

    // Draw Mother-of-Pearl Striker
    if (!st.pocketed) {
      ctx.fillStyle = 'rgba(20,10,4,0.38)';
      ctx.beginPath();
      ctx.arc(st.x + 2.5, st.y + 3.5, CARROM_STRIKER_RADIUS, 0, Math.PI * 2);
      ctx.fill();

      const sg = ctx.createRadialGradient(st.x - 5, st.y - 5, 2, st.x, st.y, CARROM_STRIKER_RADIUS);
      sg.addColorStop(0, '#FFFFFF');
      sg.addColorStop(0.55, '#E0F2FE');
      sg.addColorStop(0.85, '#94A3B8');
      sg.addColorStop(1, '#334155');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(st.x, st.y, CARROM_STRIKER_RADIUS, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#991B1B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(st.x, st.y, CARROM_STRIKER_RADIUS - 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#D97706';
      ctx.beginPath();
      ctx.arc(st.x, st.y, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [getStaticBoardCanvas, isMyTurn, turnSeat, currentTurnTeam, winnerInfo]);

  useEffect(() => {
    if (mode !== 'lobby') {
      drawFrame();
    }
  }, [mode, sliderPos, turnSeat, winnerInfo, isAnimating, drawFrame]);

  // Execute a shot with smooth 60fps rigid-body sub-stepped physics
  const launchShot = useCallback(
    (shot: {
      strikerX: number;
      strikerY: number;
      vx: number;
      vy: number;
      shooterTeam: 'white' | 'black';
      shooterId: string;
    }) => {
      if (animatingRef.current) return;
      animatingRef.current = true;
      setIsAnimating(true);
      shotPocketedRef.current = [];
      shooterTeamRef.current = shot.shooterTeam;
      shooterIdRef.current = shot.shooterId;

      strikerRef.current = {
        id: 'striker',
        x: shot.strikerX,
        y: shot.strikerY,
        vx: shot.vx,
        vy: shot.vy,
        radius: CARROM_STRIKER_RADIUS,
        mass: 1.55,
        isStriker: true,
        pocketed: false,
      };
      playWoodClack(0.95);

      let lastTs = performance.now();
      let raf = 0;

      const stepLoop = (now: number) => {
        const dt = Math.min(0.03, Math.max(0.008, (now - lastTs) / 1000));
        lastTs = now;

        const res = stepCarromPhysics(coinsRef.current, strikerRef.current, dt);
        coinsRef.current = res.coins;
        strikerRef.current = res.striker;

        if (res.collisionIntensity > 0.14) {
          playWoodClack(res.collisionIntensity);
        }
        for (const pid of res.pocketedThisStep) {
          shotPocketedRef.current.push(pid);
          playPocketDrop();
          const c = res.coins.find((x) => x.id === pid);
          fxRef.current.push({
            x: c ? c.x : res.striker.x,
            y: c ? c.y : res.striker.y,
            color: pid === 'striker' ? '#EF4444' : '#FCD34D',
            life: 1,
          });
        }

        fxRef.current = fxRef.current.map((f) => ({ ...f, life: f.life - dt * 2.1 })).filter((f) => f.life > 0);
        drawFrame();

        if (!res.allStopped) {
          shotRafRef.current = requestAnimationFrame(stepLoop);
          return;
        }

        // Shot complete — apply Carrom rules!
        shotRafRef.current = null;
        animatingRef.current = false;
        setIsAnimating(false);

        const curMode = modeRef.current;
        const curRoom = activeRoomRef.current;
        const curTurnSeat = turnSeatRef.current;
        const curMyTeam = myTeamRef.current;
        const curPlayerName = playerNameRef.current;

        const resolved = resolveCarromTurn({
          coins: coinsRef.current,
          pocketedIds: shotPocketedRef.current,
          shooterTeam: shooterTeamRef.current,
          queenPendingTeam: queenPendingRef.current,
          queenOwnerTeam: queenOwnerRef.current,
        });

        coinsRef.current = resolved.coins;
        setQueenPendingTeam(resolved.queenPendingTeam);
        setQueenOwnerTeam(resolved.queenOwnerTeam);
        queenPendingRef.current = resolved.queenPendingTeam;
        queenOwnerRef.current = resolved.queenOwnerTeam;
        setScores(getCarromScores(resolved.coins, resolved.queenOwnerTeam));
        if (resolved.callout) showToast(resolved.callout);

        const roomCapacity = curMode === 'room' && curRoom ? curRoom.capacity : 2;
        const nextSeat = resolved.keepTurn ? curTurnSeat : (curTurnSeat + 1) % roomCapacity;

        if (resolved.winnerTeam) {
          const isMe =
            curMode === 'practice' ? resolved.winnerTeam === 'white' : resolved.winnerTeam === curMyTeam;
          const winnerName =
            curMode === 'practice'
              ? resolved.winnerTeam === 'white'
                ? curPlayerName
                : 'Ustad AI'
              : resolved.winnerTeam === 'white'
              ? 'White Team'
              : 'Black Team';
          setWinnerInfo({ team: resolved.winnerTeam, name: winnerName, isMe });
          playVictoryFanfare();
          document.body.dataset.state = 'carrom-finished';
        } else {
          turnSeatRef.current = nextSeat;
          setTurnSeat(nextSeat);
          setSliderPos(0.5);
          placeStrikerOnBaseline(nextSeat, 0.5);
        }

        drawFrame();

        // Shooter commits authoritative turn state in online mode
        if (curMode === 'room' && curRoom && shooterIdRef.current === playerId) {
          commitCarromTurnState({
            roomId: curRoom.id,
            coins: resolved.coins,
            turnSeat: nextSeat,
            queenPendingTeam: resolved.queenPendingTeam,
            queenOwnerTeam: resolved.queenOwnerTeam,
            winnerTeam: resolved.winnerTeam,
            winnerName:
              resolved.winnerTeam === curMyTeam ? curPlayerName : resolved.winnerTeam ? 'Opponent' : undefined,
            awardPlayerId: resolved.winnerTeam === curMyTeam ? playerId : undefined,
          });
        }
      };

      if (shotRafRef.current) cancelAnimationFrame(shotRafRef.current);
      shotRafRef.current = requestAnimationFrame(stepLoop);
    },
    [drawFrame, placeStrikerOnBaseline, playerId, showToast]
  );

  // Listen to online room updates & incoming rival shots
  useEffect(() => {
    if (mode !== 'room' || !activeRoom) return;
    if (activeRoom.status === 'finished' && activeRoom.winnerTeam && !winnerInfo) {
      setWinnerInfo({
        team: activeRoom.winnerTeam,
        name: activeRoom.winnerName || 'Winner',
        isMe: activeRoom.winnerTeam === myTeam,
      });
      playVictoryFanfare();
      return;
    }

    if (
      activeRoom.lastShot &&
      activeRoom.shotSeq > lastProcessedShotSeqRef.current
    ) {
      lastProcessedShotSeqRef.current = activeRoom.shotSeq;
      if (activeRoom.lastShot.byPlayerId !== playerId) {
        launchShot({
          strikerX: activeRoom.lastShot.strikerX,
          strikerY: activeRoom.lastShot.strikerY,
          vx: activeRoom.lastShot.vx,
          vy: activeRoom.lastShot.vy,
          shooterTeam: activeRoom.turnSeat % 2 === 0 ? 'white' : 'black',
          shooterId: activeRoom.lastShot.byPlayerId,
        });
      }
      return;
    }

    if (!animatingRef.current && !aimRef.current.active) {
      coinsRef.current = activeRoom.coins;
      const seatChanged = activeRoom.turnSeat !== turnSeatRef.current;
      turnSeatRef.current = activeRoom.turnSeat;
      setTurnSeat(activeRoom.turnSeat);
      setQueenPendingTeam(activeRoom.queenPendingTeam ?? null);
      setQueenOwnerTeam(activeRoom.queenOwnerTeam ?? null);
      setScores(getCarromScores(activeRoom.coins, activeRoom.queenOwnerTeam ?? null));
      if (seatChanged) {
        setSliderPos(0.5);
        placeStrikerOnBaseline(activeRoom.turnSeat, 0.5);
      }
      drawFrame();
    }
  }, [activeRoom, mode, myTeam, playerId, winnerInfo, placeStrikerOnBaseline, drawFrame, launchShot]);

  // Smart AI turn in Practice mode
  useEffect(() => {
    if (mode !== 'practice' || winnerInfo || isAnimating || turnSeat !== 1) return;
    aiTimerRef.current = window.setTimeout(() => {
      const plan = computeAiCarromShot(coinsRef.current, 'black', 1);
      launchShot({
        ...plan,
        shooterTeam: 'black',
        shooterId: 'ai_bot',
      });
    }, 850);
    return () => {
      if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    };
  }, [mode, winnerInfo, isAnimating, turnSeat, launchShot]);

  const startPractice = useCallback(() => {
    coinsRef.current = createInitialCarromCoins();
    setTurnSeat(0);
    setQueenPendingTeam(null);
    setQueenOwnerTeam(null);
    setScores({ white: 0, black: 0, whiteLeft: 9, blackLeft: 9 });
    setWinnerInfo(null);
    setSliderPos(0.5);
    placeStrikerOnBaseline(0, 0.5);
    setCallout('White Tumhari Baari!');
    window.setTimeout(() => setCallout(''), 1800);
    setActiveRoomId(null);
    setMode('practice');
    document.body.dataset.state = 'carrom-playing';
  }, [placeStrikerOnBaseline]);

  useEffect(() => {
    if (autoStartPractice) startPractice();
  }, [autoStartPractice, startPractice]);

  const getBoardCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CARROM_BOARD_SIZE,
      y: ((e.clientY - rect.top) / rect.height) * CARROM_BOARD_SIZE,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isMyTurn) return;
    unlockAudio();
    const pos = getBoardCoords(e);
    const st = strikerRef.current;
    if (Math.hypot(pos.x - st.x, pos.y - st.y) <= CARROM_STRIKER_RADIUS * 2.8) {
      e.currentTarget.setPointerCapture(e.pointerId);
      aimRef.current = { active: true, dragX: pos.x, dragY: pos.y };
      drawFrame();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!aimRef.current.active) return;
    const pos = getBoardCoords(e);
    aimRef.current.dragX = pos.x;
    aimRef.current.dragY = pos.y;
    drawFrame();
  };

  const handlePointerUp = () => {
    if (!aimRef.current.active) return;
    const st = strikerRef.current;
    const dx = st.x - aimRef.current.dragX;
    const dy = st.y - aimRef.current.dragY;
    const dist = Math.hypot(dx, dy);
    aimRef.current.active = false;
    drawFrame();

    if (dist < 16) return;
    const power = Math.min(1, dist / 145) * CARROM_MAX_SHOT_SPEED;
    const vx = (dx / dist) * power;
    const vy = (dy / dist) * power;

    if (mode === 'room' && activeRoom) {
      const nextSeq = (activeRoom.shotSeq || 0) + 1;
      lastProcessedShotSeqRef.current = nextSeq;
      broadcastCarromShot(activeRoom.id, {
        shotSeq: nextSeq,
        byPlayerId: playerId,
        strikerX: st.x,
        strikerY: st.y,
        vx,
        vy,
        firedAt: Date.now(),
      });
    }

    launchShot({
      strikerX: st.x,
      strikerY: st.y,
      vx,
      vy,
      shooterTeam: myTeam,
      shooterId: playerId,
    });
  };

  const handleSliderChange = (val: number) => {
    setSliderPos(val);
    placeStrikerOnBaseline(turnSeat, val);
    drawFrame();
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    unlockAudio();
    if (playerName.trim().length < 2) {
      setError('Apna name likhein.');
      return;
    }
    const room = await createCarromRoom({
      roomName: roomNameInput,
      capacity: roomCap,
      playerId,
      playerName,
      tableName,
    });
    lastProcessedShotSeqRef.current = 0;
    setRoomNameInput('');
    setActiveRoomId(room.id);
    setMode('room');
  };

  const handleJoinRoom = async (room: CarromRoom) => {
    setError(null);
    unlockAudio();
    if (playerName.trim().length < 2) {
      setError('Apna name likhein.');
      return;
    }
    const res = await joinCarromRoom({ room, playerId, playerName, tableName });
    if (!res.ok) {
      setError(res.error || 'Join nahi ho saka.');
      return;
    }
    lastProcessedShotSeqRef.current = room.shotSeq || 0;
    setActiveRoomId(room.id);
    setMode('room');
  };

  const handleExit = async () => {
    if (mode === 'room' && activeRoomId) {
      await leaveCarromRoom(activeRoomId, playerId);
    }
    if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    setActiveRoomId(null);
    setWinnerInfo(null);
    setMode('lobby');
    document.body.dataset.state = 'lobby';
  };

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    setSoundEnabled(!next);
  };

  return (
    <div className="space-y-5">
      {/* LOBBY */}
      {mode === 'lobby' && (
        <div className="space-y-5 animate-fade-up">
          <div className="bg-gradient-to-br from-[#2B1B10] via-[#1C140E] to-[#120D0A] border border-[#684523] rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-[#FCD34D] flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-[#F59E0B]" />
                  <span>2/4-Player Classic Board · +1 Point</span>
                </p>
                <h2 className="font-display text-3xl font-bold text-white mt-1">Royal Carrom</h2>
              </div>

              <button
                type="button"
                data-start="true"
                onClick={startPractice}
                className="btn-sheen px-5 py-3 rounded-xl bg-gradient-to-r from-[#B45309] to-[#D97706] text-white text-sm font-bold shadow-lg shadow-amber-950/50 cursor-pointer active:scale-95 transition-transform"
              >
                Abhi Khelo (vs AI)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/10">
              <input
                type="text"
                value={playerName}
                onChange={(e) => onChangeIdentity(e.target.value, tableName)}
                placeholder="Apna Name"
                className="px-3.5 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white focus:outline-none focus:border-[#F59E0B]"
              />
              <input
                type="text"
                value={tableName}
                onChange={(e) => onChangeIdentity(playerName, e.target.value)}
                placeholder="Table"
                className="px-3.5 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white focus:outline-none focus:border-[#F59E0B]"
              />
            </div>

            <form onSubmit={handleCreateRoom} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={roomNameInput}
                onChange={(e) => setRoomNameInput(e.target.value)}
                placeholder="Carrom Room Name"
                className="flex-1 px-3.5 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white focus:outline-none focus:border-[#F59E0B]"
              />
              <div className="flex rounded-xl overflow-hidden border border-[#5B4538] shrink-0">
                <button
                  type="button"
                  onClick={() => setRoomCap(2)}
                  className={`px-3.5 py-2.5 text-xs font-bold cursor-pointer ${
                    roomCap === 2 ? 'bg-[#B45309] text-white' : 'bg-[#211A14] text-[#C8B9A6]'
                  }`}
                >
                  1v1
                </button>
                <button
                  type="button"
                  onClick={() => setRoomCap(4)}
                  className={`px-3.5 py-2.5 text-xs font-bold cursor-pointer ${
                    roomCap === 4 ? 'bg-[#B45309] text-white' : 'bg-[#211A14] text-[#C8B9A6]'
                  }`}
                >
                  2v2
                </button>
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#27201C] hover:bg-[#3A2E27] border border-[#5B4538] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[#F59E0B]" />
                <span>Room Banao</span>
              </button>
            </form>

            {error && <p className="text-xs text-[#FCA5A5] bg-[#3B1818] px-3 py-2 rounded-lg">{error}</p>}
          </div>

          <div className="space-y-3">
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#F59E0B]" />
              <span>Live Tables ({rooms.length})</span>
            </h3>
            {rooms.length === 0 ? (
              <p className="bg-[#1A1512] border border-[#302720] rounded-2xl p-6 text-center text-sm text-[#A89F96]">
                Abhi koi live carrom table nahi — upar se table banao ya AI se foran khelo.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {rooms.map((room) => {
                  const count = Object.keys(room.players || {}).length;
                  const inRoom = Boolean(room.players?.[playerId]);
                  return (
                    <div
                      key={room.id}
                      className="bg-[#1B1512] border border-[#433326] rounded-2xl p-4 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-display font-bold text-white truncate">{room.name}</p>
                        <p className="text-xs font-mono text-[#FCD34D]">
                          {count}/{room.capacity} Players
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!inRoom && count >= room.capacity}
                        onClick={() => handleJoinRoom(room)}
                        className="px-4 py-2 rounded-xl bg-[#B45309] hover:bg-[#D97706] disabled:bg-[#2C241E] disabled:text-[#7A7067] text-white text-xs font-bold cursor-pointer shrink-0"
                      >
                        {inRoom ? 'Wapas' : count >= room.capacity ? 'Full' : 'Join'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* WAITING ROOM */}
      {mode === 'room' && activeRoom?.status === 'waiting' && (
        <div className="bg-[#1C140E] border border-[#684523] rounded-3xl p-6 space-y-5 animate-fade-up">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">{activeRoom.name}</h2>
              <p className="text-xs text-[#FCD34D]">
                {Object.keys(activeRoom.players).length}/{activeRoom.capacity} Seated — Full hone par game start hoga
              </p>
            </div>
            <button type="button" onClick={handleExit} className="px-3 py-1.5 rounded-lg bg-[#2C231E] text-xs font-semibold text-white cursor-pointer">
              Exit
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {Object.entries(activeRoom.players).map(([id, p]) => (
              <div key={id} className="bg-black/40 border border-white/10 rounded-xl p-3 text-center">
                <div
                  className={`w-6 h-6 rounded-full mx-auto mb-1.5 border-2 ${
                    p.team === 'white' ? 'bg-[#F5E6C8] border-amber-700' : 'bg-[#1C1917] border-zinc-400'
                  }`}
                />
                <p className="text-xs font-bold text-white truncate">{p.name}</p>
                <p className="text-[10px] text-[#A89F96] uppercase">{p.team}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ACTIVE BOARD */}
      {(mode === 'practice' || (mode === 'room' && activeRoom && activeRoom.status !== 'waiting')) && (
        <div className="space-y-3 animate-fade-up">
          {/* Scoreboard Bar */}
          <div className="max-w-[490px] mx-auto flex items-center justify-between gap-2 bg-[#1B140E] border border-[#523920] rounded-2xl px-4 py-2">
            <div className="flex items-center gap-2.5">
              <div className={`w-4 h-4 rounded-full bg-[#F5E6C8] border-2 ${currentTurnTeam === 'white' ? 'border-[#FCD34D] scale-110' : 'border-transparent opacity-60'}`} />
              <div className="leading-tight">
                <p className="text-[10px] uppercase tracking-wide text-[#D6CFC5]">White</p>
                <p className="font-mono text-base font-bold text-white">{scores.white} <span className="text-[10px] text-[#A89F96]">({scores.whiteLeft} left)</span></p>
              </div>
            </div>

            <div className="text-center">
              <p className={`text-xs font-bold ${isMyTurn ? 'text-[#34D399]' : 'text-[#FCD34D]'}`}>
                {isMyTurn ? 'Apki Baari!' : mode === 'practice' ? 'AI Turn...' : `${currentTurnTeam.toUpperCase()} Turn`}
              </p>
              {queenPendingTeam && (
                <p className="text-[10px] font-bold text-[#FDA4AF]">Cover Queen!</p>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <div className="leading-tight text-right">
                <p className="text-[10px] uppercase tracking-wide text-[#D6CFC5]">Black</p>
                <p className="font-mono text-base font-bold text-white">{scores.black} <span className="text-[10px] text-[#A89F96]">({scores.blackLeft} left)</span></p>
              </div>
              <div className={`w-4 h-4 rounded-full bg-[#1C1917] border-2 ${currentTurnTeam === 'black' ? 'border-[#FCD34D] scale-110' : 'border-zinc-500 opacity-60'}`} />
            </div>
          </div>

          {/* Carrom Board Canvas */}
          <div className="relative mx-auto max-w-[490px] aspect-square rounded-2xl overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
            <canvas
              ref={canvasRef}
              width={CARROM_BOARD_SIZE}
              height={CARROM_BOARD_SIZE}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`w-full h-full block touch-none ${isMyTurn ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'}`}
            />

            {/* Floating Action Callout */}
            {callout && !winnerInfo && (
              <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-black/82 border border-[#D9A441] text-[#FDE68A] font-display text-xl sm:text-2xl font-bold px-5 py-2.5 rounded-2xl shadow-2xl animate-grill-pop whitespace-nowrap">
                {callout}
              </div>
            )}

            {/* Winner Overlay */}
            {winnerInfo && (
              <div className="absolute inset-0 bg-[#140D08]/90 flex flex-col items-center justify-center p-6 text-center z-30 animate-grill-pop">
                <Trophy className="w-16 h-16 text-[#FCD34D] mb-3 animate-float-slow" />
                <h2 className="font-display text-4xl font-bold text-white">
                  {winnerInfo.isMe ? 'Jeet Gaye!' : `${winnerInfo.name} Jeeta!`}
                </h2>
                {winnerInfo.isMe && mode === 'room' && (
                  <p className="text-lg font-bold text-[#34D399] mt-2">+{CARROM_WIN_REWARD_POINTS} Point!</p>
                )}
                <div className="flex flex-wrap justify-center gap-3 mt-6">
                  {mode === 'practice' && (
                    <button
                      type="button"
                      onClick={startPractice}
                      className="btn-sheen px-6 py-3 rounded-xl bg-[#B45309] hover:bg-[#D97706] text-white text-sm font-bold cursor-pointer"
                    >
                      Dobara Khelo
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExit}
                    className="px-6 py-3 rounded-xl bg-white text-[#1A1715] text-sm font-bold cursor-pointer"
                  >
                    Lobby
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Striker Baseline Slider + Controls */}
          <div className="max-w-[490px] mx-auto space-y-2 bg-[#1B140E] border border-[#523920] rounded-2xl p-3">
            <div className="flex items-center justify-between text-xs font-semibold text-[#D6CFC5]">
              <span>Striker Slide Karo (Phir Striker Kheench Kar Chhoro)</span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={toggleSound} aria-label="Toggle Sound" className="p-1.5 rounded-lg bg-[#2B221D] text-white cursor-pointer">
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button type="button" onClick={handleExit} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2B221D] text-white cursor-pointer">
                  <LogOut className="w-3.5 h-3.5" />
                  Lobby
                </button>
              </div>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={sliderPos}
              disabled={!isMyTurn}
              aria-label="Striker position slider"
              onChange={(e) => handleSliderChange(parseFloat(e.target.value))}
              className="w-full h-3 rounded-lg accent-[#F59E0B] bg-[#2D2118] cursor-pointer disabled:opacity-40"
            />
          </div>
        </div>
      )}
    </div>
  );
}
