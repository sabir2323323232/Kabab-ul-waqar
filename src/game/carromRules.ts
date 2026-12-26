import { CarromCoin, CarromCoinColor } from '../types/models';

export const CARROM_BOARD_SIZE = 600;
export const CARROM_MARGIN = 42; // wood frame thickness
export const CARROM_PLAY_MIN = CARROM_MARGIN;
export const CARROM_PLAY_MAX = CARROM_BOARD_SIZE - CARROM_MARGIN;
export const CARROM_CENTER = CARROM_BOARD_SIZE / 2;
export const CARROM_COIN_RADIUS = 13.5;
export const CARROM_STRIKER_RADIUS = 18;
export const CARROM_POCKET_RADIUS = 25;
export const CARROM_MAX_SHOT_SPEED = 1120;
export const CARROM_WIN_REWARD_POINTS = 1;

export interface CarromPocket {
  id: number;
  x: number;
  y: number;
}

export const CARROM_POCKETS: CarromPocket[] = [
  { id: 0, x: CARROM_PLAY_MIN + 15, y: CARROM_PLAY_MIN + 15 },
  { id: 1, x: CARROM_PLAY_MAX - 15, y: CARROM_PLAY_MIN + 15 },
  { id: 2, x: CARROM_PLAY_MIN + 15, y: CARROM_PLAY_MAX - 15 },
  { id: 3, x: CARROM_PLAY_MAX - 15, y: CARROM_PLAY_MAX - 15 },
];

export interface CarromBaseline {
  axis: 'x' | 'y';
  fixed: number;
  min: number;
  max: number;
}

export function getBaselineForSeat(seat: number): CarromBaseline {
  switch (seat % 4) {
    case 0: // Bottom (White)
      return { axis: 'x', fixed: CARROM_PLAY_MAX - 68, min: CARROM_PLAY_MIN + 95, max: CARROM_PLAY_MAX - 95 };
    case 1: // Top (Black)
      return { axis: 'x', fixed: CARROM_PLAY_MIN + 68, min: CARROM_PLAY_MIN + 95, max: CARROM_PLAY_MAX - 95 };
    case 2: // Left (White 2v2)
      return { axis: 'y', fixed: CARROM_PLAY_MIN + 68, min: CARROM_PLAY_MIN + 95, max: CARROM_PLAY_MAX - 95 };
    default: // Right (Black 2v2)
      return { axis: 'y', fixed: CARROM_PLAY_MAX - 68, min: CARROM_PLAY_MIN + 95, max: CARROM_PLAY_MAX - 95 };
  }
}

export function createInitialCarromCoins(): CarromCoin[] {
  const coins: CarromCoin[] = [];
  const d = CARROM_COIN_RADIUS * 2.08;

  // Center Red Queen
  coins.push({
    id: 'queen',
    color: 'red',
    x: CARROM_CENTER,
    y: CARROM_CENTER,
    vx: 0,
    vy: 0,
    pocketed: false,
  });

  // Inner ring: 6 alternating coins
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const color: CarromCoinColor = i % 2 === 0 ? 'white' : 'black';
    coins.push({
      id: `inner_${i}`,
      color,
      x: CARROM_CENTER + Math.cos(angle) * d,
      y: CARROM_CENTER + Math.sin(angle) * d,
      vx: 0,
      vy: 0,
      pocketed: false,
    });
  }

  // Outer ring: 12 alternating coins (6 white, 6 black)
  const outerDist = d * 2.02;
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6 + Math.PI / 12;
    const color: CarromCoinColor = i % 2 === 0 ? 'white' : 'black';
    coins.push({
      id: `outer_${i}`,
      color,
      x: CARROM_CENTER + Math.cos(angle) * outerDist,
      y: CARROM_CENTER + Math.sin(angle) * outerDist,
      vx: 0,
      vy: 0,
      pocketed: false,
    });
  }

  return coins;
}

export interface CarromBody {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  mass: number;
  isStriker?: boolean;
  pocketed: boolean;
}

export interface CarromStepResult {
  coins: CarromCoin[];
  striker: CarromBody;
  pocketedThisStep: string[]; // coin ids or 'striker'
  collisionIntensity: number;
  allStopped: boolean;
}

export function stepCarromPhysics(
  coins: CarromCoin[],
  strikerInput: CarromBody,
  dtSeconds: number
): CarromStepResult {
  const substeps = 6;
  const dt = Math.min(0.032, dtSeconds) / substeps;
  const wallRestitution = 0.78;
  const coinRestitution = 0.89;
  const frictionPerStep = Math.pow(0.24, dt);

  const bodies: CarromBody[] = coins.map((c) => ({
    id: c.id,
    x: c.x,
    y: c.y,
    vx: c.vx,
    vy: c.vy,
    radius: CARROM_COIN_RADIUS,
    mass: 1,
    pocketed: c.pocketed,
  }));
  const striker: CarromBody = { ...strikerInput };
  bodies.push(striker);

  const pocketedThisStep: string[] = [];
  let maxImpact = 0;

  for (let s = 0; s < substeps; s++) {
    // 1. Move + friction + wall bounce
    for (const b of bodies) {
      if (b.pocketed) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      b.vx *= frictionPerStep;
      b.vy *= frictionPerStep;
      if (Math.hypot(b.vx, b.vy) < 8) {
        b.vx = 0;
        b.vy = 0;
      }

      // Wall bounce
      if (b.x - b.radius < CARROM_PLAY_MIN) {
        b.x = CARROM_PLAY_MIN + b.radius;
        maxImpact = Math.max(maxImpact, Math.abs(b.vx) / 700);
        b.vx = Math.abs(b.vx) * wallRestitution;
      } else if (b.x + b.radius > CARROM_PLAY_MAX) {
        b.x = CARROM_PLAY_MAX - b.radius;
        maxImpact = Math.max(maxImpact, Math.abs(b.vx) / 700);
        b.vx = -Math.abs(b.vx) * wallRestitution;
      }
      if (b.y - b.radius < CARROM_PLAY_MIN) {
        b.y = CARROM_PLAY_MIN + b.radius;
        maxImpact = Math.max(maxImpact, Math.abs(b.vy) / 700);
        b.vy = Math.abs(b.vy) * wallRestitution;
      } else if (b.y + b.radius > CARROM_PLAY_MAX) {
        b.y = CARROM_PLAY_MAX - b.radius;
        maxImpact = Math.max(maxImpact, Math.abs(b.vy) / 700);
        b.vy = -Math.abs(b.vy) * wallRestitution;
      }
    }

    // 2. Pairwise elastic collisions
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (a.pocketed) continue;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        if (b.pocketed) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.radius + b.radius;
        if (dist >= minDist || dist === 0) continue;

        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = minDist - dist;
        const invMassA = 1 / a.mass;
        const invMassB = 1 / b.mass;
        const totalInvMass = invMassA + invMassB;

        a.x -= nx * overlap * (invMassA / totalInvMass);
        a.y -= ny * overlap * (invMassA / totalInvMass);
        b.x += nx * overlap * (invMassB / totalInvMass);
        b.y += ny * overlap * (invMassB / totalInvMass);

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const velAlongNormal = rvx * nx + rvy * ny;
        if (velAlongNormal > 0) continue;

        const jImpulse = (-(1 + coinRestitution) * velAlongNormal) / totalInvMass;
        const ix = jImpulse * nx;
        const iy = jImpulse * ny;

        a.vx -= ix * invMassA;
        a.vy -= iy * invMassA;
        b.vx += ix * invMassB;
        b.vy += iy * invMassB;

        maxImpact = Math.max(maxImpact, Math.min(1, Math.abs(velAlongNormal) / 680));
      }
    }

    // 3. Pocket suction check
    for (const b of bodies) {
      if (b.pocketed) continue;
      for (const p of CARROM_POCKETS) {
        const d = Math.hypot(b.x - p.x, b.y - p.y);
        if (d < CARROM_POCKET_RADIUS) {
          b.pocketed = true;
          b.vx = 0;
          b.vy = 0;
          b.x = p.x;
          b.y = p.y;
          pocketedThisStep.push(b.id);
          break;
        }
      }
    }
  }

  const nextCoins: CarromCoin[] = coins.map((orig, idx) => {
    const b = bodies[idx];
    return {
      ...orig,
      x: b.x,
      y: b.y,
      vx: b.vx,
      vy: b.vy,
      pocketed: b.pocketed,
    };
  });

  const allStopped = bodies.every((b) => b.pocketed || (b.vx === 0 && b.vy === 0));

  return {
    coins: nextCoins,
    striker,
    pocketedThisStep,
    collisionIntensity: maxImpact,
    allStopped,
  };
}

export interface TurnResolutionInput {
  coins: CarromCoin[];
  pocketedIds: string[];
  shooterTeam: 'white' | 'black';
  queenPendingTeam: 'white' | 'black' | null;
  queenOwnerTeam: 'white' | 'black' | null;
}

export interface TurnResolutionOutput {
  coins: CarromCoin[];
  keepTurn: boolean;
  queenPendingTeam: 'white' | 'black' | null;
  queenOwnerTeam: 'white' | 'black' | null;
  callout: string;
  foul: boolean;
  winnerTeam: 'white' | 'black' | null;
}

function respawnCoinAtCenter(coins: CarromCoin[], predicate: (c: CarromCoin) => boolean): CarromCoin[] {
  const idx = coins.findIndex(predicate);
  if (idx === -1) return coins;
  const copy = coins.map((c) => ({ ...c }));
  // Find open spot near center
  let rx = CARROM_CENTER;
  let ry = CARROM_CENTER;
  for (let attempt = 0; attempt < 24; attempt++) {
    const radius = attempt === 0 ? 0 : 18 + Math.floor(attempt / 6) * 28;
    const ang = (attempt * Math.PI) / 3;
    const cx = CARROM_CENTER + Math.cos(ang) * radius;
    const cy = CARROM_CENTER + Math.sin(ang) * radius;
    const collides = copy.some(
      (other, oIdx) => oIdx !== idx && !other.pocketed && Math.hypot(other.x - cx, other.y - cy) < CARROM_COIN_RADIUS * 2.1
    );
    if (!collides) {
      rx = cx;
      ry = cy;
      break;
    }
  }
  copy[idx] = { ...copy[idx], pocketed: false, x: rx, y: ry, vx: 0, vy: 0 };
  return copy;
}

export function resolveCarromTurn(input: TurnResolutionInput): TurnResolutionOutput {
  let coins = input.coins.map((c) => ({ ...c }));
  const strikerFoul = input.pocketedIds.includes('striker');
  const pocketedCoins = input.pocketedIds
    .filter((id) => id !== 'striker')
    .map((id) => coins.find((c) => c.id === id))
    .filter((c): c is CarromCoin => Boolean(c));

  const ownPocketed = pocketedCoins.some((c) => c.color === input.shooterTeam);
  const redPocketed = pocketedCoins.some((c) => c.color === 'red');

  let queenPendingTeam = input.queenPendingTeam;
  let queenOwnerTeam = input.queenOwnerTeam;
  let keepTurn = false;
  let callout = '';

  if (strikerFoul) {
    callout = 'Foul! Striker Pocket';
    // Return 1 pocketed coin of shooter (if any)
    coins = respawnCoinAtCenter(coins, (c) => c.pocketed && c.color === input.shooterTeam);
    // If shooter had pending queen, return queen too
    if (queenPendingTeam === input.shooterTeam || redPocketed) {
      coins = respawnCoinAtCenter(coins, (c) => c.color === 'red');
      queenPendingTeam = null;
    }
    keepTurn = false;
  } else {
    if (redPocketed && ownPocketed) {
      queenOwnerTeam = input.shooterTeam;
      queenPendingTeam = null;
      keepTurn = true;
      callout = 'Queen Covered! +3';
    } else if (redPocketed) {
      queenPendingTeam = input.shooterTeam;
      keepTurn = true;
      callout = 'Queen Pocketed! Cover Karo';
    } else if (queenPendingTeam === input.shooterTeam) {
      if (ownPocketed) {
        queenOwnerTeam = input.shooterTeam;
        queenPendingTeam = null;
        keepTurn = true;
        callout = 'Queen Covered! +3';
      } else {
        // Failed to cover queen -> return to center
        coins = respawnCoinAtCenter(coins, (c) => c.color === 'red');
        queenPendingTeam = null;
        keepTurn = false;
        callout = 'Queen Wapas!';
      }
    } else if (ownPocketed) {
      keepTurn = true;
      callout = 'Nice Shot!';
    }
  }

  const whiteRemaining = coins.filter((c) => c.color === 'white' && !c.pocketed).length;
  const blackRemaining = coins.filter((c) => c.color === 'black' && !c.pocketed).length;
  let winnerTeam: 'white' | 'black' | null = null;
  if (whiteRemaining === 0) winnerTeam = 'white';
  else if (blackRemaining === 0) winnerTeam = 'black';

  return {
    coins,
    keepTurn: winnerTeam ? false : keepTurn,
    queenPendingTeam,
    queenOwnerTeam,
    callout,
    foul: strikerFoul,
    winnerTeam,
  };
}

export function getCarromScores(
  coins: CarromCoin[],
  queenOwnerTeam: 'white' | 'black' | null
): { white: number; black: number; whiteLeft: number; blackLeft: number } {
  const whitePocketed = coins.filter((c) => c.color === 'white' && c.pocketed).length;
  const blackPocketed = coins.filter((c) => c.color === 'black' && c.pocketed).length;
  return {
    white: whitePocketed + (queenOwnerTeam === 'white' ? 3 : 0),
    black: blackPocketed + (queenOwnerTeam === 'black' ? 3 : 0),
    whiteLeft: 9 - whitePocketed,
    blackLeft: 9 - blackPocketed,
  };
}

export function computeAiCarromShot(
  coins: CarromCoin[],
  aiTeam: 'white' | 'black',
  seat: number
): { strikerX: number; strikerY: number; vx: number; vy: number } {
  const base = getBaselineForSeat(seat);
  const targets = coins.filter((c) => !c.pocketed && (c.color === aiTeam || c.color === 'red'));
  const target = targets[0] || coins.find((c) => !c.pocketed);

  if (!target) {
    return { strikerX: CARROM_CENTER, strikerY: base.fixed, vx: 0, vy: 500 };
  }

  // Pick nearest top/bottom pocket to target coin to align striker -> coin -> pocket
  let bestPocket = CARROM_POCKETS[0];
  let bestDist = Infinity;
  for (const p of CARROM_POCKETS) {
    const d = Math.hypot(p.x - target.x, p.y - target.y);
    if (d < bestDist) {
      bestDist = d;
      bestPocket = p;
    }
  }

  // Ghost point slightly behind coin from pocket direction
  const px = bestPocket.x - target.x;
  const py = bestPocket.y - target.y;
  const pd = Math.hypot(px, py) || 1;
  const ghostX = target.x - (px / pd) * (CARROM_COIN_RADIUS * 1.9);
  const ghostY = target.y - (py / pd) * (CARROM_COIN_RADIUS * 1.9);

  // Align striker X smoothly inside baseline
  const idealX = Math.max(base.min, Math.min(base.max, target.x - (px / pd) * 60));
  const strikerX = base.axis === 'x' ? idealX : base.fixed;
  const strikerY = base.axis === 'x' ? base.fixed : idealX;

  const dx = ghostX - strikerX;
  const dy = ghostY - strikerY;
  const dist = Math.hypot(dx, dy) || 1;
  const power = Math.min(CARROM_MAX_SHOT_SPEED * 0.9, Math.max(580, dist * 2.25));

  return {
    strikerX,
    strikerY,
    vx: (dx / dist) * power,
    vy: (dy / dist) * power,
  };
}
