import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, LogOut, Plus, Shield, Trophy, Users, Volume2, VolumeX, Zap } from 'lucide-react';
import { BumperPlayer, BumperPowerUp, BumperRoom } from '../types/models';
import {
  applyMagnetPulse,
  BUMPER_ARENA_INITIAL_RADIUS,
  BUMPER_CAR_RADIUS,
  BUMPER_DASH_COOLDOWN_MS,
  BUMPER_ROOM_CAPACITY,
  BUMPER_WIN_REWARD_POINTS,
  computeArenaRadius,
  computeBotInput,
  createInitialBumperPlayer,
  getBumperStandingWinner,
  isOutsideArena,
  resolveBumperPairCollisions,
  spawnRandomPowerUp,
  stepBumperCar,
} from '../game/bumperRules';
import {
  createBumperRoom,
  finishBumperRoom,
  joinBumperRoom,
  leaveBumperRoom,
  startBumperRoomNow,
  subscribeBumperRooms,
  syncBumperArenaMeta,
  syncBumperPlayerState,
} from '../services/realtimeStore';
import {
  isSoundEnabled,
  playCarBump,
  playEliminationBoom,
  playPowerPickup,
  playTurboDash,
  playVictoryFanfare,
  setSoundEnabled,
  unlockAudio,
} from '../game/soundEffects';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface SkidMark {
  x: number;
  y: number;
  life: number;
  color: string;
}

interface RingWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  color: string;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  life: number;
  text: string;
  color: string;
}

const VIEW_SIZE = 680;
const HALF = VIEW_SIZE / 2;

export function BumperArenaGame({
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
  const [rooms, setRooms] = useState<BumperRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [mode, setMode] = useState<'lobby' | 'room' | 'practice'>('lobby');
  const [roomNameInput, setRoomNameInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(!isSoundEnabled());

  const [hudAliveCount, setHudAliveCount] = useState(4);
  const [hudRadiusPct, setHudRadiusPct] = useState(100);
  const [hudDashReadyPct, setHudDashReadyPct] = useState(100);
  const [hudKos, setHudKos] = useState(0);
  const [hudWinner, setHudWinner] = useState<{ name: string; isMe: boolean; isBot: boolean } | null>(null);
  const [feed, setFeed] = useState<string[]>([]);
  const [activeBuff, setActiveBuff] = useState<string>('');
  const [countdownText, setCountdownText] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<Record<string, boolean>>({});
  const dashQueuedRef = useRef(false);
  const joyRef = useRef<{ active: boolean; dx: number; dy: number; id: number | null; ox: number; oy: number }>({
    active: false,
    dx: 0,
    dy: 0,
    id: null,
    ox: 0,
    oy: 0,
  });
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0, active: false });

  // Live simulation refs
  const carsRef = useRef<BumperPlayer[]>([]);
  const powerUpsRef = useRef<BumperPowerUp[]>([]);
  const arenaRadiusRef = useRef(BUMPER_ARENA_INITIAL_RADIUS);
  const startedAtRef = useRef(0);
  const lastPowerSpawnRef = useRef(0);
  const powerSeqRef = useRef(0);
  const lastHitByRef = useRef<Record<string, string>>({});
  const finishedRef = useRef(false);
  const lastSyncRef = useRef(0);
  const lastMetaSyncRef = useRef(0);
  const lastHudSyncRef = useRef(0);
  const modeRef = useRef<'lobby' | 'room' | 'practice'>('lobby');
  const activeRoomRef = useRef<BumperRoom | null>(null);
  const pushFeedRef = useRef<(msg: string) => void>(() => {});

  // VFX refs
  const particlesRef = useRef<Particle[]>([]);
  const skidsRef = useRef<SkidMark[]>([]);
  const wavesRef = useRef<RingWave[]>([]);
  const floatsRef = useRef<FloatingText[]>([]);
  const shakeRef = useRef(0);

  useEffect(() => subscribeBumperRooms(setRooms), []);

  const activeRoom = useMemo(
    () => (activeRoomId ? rooms.find((r) => r.id === activeRoomId) || null : null),
    [rooms, activeRoomId]
  );

  const pushFeed = useCallback((msg: string) => {
    setFeed((prev) => [msg, ...prev].slice(0, 3));
  }, []);

  useEffect(() => {
    modeRef.current = mode;
    activeRoomRef.current = activeRoom;
    pushFeedRef.current = pushFeed;
  }, [mode, activeRoom, pushFeed]);

  const startPracticeMatch = useCallback(() => {
    const myCar = createInitialBumperPlayer({
      id: playerId,
      name: playerName.trim() || 'Player',
      tableName: tableName.trim() || 'Table 1',
      slot: 0,
    });
    const bots = [
      createInitialBumperPlayer({ id: 'bot_1', name: 'Ustad Bot', tableName: 'Bot', slot: 1, isBot: true }),
      createInitialBumperPlayer({ id: 'bot_2', name: 'Chacha Turbo', tableName: 'Bot', slot: 2, isBot: true }),
      createInitialBumperPlayer({ id: 'bot_3', name: 'Speedy Khan', tableName: 'Bot', slot: 3, isBot: true }),
    ];
    carsRef.current = [myCar, ...bots];
    powerUpsRef.current = [spawnRandomPowerUp(BUMPER_ARENA_INITIAL_RADIUS, 0)];
    powerSeqRef.current = 1;
    arenaRadiusRef.current = BUMPER_ARENA_INITIAL_RADIUS;
    startedAtRef.current = Date.now();
    lastPowerSpawnRef.current = Date.now();
    lastHitByRef.current = {};
    finishedRef.current = false;
    particlesRef.current = [];
    skidsRef.current = [];
    wavesRef.current = [];
    floatsRef.current = [];
    setHudWinner(null);
    setFeed([]);
    setHudKos(0);
    setActiveBuff('');
    setActiveRoomId(null);
    setMode('practice');
    document.body.dataset.state = 'bumper-playing';
  }, [playerId, playerName, tableName]);

  useEffect(() => {
    if (autoStartPractice) {
      startPracticeMatch();
    }
  }, [autoStartPractice, startPracticeMatch]);

  // Countdown for online room
  useEffect(() => {
    if (mode !== 'room' || !activeRoom || activeRoom.status !== 'countdown') {
      setCountdownText('');
      return;
    }
    const iv = window.setInterval(() => {
      const left = (activeRoom.countdownEndsAt || Date.now()) - Date.now();
      if (left <= 0) {
        setCountdownText('GO!');
        if (activeRoom.hostId === playerId) {
          startBumperRoomNow(activeRoom.id, false, activeRoom);
        }
      } else {
        setCountdownText(String(Math.ceil(left / 1000)));
      }
    }, 150);
    return () => window.clearInterval(iv);
  }, [mode, activeRoom, playerId]);

  // Sync online room state into local simulation refs
  useEffect(() => {
    if (mode !== 'room' || !activeRoom) return;
    if (activeRoom.status === 'playing' && startedAtRef.current !== activeRoom.startedAt) {
      startedAtRef.current = activeRoom.startedAt || Date.now();
      finishedRef.current = false;
      setHudWinner(null);
      setFeed([]);
      particlesRef.current = [];
      skidsRef.current = [];
      wavesRef.current = [];
      floatsRef.current = [];
      carsRef.current = Object.entries(activeRoom.players).map(([id, data]) => ({ ...data, id }));
      arenaRadiusRef.current = activeRoom.arenaRadius || BUMPER_ARENA_INITIAL_RADIUS;
      document.body.dataset.state = 'bumper-playing';
    }
    if (activeRoom.status === 'playing') {
      // Update remote players smoothly
      const isHost = activeRoom.hostId === playerId;
      const incomingMap = activeRoom.players || {};
      const nextCars: BumperPlayer[] = [];
      const seenIds = new Set<string>();
      for (const [id, data] of Object.entries(incomingMap)) {
        seenIds.add(id);
        const local = carsRef.current.find((c) => c.id === id);
        if (id === playerId || (isHost && data.isBot)) {
          nextCars.push(local || { ...data, id });
        } else {
          // Lerp smoothly for remote rivals
          nextCars.push({
            ...data,
            id,
            x: local ? local.x + (data.x - local.x) * 0.45 : data.x,
            y: local ? local.y + (data.y - local.y) * 0.45 : data.y,
          });
        }
      }
      // Never drop local player or host-owned bots during a transient Firebase snapshot
      for (const local of carsRef.current) {
        if (!seenIds.has(local.id) && (local.id === playerId || (isHost && local.isBot))) {
          nextCars.push(local);
        }
      }
      carsRef.current = nextCars;
      if (!isHost) {
        arenaRadiusRef.current = activeRoom.arenaRadius || BUMPER_ARENA_INITIAL_RADIUS;
        powerUpsRef.current = activeRoom.powerUps ? Object.values(activeRoom.powerUps) : [];
      }
    }
    if (activeRoom.status === 'finished' && !finishedRef.current) {
      finishedRef.current = true;
      setHudWinner({
        name: activeRoom.winnerName || 'Winner',
        isMe: activeRoom.winnerId === playerId,
        isBot: Boolean(activeRoom.winnerId?.startsWith('bot_')),
      });
      playVictoryFanfare();
      document.body.dataset.state = 'bumper-finished';
    }
  }, [mode, activeRoom, playerId]);

  // Keyboard listeners
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }
      keysRef.current[k] = true;
      if (k === ' ' || k === 'shift') dashQueuedRef.current = true;
    };
    const up = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = false;
    };
    const clear = () => {
      keysRef.current = {};
      joyRef.current.active = false;
      joyRef.current.dx = 0;
      joyRef.current.dy = 0;
      setJoyKnob({ x: 0, y: 0, active: false });
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
    };
  }, []);

  const isPlaying =
    (mode === 'practice' && !hudWinner) ||
    (mode === 'room' && activeRoom?.status === 'playing' && !hudWinner);

  const spawnSparks = (x: number, y: number, color: string, count = 12) => {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 240;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        color,
        size: 2.5 + Math.random() * 3.5,
      });
    }
  };

  // Main 60fps simulation + renderer loop
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let lastTs = performance.now();

    const loop = (nowTs: number) => {
      const curMode = modeRef.current;
      const curRoom = activeRoomRef.current;
      const isOnline = curMode === 'room' && Boolean(curRoom);
      const isHost = !isOnline || curRoom?.hostId === playerId;

      const dt = Math.min(0.04, Math.max(0.005, (nowTs - lastTs) / 1000));
      lastTs = nowTs;
      const nowMs = Date.now();
      const elapsedSec = (nowMs - startedAtRef.current) / 1000;

      // Shrink arena smoothly
      if (isHost) {
        arenaRadiusRef.current = computeArenaRadius(elapsedSec);
        if (nowMs - lastPowerSpawnRef.current > 6500 && powerUpsRef.current.length < 3) {
          lastPowerSpawnRef.current = nowMs;
          powerUpsRef.current = [
            ...powerUpsRef.current,
            spawnRandomPowerUp(arenaRadiusRef.current, powerSeqRef.current++),
          ];
        }
      }

      // Compute local player input
      const k = keysRef.current;
      let moveX = (k.arrowright || k.d ? 1 : 0) - (k.arrowleft || k.a ? 1 : 0);
      let moveY = (k.arrowdown || k.s ? 1 : 0) - (k.arrowup || k.w ? 1 : 0);
      if (joyRef.current.active) {
        moveX = joyRef.current.dx;
        moveY = joyRef.current.dy;
      }
      const dash = dashQueuedRef.current;
      dashQueuedRef.current = false;

      // Step cars owned locally (self + bots if host/practice)
      let cars = carsRef.current.map((car) => {
        if (!car.alive) return car;
        if (car.id === playerId) {
          const res = stepBumperCar(car, { moveX, moveY, dash }, dt, nowMs);
          if (res.dashed) {
            playTurboDash();
            wavesRef.current.push({
              x: res.car.x,
              y: res.car.y,
              radius: 14,
              maxRadius: 68,
              life: 0.35,
              color: res.car.accent,
            });
            floatsRef.current.push({ x: res.car.x, y: res.car.y - 26, vy: -45, life: 0.55, text: 'RAM!', color: '#FDE68A' });
          }
          return res.car;
        }
        if (isHost && car.isBot) {
          const aiInput = computeBotInput(car, carsRef.current, powerUpsRef.current, arenaRadiusRef.current, nowMs);
          if (elapsedSec < 1.5) aiInput.dash = false;
          return stepBumperCar(car, aiInput, dt, nowMs).car;
        }
        return car;
      });

      // Apply magnet aura push for any active magnet cars
      for (const car of cars) {
        if ((car.magnetUntil ?? 0) > nowMs && car.alive) {
          cars = applyMagnetPulse(cars, car.id, dt, nowMs);
        }
      }

      // Resolve bumper-to-bumper elastic collisions
      const col = resolveBumperPairCollisions(cars, nowMs);
      cars = col.cars;
      Object.assign(lastHitByRef.current, col.lastHitBy);
      for (const ev of col.events) {
        if (ev.impact > 0.16) {
          playCarBump(ev.impact);
          shakeRef.current = Math.max(shakeRef.current, ev.impact * 11);
          spawnSparks(ev.x, ev.y, '#FDE68A', 10 + Math.round(ev.impact * 10));
          wavesRef.current.push({
            x: ev.x,
            y: ev.y,
            radius: 10,
            maxRadius: 50 + ev.impact * 35,
            life: 0.25,
            color: '#F97316',
          });
          if (ev.impact > 0.65) {
            floatsRef.current.push({ x: ev.x, y: ev.y - 16, vy: -50, life: 0.55, text: 'BOOM!', color: '#FB923C' });
          }
        }
      }

      // Tire skid marks
      for (const c of cars) {
        if (c.alive && Math.hypot(c.vx, c.vy) > 155) {
          if (Math.random() < 0.45) {
            skidsRef.current.push({ x: c.x, y: c.y, life: 0.8, color: c.color });
          }
        }
      }

      // Power-up pickups
      const remainingPowerUps: BumperPowerUp[] = [];
      for (const pu of powerUpsRef.current) {
        let taken = false;
        for (let i = 0; i < cars.length; i++) {
          const c = cars[i];
          if (!c.alive) continue;
          if (Math.hypot(c.x - pu.x, c.y - pu.y) < BUMPER_CAR_RADIUS + 18) {
            taken = true;
            if (pu.type === 'shield') cars[i] = { ...c, shieldUntil: nowMs + 6500 };
            if (pu.type === 'turbo') cars[i] = { ...c, turboUntil: nowMs + 6000 };
            if (pu.type === 'magnet') cars[i] = { ...c, magnetUntil: nowMs + 5500 };
            playPowerPickup();
            spawnSparks(pu.x, pu.y, pu.type === 'shield' ? '#38BDF8' : pu.type === 'turbo' ? '#F59E0B' : '#C084FC', 16);
            floatsRef.current.push({
              x: pu.x,
              y: pu.y - 14,
              vy: -55,
              life: 0.85,
              text: pu.type === 'shield' ? 'SHIELD!' : pu.type === 'turbo' ? 'TURBO!' : 'PULSE!',
              color: pu.type === 'shield' ? '#7DD3FC' : pu.type === 'turbo' ? '#FCD34D' : '#D8B4FE',
            });
            break;
          }
        }
        if (!taken) remainingPowerUps.push(pu);
      }
      powerUpsRef.current = remainingPowerUps;

      // Elimination checks (fell outside shrinking ring!)
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        if (c.alive && isOutsideArena(c.x, c.y, arenaRadiusRef.current)) {
          cars[i] = { ...c, alive: false, eliminatedAt: nowMs };
          playEliminationBoom();
          shakeRef.current = 16;
          spawnSparks(c.x, c.y, c.color, 26);
          spawnSparks(c.x, c.y, '#FFFFFF', 12);
          wavesRef.current.push({ x: c.x, y: c.y, radius: 18, maxRadius: 95, life: 0.45, color: '#EF4444' });
          floatsRef.current.push({ x: c.x, y: c.y - 20, vy: -40, life: 1.1, text: 'OUT!', color: '#FCA5A5' });

          const killerId = lastHitByRef.current[c.id];
          if (killerId && killerId !== c.id) {
            const kIdx = cars.findIndex((x) => x.id === killerId);
            if (kIdx !== -1) {
              cars[kIdx] = { ...cars[kIdx], kos: cars[kIdx].kos + 1 };
              pushFeedRef.current(`${cars[kIdx].name} ne ${c.name} ko bahar phenka!`);
            } else {
              pushFeedRef.current(`${c.name} ring se bahar!`);
            }
          } else {
            pushFeedRef.current(`${c.name} ring se bahar!`);
          }
        }
      }

      carsRef.current = cars;

      // Update HUD at ~10Hz so React never causes frame drops
      const me = cars.find((c) => c.id === playerId);
      if (nowMs - lastHudSyncRef.current > 100) {
        lastHudSyncRef.current = nowMs;
        setHudAliveCount(cars.filter((c) => c.alive).length);
        setHudRadiusPct(Math.round((arenaRadiusRef.current / BUMPER_ARENA_INITIAL_RADIUS) * 100));
        if (me) {
          setHudKos(me.kos);
          const cdLeft = Math.max(0, (me.dashReadyAt ?? 0) - nowMs);
          setHudDashReadyPct(Math.round((1 - cdLeft / BUMPER_DASH_COOLDOWN_MS) * 100));
          if ((me.shieldUntil ?? 0) > nowMs) setActiveBuff('Shield');
          else if ((me.turboUntil ?? 0) > nowMs) setActiveBuff('Turbo');
          else if ((me.magnetUntil ?? 0) > nowMs) setActiveBuff('Pulse');
          else setActiveBuff('');
        }
      }

      // Sync to Firebase if online
      if (isOnline && curRoom && nowMs - lastSyncRef.current > 110) {
        lastSyncRef.current = nowMs;
        if (me) syncBumperPlayerState(curRoom.id, me);
        if (isHost) {
          for (const b of cars.filter((x) => x.isBot)) {
            syncBumperPlayerState(curRoom.id, b);
          }
        }
      }
      if (isOnline && curRoom && isHost && nowMs - lastMetaSyncRef.current > 500) {
        lastMetaSyncRef.current = nowMs;
        syncBumperArenaMeta(curRoom.id, arenaRadiusRef.current, powerUpsRef.current);
      }

      // Winner detection
      const winner = getBumperStandingWinner(cars);
      if (winner && !finishedRef.current && isHost) {
        finishedRef.current = true;
        playVictoryFanfare();
        setHudWinner({
          name: winner.name,
          isMe: winner.id === playerId,
          isBot: Boolean(winner.isBot),
        });
        document.body.dataset.state = 'bumper-finished';
        if (isOnline && curRoom) {
          finishBumperRoom({
            roomId: curRoom.id,
            winnerId: winner.id,
            winnerName: winner.name,
            isBot: winner.isBot,
          });
        }
      }

      // Step VFX
      particlesRef.current = particlesRef.current
        .map((p) => ({ ...p, x: p.x + p.vx * dt, y: p.y + p.vy * dt, vx: p.vx * 0.94, vy: p.vy * 0.94, life: p.life - dt }))
        .filter((p) => p.life > 0);
      skidsRef.current = skidsRef.current.map((s) => ({ ...s, life: s.life - dt })).filter((s) => s.life > 0);
      wavesRef.current = wavesRef.current
        .map((w) => ({ ...w, radius: w.radius + (w.maxRadius - w.radius) * Math.min(1, dt * 11), life: w.life - dt }))
        .filter((w) => w.life > 0);
      floatsRef.current = floatsRef.current
        .map((f) => ({ ...f, y: f.y + f.vy * dt, life: f.life - dt }))
        .filter((f) => f.life > 0);
      shakeRef.current = Math.max(0, shakeRef.current - dt * 36);

      // ============ RENDER CANVAS ============
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          // Background ember abyss
          const bgGrad = ctx.createRadialGradient(HALF, HALF, 60, HALF, HALF, HALF + 40);
          bgGrad.addColorStop(0, '#3B110E');
          bgGrad.addColorStop(0.65, '#1D090A');
          bgGrad.addColorStop(1, '#090607');
          ctx.fillStyle = bgGrad;
          ctx.fillRect(0, 0, VIEW_SIZE, VIEW_SIZE);

          // Camera shake
          const sx = (Math.random() - 0.5) * shakeRef.current * 2;
          const sy = (Math.random() - 0.5) * shakeRef.current * 2;
          ctx.translate(HALF + sx, HALF + sy);

          const R = arenaRadiusRef.current;
          const pulse = 0.5 + 0.5 * Math.sin(nowMs / 180);

          // Danger lava glow around platform edge
          const rimGrad = ctx.createRadialGradient(0, 0, Math.max(10, R - 18), 0, 0, R + 34);
          rimGrad.addColorStop(0, 'rgba(249,115,22,0)');
          rimGrad.addColorStop(0.62, `rgba(239,68,68,${0.48 + pulse * 0.28})`);
          rimGrad.addColorStop(1, 'rgba(239,68,68,0)');
          ctx.fillStyle = rimGrad;
          ctx.beginPath();
          ctx.arc(0, 0, R + 34, 0, Math.PI * 2);
          ctx.fill();

          // Arena metallic rooftop deck
          ctx.save();
          ctx.beginPath();
          ctx.arc(0, 0, R, 0, Math.PI * 2);
          ctx.clip();

          const deckGrad = ctx.createRadialGradient(0, -30, 20, 0, 0, R);
          deckGrad.addColorStop(0, '#332C28');
          deckGrad.addColorStop(0.75, '#1F1B19');
          deckGrad.addColorStop(1, '#120F0E');
          ctx.fillStyle = deckGrad;
          ctx.fillRect(-R, -R, R * 2, R * 2);

          // Arena tactical grid & concentric ring markings
          ctx.strokeStyle = 'rgba(255,255,255,0.05)';
          ctx.lineWidth = 1.5;
          for (let g = -280; g <= 280; g += 48) {
            ctx.beginPath();
            ctx.moveTo(g, -R);
            ctx.lineTo(g, R);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(-R, g);
            ctx.lineTo(R, g);
            ctx.stroke();
          }
          ctx.strokeStyle = 'rgba(251,191,36,0.18)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, R * 0.55, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, 44, 0, Math.PI * 2);
          ctx.stroke();

          // Tire skid marks
          for (const s of skidsRef.current) {
            ctx.globalAlpha = Math.max(0, s.life * 0.25);
            ctx.fillStyle = s.color;
            ctx.beginPath();
            ctx.arc(s.x, s.y, 4, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          ctx.restore();

          // Glowing hazard border ring
          ctx.strokeStyle = `rgba(251,146,60,${0.75 + pulse * 0.25})`;
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.arc(0, 0, R, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = 2;
          ctx.setLineDash([14, 12]);
          ctx.beginPath();
          ctx.arc(0, 0, R, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          // Shockwave rings
          for (const w of wavesRef.current) {
            ctx.globalAlpha = Math.max(0, w.life * 2.1);
            ctx.strokeStyle = w.color;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;

          // Power-ups
          for (const pu of powerUpsRef.current) {
            const bob = Math.sin(nowMs / 240 + pu.x) * 3;
            const pColor = pu.type === 'shield' ? '#38BDF8' : pu.type === 'turbo' ? '#F59E0B' : '#C084FC';
            ctx.fillStyle = pColor;
            ctx.globalAlpha = 0.22;
            ctx.beginPath();
            ctx.arc(pu.x, pu.y + bob, 22 + pulse * 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;

            ctx.fillStyle = '#141110';
            ctx.strokeStyle = pColor;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(pu.x, pu.y + bob, 14, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = pColor;
            ctx.font = 'bold 13px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(pu.type === 'shield' ? 'S' : pu.type === 'turbo' ? 'T' : 'M', pu.x, pu.y + bob + 0.5);
          }

          // Bumper Cars
          for (const c of cars) {
            if (!c.alive) continue;
            const hasShield = (c.shieldUntil ?? 0) > nowMs;
            const hasTurbo = (c.turboUntil ?? 0) > nowMs;
            const hasMagnet = (c.magnetUntil ?? 0) > nowMs;

            // Active magnet aura
            if (hasMagnet) {
              ctx.strokeStyle = `rgba(192,132,252,${0.35 + pulse * 0.45})`;
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(c.x, c.y, 44 + pulse * 18, 0, Math.PI * 2);
              ctx.stroke();
            }

            ctx.save();
            ctx.translate(c.x, c.y);
            ctx.rotate(c.angle);

            // Drop shadow
            ctx.fillStyle = 'rgba(0,0,0,0.45)';
            ctx.beginPath();
            ctx.arc(3, 5, BUMPER_CAR_RADIUS + 1, 0, Math.PI * 2);
            ctx.fill();

            // Outer rubber bumper tire
            ctx.fillStyle = '#111111';
            ctx.strokeStyle = hasTurbo ? '#FDE047' : c.accent;
            ctx.lineWidth = hasTurbo ? 4 : 2.5;
            ctx.beginPath();
            ctx.arc(0, 0, BUMPER_CAR_RADIUS, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Metallic car chassis dome
            const bodyGrad = ctx.createRadialGradient(-4, -5, 2, 0, 0, BUMPER_CAR_RADIUS - 4);
            bodyGrad.addColorStop(0, c.accent);
            bodyGrad.addColorStop(0.55, c.color);
            bodyGrad.addColorStop(1, '#18181B');
            ctx.fillStyle = bodyGrad;
            ctx.beginPath();
            ctx.arc(0, 0, BUMPER_CAR_RADIUS - 4, 0, Math.PI * 2);
            ctx.fill();

            // Headlight direction beams
            ctx.fillStyle = 'rgba(254,240,138,0.28)';
            ctx.beginPath();
            ctx.moveTo(14, -8);
            ctx.lineTo(38, -18);
            ctx.lineTo(38, 18);
            ctx.lineTo(14, 8);
            ctx.closePath();
            ctx.fill();

            // Front ram headlights
            ctx.fillStyle = '#FEF08A';
            ctx.beginPath();
            ctx.arc(14, -7, 3.2, 0, Math.PI * 2);
            ctx.arc(14, 7, 3.2, 0, Math.PI * 2);
            ctx.fill();

            // Cockpit windshield
            ctx.fillStyle = '#0F172A';
            ctx.beginPath();
            ctx.roundRect(-8, -9, 16, 18, 6);
            ctx.fill();
            ctx.fillStyle = 'rgba(147,197,253,0.45)';
            ctx.fillRect(1, -6, 4, 12);

            // Turbo rear flame
            if (hasTurbo || Math.hypot(c.vx, c.vy) > 330) {
              ctx.fillStyle = '#F97316';
              ctx.beginPath();
              ctx.moveTo(-20, -6);
              ctx.lineTo(-34 - Math.random() * 10, 0);
              ctx.lineTo(-20, 6);
              ctx.closePath();
              ctx.fill();
            }

            ctx.restore();

            // Shield dome
            if (hasShield) {
              ctx.strokeStyle = '#38BDF8';
              ctx.fillStyle = 'rgba(56,189,248,0.16)';
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(c.x, c.y, BUMPER_CAR_RADIUS + 8, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            }

            // Player label
            ctx.font = 'bold 11px "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            const tag = c.id === playerId ? `YOU` : c.name.slice(0, 14);
            ctx.fillStyle = 'rgba(10,8,7,0.82)';
            const tw = ctx.measureText(tag).width + 10;
            ctx.beginPath();
            ctx.roundRect(c.x - tw / 2, c.y - BUMPER_CAR_RADIUS - 22, tw, 15, 5);
            ctx.fill();
            ctx.fillStyle = c.id === playerId ? '#FDE68A' : '#FFFFFF';
            ctx.fillText(tag, c.x, c.y - BUMPER_CAR_RADIUS - 14.5);
          }

          // Particles
          for (const p of particlesRef.current) {
            ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;

          // Floating callouts
          for (const f of floatsRef.current) {
            ctx.globalAlpha = Math.min(1, f.life * 2);
            ctx.font = 'bold 18px "Fraunces", serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = f.color;
            ctx.fillText(f.text, f.x, f.y);
          }
          ctx.globalAlpha = 1;

          ctx.restore();
        }
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, playerId]);

  // Joystick handlers for touch devices
  const handleJoyStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const ox = rect.left + rect.width / 2;
    const oy = rect.top + rect.height / 2;
    joyRef.current = { active: true, dx: 0, dy: 0, id: e.pointerId, ox, oy };
    setJoyKnob({ x: 0, y: 0, active: true });
    unlockAudio();
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyRef.current.active || joyRef.current.id !== e.pointerId) return;
    const maxR = 38;
    let dx = e.clientX - joyRef.current.ox;
    let dy = e.clientY - joyRef.current.oy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    joyRef.current.dx = dx / maxR;
    joyRef.current.dy = dy / maxR;
    setJoyKnob({ x: dx, y: dy, active: true });
  };

  const handleJoyEnd = () => {
    joyRef.current.active = false;
    joyRef.current.dx = 0;
    joyRef.current.dy = 0;
    joyRef.current.id = null;
    setJoyKnob({ x: 0, y: 0, active: false });
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    unlockAudio();
    if (playerName.trim().length < 2) {
      setError('Apna name likhein.');
      return;
    }
    const room = await createBumperRoom({
      roomName: roomNameInput,
      playerId,
      playerName,
      tableName,
    });
    setRoomNameInput('');
    setActiveRoomId(room.id);
    setMode('room');
  };

  const handleJoinRoom = async (room: BumperRoom) => {
    setError(null);
    unlockAudio();
    if (playerName.trim().length < 2) {
      setError('Apna name likhein.');
      return;
    }
    const res = await joinBumperRoom({ room, playerId, playerName, tableName });
    if (!res.ok) {
      setError(res.error || 'Join nahi ho saka.');
      return;
    }
    setActiveRoomId(room.id);
    setMode('room');
  };

  const handleExit = async () => {
    if (mode === 'room' && activeRoomId) {
      await leaveBumperRoom(activeRoomId, playerId);
    }
    setActiveRoomId(null);
    setHudWinner(null);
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
          <div className="bg-gradient-to-br from-[#2B120C] via-[#1B1412] to-[#120D0B] border border-[#5B2718] rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-[#FDBA74] flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-[#F97316]" />
                  <span>4-Player Knockout · +1 Point</span>
                </p>
                <h2 className="font-display text-3xl font-bold text-white mt-1">Bumper Arena</h2>
              </div>

              <button
                type="button"
                data-start="true"
                onClick={startPracticeMatch}
                className="btn-sheen px-5 py-3 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F59E0B] text-white text-sm font-bold shadow-lg shadow-orange-950/50 cursor-pointer active:scale-95 transition-transform"
              >
                Abhi Khelo (vs 3 Bots)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/10">
              <input
                type="text"
                value={playerName}
                onChange={(e) => onChangeIdentity(e.target.value, tableName)}
                placeholder="Apna Name"
                className="px-3.5 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white focus:outline-none focus:border-[#F97316]"
              />
              <input
                type="text"
                value={tableName}
                onChange={(e) => onChangeIdentity(playerName, e.target.value)}
                placeholder="Table"
                className="px-3.5 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white focus:outline-none focus:border-[#F97316]"
              />
            </div>

            <form onSubmit={handleCreateRoom} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={roomNameInput}
                onChange={(e) => setRoomNameInput(e.target.value)}
                placeholder="Online Arena Room Name"
                className="flex-1 px-3.5 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white focus:outline-none focus:border-[#F97316]"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#27201C] hover:bg-[#3A2E27] border border-[#5B4538] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[#F97316]" />
                <span>Online Room Banao</span>
              </button>
            </form>

            {error && <p className="text-xs text-[#FCA5A5] bg-[#3B1818] px-3 py-2 rounded-lg">{error}</p>}
          </div>

          <div className="space-y-3">
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#F97316]" />
              <span>Live Arenas ({rooms.length})</span>
            </h3>
            {rooms.length === 0 ? (
              <p className="bg-[#1A1512] border border-[#302720] rounded-2xl p-6 text-center text-sm text-[#A89F96]">
                Abhi koi online arena nahi — upar se room banao ya Bots se foran khelo.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {rooms.map((room) => {
                  const count = Object.keys(room.players || {}).length;
                  const inRoom = Boolean(room.players?.[playerId]);
                  return (
                    <div
                      key={room.id}
                      className="bg-[#1B1512] border border-[#3B2E26] rounded-2xl p-4 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-display font-bold text-white truncate">{room.name}</p>
                        <p className="text-xs font-mono text-[#FDBA74]">{count}/{BUMPER_ROOM_CAPACITY} Players</p>
                      </div>
                      <button
                        type="button"
                        disabled={!inRoom && (count >= BUMPER_ROOM_CAPACITY || room.status !== 'waiting')}
                        onClick={() => handleJoinRoom(room)}
                        className="px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#F97316] disabled:bg-[#2C241E] disabled:text-[#7A7067] text-white text-xs font-bold cursor-pointer shrink-0"
                      >
                        {inRoom ? 'Wapas' : room.status !== 'waiting' ? 'Live' : 'Join'}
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
        <div className="bg-[#1B1412] border border-[#4D291C] rounded-3xl p-6 space-y-5 animate-fade-up">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">{activeRoom.name}</h2>
              <p className="text-xs text-[#FDBA74]">
                {Object.keys(activeRoom.players).length}/4 Ready — 4 par auto-start
              </p>
            </div>
            <button type="button" onClick={handleExit} className="px-3 py-1.5 rounded-lg bg-[#2C231E] text-xs font-semibold text-white cursor-pointer">
              Exit
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {Object.entries(activeRoom.players).map(([id, p]) => (
              <div key={id} className="bg-black/40 border border-white/10 rounded-xl p-3 text-center">
                <div className="w-6 h-6 rounded-full mx-auto mb-1.5 border-2 border-white" style={{ backgroundColor: p.color }} />
                <p className="text-xs font-bold text-white truncate">{p.name}</p>
                <p className="text-[10px] text-[#A89F96]">{p.tableName}</p>
              </div>
            ))}
          </div>
          {activeRoom.hostId === playerId && (
            <button
              type="button"
              onClick={() => startBumperRoomNow(activeRoom.id, true, activeRoom)}
              className="btn-sheen w-full py-3 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F59E0B] text-white text-sm font-bold cursor-pointer"
            >
              Start Now (Baqi Seats Bots)
            </button>
          )}
        </div>
      )}

      {/* ACTIVE ARENA */}
      {(mode === 'practice' || (mode === 'room' && activeRoom && activeRoom.status !== 'waiting')) && (
        <div className="space-y-3 animate-fade-up">
          {/* Top Compact HUD */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1A1412] border border-[#3B2B22] rounded-2xl px-3.5 py-2.5">
            <div className="flex items-center gap-4 text-xs font-bold">
              <span className="text-[#FDE68A]">Alive: <strong className="font-mono text-white">{hudAliveCount}</strong></span>
              <span className="text-[#FCA5A5]">KOs: <strong className="font-mono text-white">{hudKos}</strong></span>
              <span className="text-[#FDBA74]">Ring: <strong className="font-mono text-white">{hudRadiusPct}%</strong></span>
              {activeBuff && (
                <span className="inline-flex items-center gap-1 text-[#7DD3FC]">
                  {activeBuff === 'Shield' ? <Shield className="w-3.5 h-3.5" /> : <Zap className="w-3.5 h-3.5" />}
                  {activeBuff}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={toggleSound} aria-label="Toggle Sound" className="p-1.5 rounded-lg bg-[#2B221D] text-white cursor-pointer">
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button type="button" onClick={handleExit} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2B221D] text-xs font-semibold text-white cursor-pointer">
                <LogOut className="w-3.5 h-3.5" />
                Lobby
              </button>
            </div>
          </div>

          {/* Arena Canvas Container */}
          <div className="relative mx-auto max-w-[490px] aspect-square rounded-3xl overflow-hidden border-2 border-[#5B2718] shadow-[0_0_50px_rgba(234,88,12,0.22)] bg-[#090607]">
            <canvas
              ref={canvasRef}
              width={VIEW_SIZE}
              height={VIEW_SIZE}
              className="w-full h-full block touch-none"
            />

            {/* Live Kill Feed */}
            {feed.length > 0 && !hudWinner && (
              <div className="pointer-events-none absolute top-3 left-3 space-y-1">
                {feed.map((f, i) => (
                  <p key={i} className="text-[11px] font-semibold text-white bg-black/70 px-2.5 py-1 rounded-lg">
                    {f}
                  </p>
                ))}
              </div>
            )}

            {/* Controls Hint */}
            {!hudWinner && (
              <p className="pointer-events-none hidden sm:block absolute bottom-3 left-1/2 -translate-x-1/2 text-[11px] font-semibold text-[#D6CFC5]/80 bg-black/60 px-3 py-1 rounded-lg">
                WASD / Arrows: Drive · SPACE: RAM
              </p>
            )}

            {/* Countdown */}
            {countdownText && (
              <div className="absolute inset-0 bg-black/65 flex items-center justify-center z-20">
                <span className="font-display text-8xl font-bold text-[#FCD34D] animate-grill-pop">{countdownText}</span>
              </div>
            )}

            {/* Winner Overlay */}
            {hudWinner && (
              <div className="absolute inset-0 bg-[#120A08]/90 flex flex-col items-center justify-center p-6 text-center z-30 animate-grill-pop">
                <Trophy className="w-16 h-16 text-[#FCD34D] mb-3 animate-float-slow" />
                <h2 className="font-display text-4xl font-bold text-white">
                  {hudWinner.isMe ? 'Jeet Gaye!' : `${hudWinner.name} Jeeta!`}
                </h2>
                {hudWinner.isMe && mode === 'room' && (
                  <p className="text-lg font-bold text-[#34D399] mt-2">+{BUMPER_WIN_REWARD_POINTS} Point!</p>
                )}
                <div className="flex flex-wrap justify-center gap-3 mt-6">
                  {mode === 'practice' && (
                    <button
                      type="button"
                      onClick={startPracticeMatch}
                      className="btn-sheen px-6 py-3 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F59E0B] text-white text-sm font-bold cursor-pointer"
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

          {/* Mobile / Quick Touch Controls */}
          <div className="max-w-[490px] mx-auto flex items-center justify-between gap-4 pt-0.5">
            <div
              onPointerDown={handleJoyStart}
              onPointerMove={handleJoyMove}
              onPointerUp={handleJoyEnd}
              onPointerCancel={handleJoyEnd}
              className="relative w-28 h-28 rounded-full bg-[#1C1614] border-2 border-[#4A382E] flex items-center justify-center touch-none select-none cursor-grab active:cursor-grabbing"
            >
              <div className="w-12 h-12 rounded-full bg-white/5 border border-white/10" />
              <div
                style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
                className={`absolute w-12 h-12 rounded-full shadow-lg transition-transform duration-75 ${
                  joyKnob.active ? 'bg-[#F97316]' : 'bg-[#7C3A1E]'
                }`}
              />
            </div>

            <button
              type="button"
              onPointerDown={() => {
                unlockAudio();
                dashQueuedRef.current = true;
              }}
              className={`btn-sheen flex-1 max-w-[220px] h-24 rounded-3xl border-2 font-display text-2xl font-bold select-none touch-none cursor-pointer transition-all active:scale-95 ${
                hudDashReadyPct >= 100
                  ? 'bg-gradient-to-br from-[#EA580C] to-[#B45309] border-[#FDE68A] text-white shadow-[0_0_26px_rgba(249,115,22,0.45)]'
                  : 'bg-[#241B17] border-[#4B392F] text-[#A89F96]'
              }`}
            >
              {hudDashReadyPct >= 100 ? 'RAM!' : `${hudDashReadyPct}%`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
