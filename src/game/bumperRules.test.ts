import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUMPER_ARENA_INITIAL_RADIUS,
  BUMPER_ARENA_MIN_RADIUS,
  BUMPER_SHRINK_DURATION_SEC,
  computeArenaRadius,
  createInitialBumperPlayer,
  getBumperStandingWinner,
  isOutsideArena,
  resolveBumperPairCollisions,
  stepBumperCar,
} from './bumperRules.ts';

test('computeArenaRadius shrinks from initial radius to min radius', () => {
  assert.equal(computeArenaRadius(0), BUMPER_ARENA_INITIAL_RADIUS);
  assert.equal(computeArenaRadius(BUMPER_SHRINK_DURATION_SEC), BUMPER_ARENA_MIN_RADIUS);
  assert.ok(computeArenaRadius(BUMPER_SHRINK_DURATION_SEC / 2) < BUMPER_ARENA_INITIAL_RADIUS);
  assert.ok(computeArenaRadius(BUMPER_SHRINK_DURATION_SEC / 2) > BUMPER_ARENA_MIN_RADIUS);
});

test('stepBumperCar accelerates and triggers dash cooldown', () => {
  const car = createInitialBumperPlayer({ id: 'p1', name: 'Ali', tableName: 'T1', slot: 0 });
  const now = 10000;
  const res = stepBumperCar(car, { moveX: 1, moveY: 0, dash: true }, 0.05, now);
  assert.equal(res.dashed, true);
  assert.ok(res.car.vx > 350);
  assert.ok((res.car.dashReadyAt ?? 0) > now);
});

test('resolveBumperPairCollisions pushes overlapping cars apart with knockback', () => {
  const a = { ...createInitialBumperPlayer({ id: 'a', name: 'A', tableName: 'T1', slot: 0 }), x: 0, y: 0, vx: 220, vy: 0 };
  const b = { ...createInitialBumperPlayer({ id: 'b', name: 'B', tableName: 'T2', slot: 1 }), x: 30, y: 0, vx: -100, vy: 0 };
  const res = resolveBumperPairCollisions([a, b], 1000);
  assert.equal(res.events.length, 1);
  assert.ok(res.cars[0].vx < 0);
  assert.ok(res.cars[1].vx > 0);
  assert.ok(res.cars[1].x - res.cars[0].x >= 43);
});

test('isOutsideArena and getBumperStandingWinner detect elimination accurately', () => {
  assert.equal(isOutsideArena(0, 0, 200), false);
  assert.equal(isOutsideArena(240, 0, 200), true);

  const a = createInitialBumperPlayer({ id: 'a', name: 'A', tableName: 'T1', slot: 0 });
  const b = { ...createInitialBumperPlayer({ id: 'b', name: 'B', tableName: 'T2', slot: 1 }), alive: false };
  const winner = getBumperStandingWinner([a, b]);
  assert.equal(winner?.id, 'a');
});
