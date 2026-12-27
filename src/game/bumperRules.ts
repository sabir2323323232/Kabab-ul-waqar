import { BumperPlayer, BumperPowerType, BumperPowerUp } from '../types/models';

export const BUMPER_ARENA_INITIAL_RADIUS = 290;
export const BUMPER_ARENA_MIN_RADIUS = 96;
export const BUMPER_SHRINK_DURATION_SEC = 75;
export const BUMPER_CAR_RADIUS = 22;
export const BUMPER_ROOM_CAPACITY = 4;
export const BUMPER_WIN_REWARD_POINTS = 1;
export const BUMPER_DASH_COOLDOWN_MS = 2600;
export const BUMPER_MAX_SPEED = 290;
export const BUMPER_DASH_SPEED = 490;

export const BUMPER_PALETTES = [
  { color: '#F97316', accent: '#FDE68A', label: 'Blaze' },
  { color: '#06B6D4', accent: '#A5F3FC', label: 'Frost' },
  { color: '#10B981', accent: '#A7F3D0', label: 'Viper' },
  { color: '#EC4899', accent: '#FBCFE8', label: 'Neon' },
];

export interface SpawnPoint {
  x: number;
  y: number;
  angle: number;
}

export function getBumperSpawn(slot: number): SpawnPoint {
  const angle = (slot * Math.PI) / 2 + Math.PI / 4;
  const dist = 120;
  return {
    x: Math.cos(angle) * dist,
    y: Math.sin(angle) * dist,
    angle: angle + Math.PI, // face toward center
  };
}

export function computeArenaRadius(elapsedSeconds: number): number {
  const progress = Math.max(0, Math.min(1, elapsedSeconds / BUMPER_SHRINK_DURATION_SEC));
  return BUMPER_ARENA_INITIAL_RADIUS - (BUMPER_ARENA_INITIAL_RADIUS - BUMPER_ARENA_MIN_RADIUS) * progress;
}

export function createInitialBumperPlayer(input: {
  id: string;
  name: string;
  tableName: string;
  slot: number;
  isBot?: boolean;
}): BumperPlayer {
  const palette = BUMPER_PALETTES[input.slot % BUMPER_PALETTES.length];
  const sp = getBumperSpawn(input.slot);
  return {
    id: input.id,
    name: input.name,
    tableName: input.tableName,
    slot: input.slot,
    color: palette.color,
    accent: palette.accent,
    x: sp.x,
    y: sp.y,
    vx: 0,
    vy: 0,
    angle: sp.angle,
    alive: true,
    kos: 0,
    joinedAt: Date.now(),
    isBot: Boolean(input.isBot),
  };
}

export interface CarInputState {
  moveX: number; // -1..1
  moveY: number; // -1..1
  dash: boolean;
}

export interface BumperCollisionEvent {
  idA: string;
  idB: string;
  x: number;
  y: number;
  impact: number;
}

export function stepBumperCar(
  car: BumperPlayer,
  input: CarInputState,
  dt: number,
  nowMs: number
): { car: BumperPlayer; dashed: boolean } {
  if (!car.alive) return { car, dashed: false };

  const hasTurbo = (car.turboUntil ?? 0) > nowMs;
  const maxSpeed = hasTurbo ? BUMPER_MAX_SPEED * 1.32 : BUMPER_MAX_SPEED;
  const accel = hasTurbo ? 980 : 720;

  let { vx, vy, angle, dashReadyAt } = car;
  let dashed = false;

  const mag = Math.hypot(input.moveX, input.moveY);
  const nx = mag > 0.05 ? input.moveX / Math.max(1, mag) : 0;
  const ny = mag > 0.05 ? input.moveY / Math.max(1, mag) : 0;

  if (mag > 0.05) {
    vx += nx * accel * dt;
    vy += ny * accel * dt;
    angle = Math.atan2(ny, nx);
  } else {
    const drag = Math.pow(0.06, dt);
    vx *= drag;
    vy *= drag;
  }

  // Dash / Ram burst
  if (input.dash && nowMs >= (dashReadyAt ?? 0)) {
    const dashAngle = mag > 0.05 ? Math.atan2(ny, nx) : angle;
    const dashPower = hasTurbo ? BUMPER_DASH_SPEED * 1.2 : BUMPER_DASH_SPEED;
    vx = Math.cos(dashAngle) * dashPower;
    vy = Math.sin(dashAngle) * dashPower;
    angle = dashAngle;
    dashReadyAt = nowMs + (hasTurbo ? BUMPER_DASH_COOLDOWN_MS * 0.65 : BUMPER_DASH_COOLDOWN_MS);
    dashed = true;
  }

  // Clamp speed unless mid-dash knockback
  const spd = Math.hypot(vx, vy);
  const cap = nowMs < (dashReadyAt ?? 0) - (BUMPER_DASH_COOLDOWN_MS - 350) ? BUMPER_DASH_SPEED * 1.35 : maxSpeed;
  if (spd > cap) {
    const soft = Math.max(cap, spd - 650 * dt);
    vx = (vx / spd) * soft;
    vy = (vy / spd) * soft;
  }

  const x = car.x + vx * dt;
  const y = car.y + vy * dt;

  return {
    car: { ...car, x, y, vx, vy, angle, dashReadyAt },
    dashed,
  };
}

export function resolveBumperPairCollisions(
  cars: BumperPlayer[],
  nowMs: number
): { cars: BumperPlayer[]; events: BumperCollisionEvent[]; lastHitBy: Record<string, string> } {
  const next = cars.map((c) => ({ ...c }));
  const events: BumperCollisionEvent[] = [];
  const lastHitBy: Record<string, string> = {};
  const minDist = BUMPER_CAR_RADIUS * 2;

  for (let i = 0; i < next.length; i++) {
    const a = next[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < next.length; j++) {
      const b = next[j];
      if (!b.alive) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= minDist || dist === 0) continue;

      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minDist - dist;

      // Separate cleanly
      a.x -= nx * (overlap * 0.52);
      a.y -= ny * (overlap * 0.52);
      b.x += nx * (overlap * 0.52);
      b.y += ny * (overlap * 0.52);

      // Relative velocity along collision normal
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const velAlongNormal = rvx * nx + rvy * ny;
      const speedA = Math.hypot(a.vx, a.vy);
      const speedB = Math.hypot(b.vx, b.vy);

      const aShield = (a.shieldUntil ?? 0) > nowMs;
      const bShield = (b.shieldUntil ?? 0) > nowMs;
      const aTurbo = (a.turboUntil ?? 0) > nowMs;
      const bTurbo = (b.turboUntil ?? 0) > nowMs;

      const pushFromA = Math.max(185, speedA * 1.18) * (aTurbo ? 1.45 : 1) * (bShield ? 0.45 : 1) * (aShield ? 1.25 : 1);
      const pushFromB = Math.max(185, speedB * 1.18) * (bTurbo ? 1.45 : 1) * (aShield ? 0.45 : 1) * (bShield ? 1.25 : 1);

      // Punchy elastic bumper car bounce!
      if (velAlongNormal < 80) {
        const tangA = a.vx * -ny + a.vy * nx;
        const tangB = b.vx * -ny + b.vy * nx;
        a.vx = -nx * pushFromB + -ny * tangA * 0.65;
        a.vy = -ny * pushFromB + nx * tangA * 0.65;
        b.vx = nx * pushFromA + -ny * tangB * 0.65;
        b.vy = ny * pushFromA + nx * tangB * 0.65;

        const impact = Math.min(1, (speedA + speedB) / 560);
        events.push({
          idA: a.id,
          idB: b.id,
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          impact,
        });
        lastHitBy[a.id] = b.id;
        lastHitBy[b.id] = a.id;
      }
    }
  }

  return { cars: next, events, lastHitBy };
}

export function applyMagnetPulse(
  cars: BumperPlayer[],
  sourceCarId: string,
  dt: number,
  nowMs: number
): BumperPlayer[] {
  const source = cars.find((c) => c.id === sourceCarId && c.alive);
  if (!source || (source.magnetUntil ?? 0) <= nowMs) return cars;

  return cars.map((c) => {
    if (!c.alive || c.id === source.id) return c;
    const dx = c.x - source.x;
    const dy = c.y - source.y;
    const d = Math.hypot(dx, dy);
    if (d > 15 && d < 165) {
      const push = (1 - d / 165) * 460 * dt;
      return { ...c, vx: c.vx + (dx / d) * push, vy: c.vy + (dy / d) * push };
    }
    return c;
  });
}

export function isOutsideArena(x: number, y: number, arenaRadius: number): boolean {
  return Math.hypot(x, y) > arenaRadius + BUMPER_CAR_RADIUS * 0.45;
}

export function spawnRandomPowerUp(arenaRadius: number, seq: number): BumperPowerUp {
  const types: BumperPowerType[] = ['shield', 'turbo', 'magnet'];
  const type = types[seq % types.length];
  const angle = Math.random() * Math.PI * 2;
  const dist = Math.random() * Math.max(25, arenaRadius - 52);
  return {
    id: `pu_${Date.now()}_${seq}`,
    type,
    x: Math.cos(angle) * dist,
    y: Math.sin(angle) * dist,
    spawnedAt: Date.now(),
  };
}

export function computeBotInput(
  bot: BumperPlayer,
  allCars: BumperPlayer[],
  powerUps: BumperPowerUp[],
  arenaRadius: number,
  nowMs: number
): CarInputState {
  if (!bot.alive) return { moveX: 0, moveY: 0, dash: false };

  const distFromCenter = Math.hypot(bot.x, bot.y);
  // Priority 1: stay safe away from shrinking edge
  if (distFromCenter > arenaRadius * 0.72) {
    return {
      moveX: -bot.x / (distFromCenter || 1),
      moveY: -bot.y / (distFromCenter || 1),
      dash: distFromCenter > arenaRadius * 0.88 && nowMs >= (bot.dashReadyAt ?? 0),
    };
  }

  // Priority 2: grab nearby power-up if close
  const closePu = powerUps.find((p) => Math.hypot(p.x - bot.x, p.y - bot.y) < 120);
  if (closePu) {
    const dx = closePu.x - bot.x;
    const dy = closePu.y - bot.y;
    const d = Math.hypot(dx, dy) || 1;
    return { moveX: dx / d, moveY: dy / d, dash: false };
  }

  // Priority 3: slam nearest rival (prefer rivals closer to the edge!)
  const rivals = allCars.filter((c) => c.alive && c.id !== bot.id);
  if (rivals.length === 0) return { moveX: 0, moveY: 0, dash: false };

  let target = rivals[0];
  let bestScore = -9999;
  for (const r of rivals) {
    const dist = Math.hypot(r.x - bot.x, r.y - bot.y);
    const edgeBonus = Math.hypot(r.x, r.y) * 1.15;
    const score = edgeBonus - dist * 0.8;
    if (score > bestScore) {
      bestScore = score;
      target = r;
    }
  }

  const dx = target.x - bot.x;
  const dy = target.y - bot.y;
  const dist = Math.hypot(dx, dy) || 1;
  const shouldDash = dist < 130 && dist > 48 && nowMs >= (bot.dashReadyAt ?? 0);

  return { moveX: dx / dist, moveY: dy / dist, dash: shouldDash };
}

export function getBumperStandingWinner(cars: BumperPlayer[]): BumperPlayer | null {
  const alive = cars.filter((c) => c.alive);
  if (alive.length === 1 && cars.length > 1) return alive[0];
  return null;
}
