import { PoolBall, PoolBallGroup, PoolMode } from '../types/models';

export const TABLE_W = 1000;
export const TABLE_H = 500;
export const BALL_R = 19;
export const POCKET_R = 31;
export const CORNER_POCKET_R = 34;
export const MAX_SHOT_SPEED = 1120; // table units / sec
export const STOP_SPEED = 7;

export interface PocketPos {
  x: number;
  y: number;
  r: number;
}

export const POCKETS: PocketPos[] = [
  { x: 10, y: 10, r: CORNER_POCKET_R },
  { x: TABLE_W / 2, y: 4, r: POCKET_R },
  { x: TABLE_W - 10, y: 10, r: CORNER_POCKET_R },
  { x: 10, y: TABLE_H - 10, r: CORNER_POCKET_R },
  { x: TABLE_W / 2, y: TABLE_H - 4, r: POCKET_R },
  { x: TABLE_W - 10, y: TABLE_H - 10, r: CORNER_POCKET_R },
];

export const BALL_COLORS: Record<number, { color: string; stripe: boolean }> = {
  0: { color: '#FAF8F2', stripe: false },
  1: { color: '#FACC15', stripe: false },
  2: { color: '#2563EB', stripe: false },
  3: { color: '#DC2626', stripe: false },
  4: { color: '#7C3AED', stripe: false },
  5: { color: '#EA580C', stripe: false },
  6: { color: '#16A34A', stripe: false },
  7: { color: '#881337', stripe: false },
  8: { color: '#111827', stripe: false },
  9: { color: '#FACC15', stripe: true },
  10: { color: '#2563EB', stripe: true },
  11: { color: '#DC2626', stripe: true },
  12: { color: '#7C3AED', stripe: true },
  13: { color: '#EA580C', stripe: true },
  14: { color: '#16A34A', stripe: true },
  15: { color: '#881337', stripe: true },
};

export function getBallGroup(ballId: number): 'solid' | 'stripe' | 'eight' | 'cue' {
  if (ballId === 0) return 'cue';
  if (ballId === 8) return 'eight';
  if (ballId >= 1 && ballId <= 7) return 'solid';
  return 'stripe';
}

export function createStandardRack(): PoolBall[] {
  const balls: PoolBall[] = [
    {
      id: 0,
      x: 245,
      y: TABLE_H / 2,
      vx: 0,
      vy: 0,
      potted: false,
      spinZ: 0,
    },
  ];

  // Classic balanced 8-ball triangle: 8-ball in center (row 2, col 1), corners have 1 solid & 1 stripe
  const rackOrder: number[][] = [
    [1],
    [9, 2],
    [3, 8, 10],
    [11, 4, 12, 5],
    [6, 13, 14, 7, 15],
  ];

  const apexX = 700;
  const apexY = TABLE_H / 2;
  const spacing = BALL_R * 2 + 0.5;
  const dx = spacing * Math.cos(Math.PI / 6);

  rackOrder.forEach((row, rIdx) => {
    const rowX = apexX + rIdx * dx;
    const startY = apexY - ((row.length - 1) * spacing) / 2;
    row.forEach((ballId, cIdx) => {
      balls.push({
        id: ballId,
        x: rowX,
        y: startY + cIdx * spacing,
        vx: 0,
        vy: 0,
        potted: false,
        spinZ: 0,
      });
    });
  });

  return balls;
}

export function cloneBalls(balls: PoolBall[]): PoolBall[] {
  return balls.map((b) => ({ ...b }));
}

export function areBallsMoving(balls: PoolBall[]): boolean {
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (!b.potted && (Math.abs(b.vx) > STOP_SPEED || Math.abs(b.vy) > STOP_SPEED)) {
      return true;
    }
  }
  return false;
}

export function isValidCuePlacement(balls: PoolBall[], x: number, y: number): boolean {
  const minX = BALL_R + 6;
  const maxX = TABLE_W - BALL_R - 6;
  const minY = BALL_R + 6;
  const maxY = TABLE_H - BALL_R - 6;
  if (x < minX || x > maxX || y < minY || y > maxY) return false;

  for (const p of POCKETS) {
    if (Math.hypot(x - p.x, y - p.y) < p.r + BALL_R * 0.4) return false;
  }

  for (const b of balls) {
    if (b.id === 0 || b.potted) continue;
    if (Math.hypot(x - b.x, y - b.y) < BALL_R * 2.08) return false;
  }
  return true;
}

export function findSafeCueBallSpot(balls: PoolBall[]): { x: number; y: number } {
  const preferred = [
    { x: 245, y: TABLE_H / 2 },
    { x: 245, y: TABLE_H / 2 - 60 },
    { x: 245, y: TABLE_H / 2 + 60 },
    { x: 180, y: TABLE_H / 2 },
    { x: 310, y: TABLE_H / 2 },
  ];
  for (const pt of preferred) {
    if (isValidCuePlacement(balls, pt.x, pt.y)) return pt;
  }
  for (let x = 120; x <= TABLE_W - 120; x += 28) {
    for (let y = 80; y <= TABLE_H - 80; y += 28) {
      if (isValidCuePlacement(balls, x, y)) return { x, y };
    }
  }
  return { x: 245, y: TABLE_H / 2 };
}

export interface StepEvents {
  pottedIds: number[];
  firstHitBallId: number | null;
  ballCollisions: Array<{ x: number; y: number; speed: number }>;
  railHits: Array<{ x: number; y: number; speed: number }>;
}

/**
 * Deterministic sub-stepped 2D rigid-body physics step for 16 pool balls.
 * Uses equal-mass elastic impulses, rail cushion bounce with spin influence,
 * pocket gravity capture, and smooth rolling friction.
 */
export function stepPoolPhysics(
  balls: PoolBall[],
  dt: number,
  options?: {
    spinX?: number;
    spinY?: number;
    trackEvents?: StepEvents;
  }
): StepEvents {
  const events: StepEvents = options?.trackEvents || {
    pottedIds: [],
    firstHitBallId: null,
    ballCollisions: [],
    railHits: [],
  };

  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  const subSteps = 6;
  const subDt = clampedDt / subSteps;
  const frictionPerSec = 0.72; // realistic baize roll deceleration
  const railRestitution = 0.84;
  const ballRestitution = 0.96;

  for (let s = 0; s < subSteps; s++) {
    // 1. Integrate positions
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.potted) continue;
      b.x += b.vx * subDt;
      b.y += b.vy * subDt;
      const spd = Math.hypot(b.vx, b.vy);
      b.spinZ = (b.spinZ || 0) + (spd * subDt) / BALL_R;
    }

    // 2. Pocket capture check (before rail bounce so balls glide into pockets!)
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.potted) continue;
      for (let pIdx = 0; pIdx < POCKETS.length; pIdx++) {
        const p = POCKETS[pIdx];
        const dist = Math.hypot(b.x - p.x, b.y - p.y);
        if (dist < p.r) {
          b.potted = true;
          b.pocketIndex = pIdx;
          b.vx = 0;
          b.vy = 0;
          b.x = p.x;
          b.y = p.y;
          events.pottedIds.push(b.id);
          break;
        }
        // Subtle pocket lip funnel pull
        if (dist < p.r + BALL_R * 0.75) {
          const pull = 120 * subDt;
          const nx = (p.x - b.x) / (dist || 1);
          const ny = (p.y - b.y) / (dist || 1);
          b.vx += nx * pull;
          b.vy += ny * pull;
        }
      }
    }

    // 3. Rail cushion bounces (skip opening gaps near pockets)
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.potted) continue;

      const nearTopCorner = b.x < 46 || b.x > TABLE_W - 46;
      const nearSideMid = Math.abs(b.x - TABLE_W / 2) < 30;
      const openX = nearTopCorner || nearSideMid;

      const nearSideCorner = b.y < 46 || b.y > TABLE_H - 46;
      const openY = nearSideCorner;

      if (!openX && b.y < BALL_R) {
        b.y = BALL_R;
        const speed = Math.abs(b.vy);
        b.vy = Math.abs(b.vy) * railRestitution;
        if (b.id === 0 && options?.spinX) {
          b.vx += options.spinX * 26;
        }
        if (speed > 25) events.railHits.push({ x: b.x, y: b.y, speed });
      } else if (!openX && b.y > TABLE_H - BALL_R) {
        b.y = TABLE_H - BALL_R;
        const speed = Math.abs(b.vy);
        b.vy = -Math.abs(b.vy) * railRestitution;
        if (b.id === 0 && options?.spinX) {
          b.vx -= options.spinX * 26;
        }
        if (speed > 25) events.railHits.push({ x: b.x, y: b.y, speed });
      }

      if (!openY && b.x < BALL_R) {
        b.x = BALL_R;
        const speed = Math.abs(b.vx);
        b.vx = Math.abs(b.vx) * railRestitution;
        if (b.id === 0 && options?.spinX) {
          b.vy -= options.spinX * 26;
        }
        if (speed > 25) events.railHits.push({ x: b.x, y: b.y, speed });
      } else if (!openY && b.x > TABLE_W - BALL_R) {
        b.x = TABLE_W - BALL_R;
        const speed = Math.abs(b.vx);
        b.vx = -Math.abs(b.vx) * railRestitution;
        if (b.id === 0 && options?.spinX) {
          b.vy += options.spinX * 26;
        }
        if (speed > 25) events.railHits.push({ x: b.x, y: b.y, speed });
      }

      // Hard outer safety clamp so balls can never tunnel outside pocket openings
      if (b.x < 0) { b.x = 0; b.vx = Math.abs(b.vx) * 0.5; }
      if (b.x > TABLE_W) { b.x = TABLE_W; b.vx = -Math.abs(b.vx) * 0.5; }
      if (b.y < 0) { b.y = 0; b.vy = Math.abs(b.vy) * 0.5; }
      if (b.y > TABLE_H) { b.y = TABLE_H; b.vy = -Math.abs(b.vy) * 0.5; }
    }

    // 4. Ball-to-ball elastic collisions
    const minDist = BALL_R * 2;
    const minDistSq = minDist * minDist;
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (a.potted) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (b.potted) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distSq = dx * dx + dy * dy;
        if (distSq >= minDistSq || distSq < 0.0001) continue;

        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const ny = dy / dist;

        // Positional overlap separation
        const overlap = (minDist - dist) * 0.505;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        // Relative velocity along contact normal
        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const velAlongNormal = rvx * nx + rvy * ny;
        if (velAlongNormal > 0) continue;

        const impulse = (-(1 + ballRestitution) * velAlongNormal) * 0.5;
        a.vx -= impulse * nx;
        a.vy -= impulse * ny;
        b.vx += impulse * nx;
        b.vy += impulse * ny;

        // First ball hit tracking for foul detection
        if (events.firstHitBallId === null) {
          if (a.id === 0) events.firstHitBallId = b.id;
          else if (b.id === 0) events.firstHitBallId = a.id;
        }

        // Apply subtle follow/draw spin on the cue ball right on contact
        if ((a.id === 0 || b.id === 0) && options?.spinY) {
          const cue = a.id === 0 ? a : b;
          const dirSign = a.id === 0 ? 1 : -1;
          const spinPush = options.spinY * Math.abs(velAlongNormal) * 0.34;
          cue.vx += nx * dirSign * spinPush;
          cue.vy += ny * dirSign * spinPush;
        }

        const impactSpeed = Math.abs(velAlongNormal);
        if (impactSpeed > 18) {
          events.ballCollisions.push({
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
            speed: impactSpeed,
          });
        }
      }
    }

    // 5. Felt rolling friction & gentle stop threshold
    const damp = Math.exp(-frictionPerSec * subDt);
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.potted) continue;
      b.vx *= damp;
      b.vy *= damp;
      const spd = Math.hypot(b.vx, b.vy);
      if (spd < STOP_SPEED) {
        b.vx = 0;
        b.vy = 0;
      }
    }
  }

  return events;
}

export function applyCueShot(
  balls: PoolBall[],
  angle: number,
  power01: number,
  forceStat: number
): void {
  const cue = balls.find((b) => b.id === 0);
  if (!cue || cue.potted) return;
  const clampedPower = Math.max(0.08, Math.min(1, power01));
  const statMultiplier = 0.86 + (Math.min(10, Math.max(1, forceStat)) / 10) * 0.24;
  const speed = clampedPower * MAX_SHOT_SPEED * statMultiplier;
  cue.vx = Math.cos(angle) * speed;
  cue.vy = Math.sin(angle) * speed;
}

export interface AimPreview {
  hitX: number;
  hitY: number;
  targetBallId: number | null;
  targetDirX: number;
  targetDirY: number;
  cueDeflectX: number;
  cueDeflectY: number;
  distance: number;
}

/**
 * Computes exact ray-circle intersection from cue ball along aim angle
 * for crisp Play-Store style ghost-ball & deflection guide lines.
 */
export function computeAimPreview(balls: PoolBall[], angle: number): AimPreview | null {
  const cue = balls.find((b) => b.id === 0);
  if (!cue || cue.potted) return null;

  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const hitRadius = BALL_R * 2;

  let bestT = 2000;
  let targetBall: PoolBall | null = null;

  // Check ray against all other unpotted balls
  for (const b of balls) {
    if (b.id === 0 || b.potted) continue;
    const fx = cue.x - b.x;
    const fy = cue.y - b.y;
    const proj = fx * dx + fy * dy;
    const c = fx * fx + fy * fy - hitRadius * hitRadius;
    const disc = proj * proj - c;
    if (disc < 0) continue;
    const t = -proj - Math.sqrt(disc);
    if (t > 0.5 && t < bestT) {
      bestT = t;
      targetBall = b;
    }
  }

  // Also check rail walls so line stops neatly at cushion
  const tWalls: number[] = [];
  if (dx > 0.0001) tWalls.push((TABLE_W - BALL_R - cue.x) / dx);
  if (dx < -0.0001) tWalls.push((BALL_R - cue.x) / dx);
  if (dy > 0.0001) tWalls.push((TABLE_H - BALL_R - cue.y) / dy);
  if (dy < -0.0001) tWalls.push((BALL_R - cue.y) / dy);
  const wallT = Math.min(...tWalls.filter((v) => v > 0));

  if (targetBall && bestT < wallT) {
    const hitX = cue.x + dx * bestT;
    const hitY = cue.y + dy * bestT;
    const tx = targetBall.x - hitX;
    const ty = targetBall.y - hitY;
    const tLen = Math.hypot(tx, ty) || 1;
    const targetDirX = tx / tLen;
    const targetDirY = ty / tLen;

    // Perpendicular deflection for cue ball
    const dot = dx * targetDirX + dy * targetDirY;
    let cueDeflectX = dx - dot * targetDirX;
    let cueDeflectY = dy - dot * targetDirY;
    const cLen = Math.hypot(cueDeflectX, cueDeflectY);
    if (cLen > 0.01) {
      cueDeflectX /= cLen;
      cueDeflectY /= cLen;
    } else {
      cueDeflectX = 0;
      cueDeflectY = 0;
    }

    return {
      hitX,
      hitY,
      targetBallId: targetBall.id,
      targetDirX,
      targetDirY,
      cueDeflectX,
      cueDeflectY,
      distance: bestT,
    };
  }

  const finalT = Number.isFinite(wallT) ? wallT : 300;
  return {
    hitX: cue.x + dx * finalT,
    hitY: cue.y + dy * finalT,
    targetBallId: null,
    targetDirX: 0,
    targetDirY: 0,
    cueDeflectX: 0,
    cueDeflectY: 0,
    distance: finalT,
  };
}

export function countRemainingInGroup(balls: PoolBall[], group: PoolBallGroup): number {
  if (group === 'any') {
    return balls.filter((b) => !b.potted && b.id !== 0 && b.id !== 8).length;
  }
  return balls.filter((b) => {
    if (b.potted || b.id === 0 || b.id === 8) return false;
    return group === 'solids' ? b.id >= 1 && b.id <= 7 : b.id >= 9 && b.id <= 15;
  }).length;
}

export function isLegalFirstHit(
  balls: PoolBall[],
  firstHitBallId: number | null,
  shooterGroup: PoolBallGroup,
  mode: PoolMode
): boolean {
  if (firstHitBallId === null) return false;
  if (mode === '4p') return true;
  if (shooterGroup === 'any') return firstHitBallId !== 8;
  const rem = countRemainingInGroup(balls, shooterGroup);
  if (rem === 0) return firstHitBallId === 8;
  return shooterGroup === 'solids'
    ? firstHitBallId >= 1 && firstHitBallId <= 7
    : firstHitBallId >= 9 && firstHitBallId <= 15;
}

export interface ShotResolution {
  keepTurn: boolean;
  foul: boolean;
  ballInHand: boolean;
  assignShooterGroup?: 'solids' | 'stripes';
  assignOpponentGroup?: 'solids' | 'stripes';
  shooterScoreDelta: number;
  winner: 'shooter' | 'opponent' | 'none';
  message: string;
}

/**
 * Resolves a completed shot cleanly for 1v1, 2v2 (team), and 4-player FFA pool.
 */
export function resolvePoolShot(input: {
  mode: PoolMode;
  ballsBeforeShot: PoolBall[];
  ballsAfterShot: PoolBall[];
  pottedIds: number[];
  firstHitBallId: number | null;
  shooterGroup: PoolBallGroup;
  groupsAssigned: boolean;
}): ShotResolution {
  const { mode, ballsBeforeShot, ballsAfterShot, pottedIds, firstHitBallId, shooterGroup, groupsAssigned } = input;
  const scratched = pottedIds.includes(0);
  const pottedEight = pottedIds.includes(8);
  const objPotted = pottedIds.filter((id) => id !== 0 && id !== 8);

  // 4-player Free-For-All points scoring
  if (mode === '4p') {
    const scoreDelta = objPotted.length * 10 + (pottedEight ? 35 : 0) - (scratched ? 10 : 0);
    const remainingObjects = ballsAfterShot.filter((b) => !b.potted && b.id !== 0).length;

    if (scratched) {
      return {
        keepTurn: false,
        foul: true,
        ballInHand: true,
        shooterScoreDelta: scoreDelta,
        winner: remainingObjects === 0 ? 'shooter' : 'none',
        message: 'Scratch! Foul — agle dost ko Ball-in-Hand mila.',
      };
    }
    if (pottedEight && remainingObjects === 0) {
      return {
        keepTurn: false,
        foul: false,
        ballInHand: false,
        shooterScoreDelta: scoreDelta,
        winner: 'shooter',
        message: '8-Ball pot! Shabash, match khatam!',
      };
    }
    if (pottedEight) {
      return {
        keepTurn: true,
        foul: false,
        ballInHand: false,
        shooterScoreDelta: scoreDelta,
        winner: 'none',
        message: '8-Ball bonus +35 Points!',
      };
    }
    if (objPotted.length > 0) {
      return {
        keepTurn: true,
        foul: false,
        ballInHand: false,
        shooterScoreDelta: scoreDelta,
        winner: remainingObjects === 0 ? 'shooter' : 'none',
        message: `Zabardast! +${objPotted.length * 10} Points — ek aur shot!`,
      };
    }
    return {
      keepTurn: false,
      foul: false,
      ballInHand: false,
      shooterScoreDelta: 0,
      winner: 'none',
      message: 'Miss! Ab agle dost ki bari.',
    };
  }

  // Standard 1v1 & 2v2 8-Ball Rules
  const myRemainingBefore =
    shooterGroup === 'any' ? 7 : countRemainingInGroup(ballsBeforeShot, shooterGroup);

  if (pottedEight) {
    if (!scratched && groupsAssigned && myRemainingBefore === 0) {
      return {
        keepTurn: false,
        foul: false,
        ballInHand: false,
        shooterScoreDelta: 50,
        winner: 'shooter',
        message: '8-BALL POT! Behtareen Jeet!',
      };
    }
    return {
      keepTurn: false,
      foul: true,
      ballInHand: false,
      shooterScoreDelta: 0,
      winner: 'opponent',
      message: scratched
        ? '8-Ball ke sath Scratch! Opponent jeet gaya.'
        : '8-Ball jaldi pot ho gayi! Opponent jeet gaya.',
    };
  }

  const legalFirst = isLegalFirstHit(ballsBeforeShot, firstHitBallId, shooterGroup, mode);
  if (scratched || !legalFirst) {
    return {
      keepTurn: false,
      foul: true,
      ballInHand: true,
      shooterScoreDelta: 0,
      winner: 'none',
      message: scratched
        ? 'Scratch (Cue Ball gayi)! Ball-in-Hand mila.'
        : 'Foul! Galat ball ko pehle touch kiya — Ball-in-Hand.',
    };
  }

  // Assign Solids vs Stripes on first clean object pot
  let assignShooterGroup: 'solids' | 'stripes' | undefined;
  let assignOpponentGroup: 'solids' | 'stripes' | undefined;
  let pottedOwn = false;

  if (!groupsAssigned && objPotted.length > 0) {
    const first = objPotted[0];
    assignShooterGroup = first <= 7 ? 'solids' : 'stripes';
    assignOpponentGroup = assignShooterGroup === 'solids' ? 'stripes' : 'solids';
    pottedOwn = true;
  } else if (shooterGroup !== 'any') {
    pottedOwn = objPotted.some((id) =>
      shooterGroup === 'solids' ? id >= 1 && id <= 7 : id >= 9 && id <= 15
    );
  }

  if (pottedOwn) {
    return {
      keepTurn: true,
      foul: false,
      ballInHand: false,
      assignShooterGroup,
      assignOpponentGroup,
      shooterScoreDelta: objPotted.length * 10,
      winner: 'none',
      message: assignShooterGroup
        ? `Aap ${assignShooterGroup === 'solids' ? 'Solids (1–7)' : 'Stripes (9–15)'} ho! Dobara khelo.`
        : `Zabardast pot! Ek aur shot aapka.`,
    };
  }

  return {
    keepTurn: false,
    foul: false,
    ballInHand: false,
    shooterScoreDelta: 0,
    winner: 'none',
    message: 'Bari badal gayi!',
  };
}

/**
 * Smart Pool Bot planner: searches target balls & pockets for the cleanest aligned shot.
 */
export function planBotPoolShot(
  balls: PoolBall[],
  botGroup: PoolBallGroup,
  mode: PoolMode,
  difficulty: 'easy' | 'medium' | 'pro' = 'medium'
): { angle: number; power: number } {
  const cue = balls.find((b) => b.id === 0);
  if (!cue || cue.potted) return { angle: 0, power: 0.7 };

  const rem = countRemainingInGroup(balls, botGroup);
  const candidates = balls.filter((b) => {
    if (b.potted || b.id === 0) return false;
    if (mode === '4p') return true;
    if (botGroup === 'any') return b.id !== 8;
    if (rem === 0) return b.id === 8;
    return botGroup === 'solids' ? b.id >= 1 && b.id <= 7 : b.id >= 9 && b.id <= 15;
  });

  if (candidates.length === 0) return { angle: 0, power: 0.65 };

  let bestScore = -Infinity;
  let bestAngle = 0;
  let bestPower = 0.72;

  for (const ball of candidates) {
    for (const pocket of POCKETS) {
      const toPocketX = pocket.x - ball.x;
      const toPocketY = pocket.y - ball.y;
      const pocketDist = Math.hypot(toPocketX, toPocketY) || 1;
      const pnx = toPocketX / pocketDist;
      const pny = toPocketY / pocketDist;

      // Ghost ball position directly behind target ball relative to pocket
      const ghostX = ball.x - pnx * (BALL_R * 2);
      const ghostY = ball.y - pny * (BALL_R * 2);

      const shotX = ghostX - cue.x;
      const shotY = ghostY - cue.y;
      const shotDist = Math.hypot(shotX, shotY) || 1;
      const snx = shotX / shotDist;
      const sny = shotY / shotDist;

      const alignment = snx * pnx + sny * pny;
      if (alignment < 0.2) continue;

      const preview = computeAimPreview(balls, Math.atan2(shotY, shotX));
      if (!preview || preview.targetBallId !== ball.id) continue;

      const score = alignment * 120 - shotDist * 0.08 - pocketDist * 0.07;
      if (score > bestScore) {
        bestScore = score;
        bestAngle = Math.atan2(shotY, shotX);
        bestPower = Math.min(0.95, Math.max(0.45, (shotDist + pocketDist) / 980 + 0.24));
      }
    }
  }

  // Fallback: aim straight at nearest valid ball
  if (bestScore === -Infinity) {
    let nearest = candidates[0];
    let minD = Infinity;
    for (const b of candidates) {
      const d = Math.hypot(b.x - cue.x, b.y - cue.y);
      if (d < minD) { minD = d; nearest = b; }
    }
    bestAngle = Math.atan2(nearest.y - cue.y, nearest.x - cue.x);
    bestPower = 0.72;
  }

  const jitter =
    difficulty === 'pro' ? 0.015 : difficulty === 'medium' ? 0.045 : 0.085;
  bestAngle += (Math.random() - 0.5) * jitter;
  return { angle: bestAngle, power: bestPower };
}
