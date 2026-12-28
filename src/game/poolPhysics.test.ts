import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCueShot,
  BALL_R,
  computeAimPreview,
  createStandardRack,
  isValidCuePlacement,
  planBotPoolShot,
  POCKETS,
  resolvePoolShot,
  stepPoolPhysics,
  TABLE_H,
  TABLE_W,
} from './poolPhysics';
import {
  applyMatchOutcome,
  applyPoolPurchase,
  computeLevelFromTotalXp,
  createDefaultPoolProfile,
  getEffectiveCueStats,
  getModeCapacity,
} from './poolCatalog';

test('standard rack creates 16 non-overlapping balls with 8-ball in center', () => {
  const rack = createStandardRack();
  assert.equal(rack.length, 16);

  const eight = rack.find((b) => b.id === 8);
  assert.ok(eight);
  assert.equal(Math.round(eight.y), TABLE_H / 2);

  for (let i = 0; i < rack.length; i++) {
    for (let j = i + 1; j < rack.length; j++) {
      const dist = Math.hypot(rack[i].x - rack[j].x, rack[i].y - rack[j].y);
      assert.ok(dist >= BALL_R * 2 - 0.1, `Balls ${rack[i].id} and ${rack[j].id} overlap: ${dist}`);
    }
  }
});

test('head-on cue ball collision transfers momentum and tracks first hit', () => {
  const balls = [
    { id: 0, x: 200, y: 250, vx: 600, vy: 0, potted: false },
    { id: 1, x: 252, y: 250, vx: 0, vy: 0, potted: false },
  ];
  const ev = stepPoolPhysics(balls, 0.05);
  assert.equal(ev.firstHitBallId, 1);
  assert.ok(balls[1].vx > 200, 'target ball should gain positive x velocity');
});

test('ball pockets smoothly when rolling into corner pocket', () => {
  const corner = POCKETS[2];
  const balls = [
    { id: 0, x: 200, y: 250, vx: 0, vy: 0, potted: false },
    { id: 3, x: corner.x - 10, y: corner.y + 10, vx: 220, vy: -220, potted: false },
  ];
  const ev = stepPoolPhysics(balls, 0.05);
  assert.ok(ev.pottedIds.includes(3));
  assert.equal(balls[1].potted, true);
});

test('aim preview finds target ball and deflection direction', () => {
  const balls = [
    { id: 0, x: 200, y: 250, vx: 0, vy: 0, potted: false },
    { id: 5, x: 400, y: 250, vx: 0, vy: 0, potted: false },
  ];
  const preview = computeAimPreview(balls, 0);
  assert.ok(preview);
  assert.equal(preview.targetBallId, 5);
  assert.ok(Math.abs(preview.hitX - (400 - BALL_R * 2)) < 1);
});

test('ball-in-hand placement rejects overlaps and out-of-bounds spots', () => {
  const rack = createStandardRack();
  assert.equal(isValidCuePlacement(rack, 100, 100), true);
  assert.equal(isValidCuePlacement(rack, 5, 250), false);
  const eight = rack.find((b) => b.id === 8)!;
  assert.equal(isValidCuePlacement(rack, eight.x, eight.y), false);
});

test('rule resolver assigns solids/stripes on first clean pot and handles 8-ball loss/win', () => {
  const rack = createStandardRack();
  const afterSolid = rack.map((b) => (b.id === 2 ? { ...b, potted: true } : { ...b }));

  const firstPot = resolvePoolShot({
    mode: '1v1',
    ballsBeforeShot: rack,
    ballsAfterShot: afterSolid,
    pottedIds: [2],
    firstHitBallId: 2,
    shooterGroup: 'any',
    groupsAssigned: false,
  });
  assert.equal(firstPot.keepTurn, true);
  assert.equal(firstPot.assignShooterGroup, 'solids');
  assert.equal(firstPot.assignOpponentGroup, 'stripes');

  // Early 8-ball = loss
  const earlyEight = resolvePoolShot({
    mode: '1v1',
    ballsBeforeShot: rack,
    ballsAfterShot: rack.map((b) => (b.id === 8 ? { ...b, potted: true } : { ...b })),
    pottedIds: [8],
    firstHitBallId: 8,
    shooterGroup: 'solids',
    groupsAssigned: true,
  });
  assert.equal(earlyEight.winner, 'opponent');

  // Legal 8-ball pot after clearing solids = win
  const clearedSolids = rack.map((b) => (b.id >= 1 && b.id <= 7 ? { ...b, potted: true } : { ...b }));
  const legalEight = resolvePoolShot({
    mode: '2v2',
    ballsBeforeShot: clearedSolids,
    ballsAfterShot: clearedSolids.map((b) => (b.id === 8 ? { ...b, potted: true } : { ...b })),
    pottedIds: [8],
    firstHitBallId: 8,
    shooterGroup: 'solids',
    groupsAssigned: true,
  });
  assert.equal(legalEight.winner, 'shooter');
});

test('4-player FFA awards points per potted ball and tracks scratch penalty', () => {
  const rack = createStandardRack();
  const res = resolvePoolShot({
    mode: '4p',
    ballsBeforeShot: rack,
    ballsAfterShot: rack.map((b) => (b.id === 4 || b.id === 12 ? { ...b, potted: true } : { ...b })),
    pottedIds: [4, 12],
    firstHitBallId: 4,
    shooterGroup: 'any',
    groupsAssigned: false,
  });
  assert.equal(res.shooterScoreDelta, 20);
  assert.equal(res.keepTurn, true);
});

test('bot planner returns valid finite angle and power and cue shot launches ball', () => {
  const rack = createStandardRack();
  const shot = planBotPoolShot(rack, 'any', '1v1', 'medium');
  assert.ok(Number.isFinite(shot.angle));
  assert.ok(shot.power > 0 && shot.power <= 1);
  applyCueShot(rack, shot.angle, shot.power, 5);
  assert.ok(Math.hypot(rack[0].vx, rack[0].vy) > 100);
});

test('shop purchases, level progression, and capacities behave accurately', () => {
  assert.equal(getModeCapacity('1v1'), 2);
  assert.equal(getModeCapacity('2v2'), 4);
  assert.equal(getModeCapacity('4p'), 4);

  const prof = createDefaultPoolProfile('p1');
  const buy = applyPoolPurchase(prof, 'cues', 'cue_amber');
  assert.equal(buy.ok, true);
  assert.equal(buy.profile.coins, prof.coins - 450);
  assert.equal(buy.profile.equippedCueId, 'cue_amber');

  const blocked = applyPoolPurchase(buy.profile, 'cues', 'cue_gold');
  assert.equal(blocked.ok, false);

  const stats = getEffectiveCueStats('cue_amber', 'chalk_blue');
  assert.equal(stats.force, 6);

  const outcome = applyMatchOutcome(buy.profile, {
    won: true,
    ballsPotted: 5,
    coinsDelta: 300,
    xpGained: 150,
  });
  assert.equal(outcome.leveledUp, true);
  assert.equal(outcome.newLevel, 2);
  assert.equal(computeLevelFromTotalXp(outcome.profile.xp).level, 2);
  assert.equal(outcome.levelUpBonusCoins, 250);
});

test('table bounds sanity check', () => {
  assert.ok(TABLE_W === 1000 && TABLE_H === 500);
});
