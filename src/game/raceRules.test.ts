import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateWinnerReward,
  findNextOpenLane,
  getRoomPlayersSorted,
  isRoomReadyToStart,
  RACE_WIN_REWARD_POINTS,
  ROOM_CAPACITY,
  stepCarPhysics,
  TRACK_LENGTH_METERS,
} from './raceRules';

test('room requires 4 players to start automatically', () => {
  assert.equal(ROOM_CAPACITY, 4);
  assert.equal(
    isRoomReadyToStart({
      id: 'r1',
      name: 'Room 1',
      status: 'waiting',
      createdAt: 1,
      createdBy: 'u1',
      players: {
        u1: { name: 'A', tableName: 'T1', lane: 0, color: '#000', progress: 0, speed: 0, joinedAt: 1 },
        u2: { name: 'B', tableName: 'T2', lane: 1, color: '#000', progress: 0, speed: 0, joinedAt: 2 },
        u3: { name: 'C', tableName: 'T3', lane: 2, color: '#000', progress: 0, speed: 0, joinedAt: 3 },
      },
    }),
    false
  );
  assert.equal(
    isRoomReadyToStart({
      id: 'r1',
      name: 'Room 1',
      status: 'waiting',
      createdAt: 1,
      createdBy: 'u1',
      players: {
        u1: { name: 'A', tableName: 'T1', lane: 0, color: '#000', progress: 0, speed: 0, joinedAt: 1 },
        u2: { name: 'B', tableName: 'T2', lane: 1, color: '#000', progress: 0, speed: 0, joinedAt: 2 },
        u3: { name: 'C', tableName: 'T3', lane: 2, color: '#000', progress: 0, speed: 0, joinedAt: 3 },
        u4: { name: 'D', tableName: 'T4', lane: 3, color: '#000', progress: 0, speed: 0, joinedAt: 4 },
      },
    }),
    true
  );
});

test('stepCarPhysics accelerates, brakes, and slows on breaker if speeding', () => {
  const fast = stepCarPhysics({
    progress: 0,
    speed: 40,
    accelerating: true,
    braking: false,
    dtSeconds: 0.05,
    inBreaker: false,
  });
  assert.ok(fast.speed > 40);
  assert.ok(fast.progress > 0);

  const slowed = stepCarPhysics({
    progress: 100,
    speed: 80,
    accelerating: false,
    braking: true,
    dtSeconds: 0.05,
    inBreaker: false,
  });
  assert.ok(slowed.speed < 80);

  const bumped = stepCarPhysics({
    progress: 260,
    speed: 95,
    accelerating: true,
    braking: false,
    dtSeconds: 0.05,
    inBreaker: true,
  });
  assert.equal(bumped.hitBreaker, true);
  assert.ok(bumped.speed < 50);

  const capped = stepCarPhysics({
    progress: TRACK_LENGTH_METERS - 1,
    speed: 100,
    accelerating: true,
    braking: false,
    dtSeconds: 0.05,
    inBreaker: false,
  });
  assert.equal(capped.progress, TRACK_LENGTH_METERS);
});

test('only #1 finisher in online room earns +1 point', () => {
  assert.equal(RACE_WIN_REWARD_POINTS, 1);
  assert.equal(calculateWinnerReward(1, false), 1);
  assert.equal(calculateWinnerReward(2, false), 0);
  assert.equal(calculateWinnerReward(1, true), 0);
});

test('getRoomPlayersSorted ranks finishers first by finish time then progress', () => {
  const sorted = getRoomPlayersSorted({
    id: 'r1',
    name: 'Room 1',
    status: 'racing',
    createdAt: 1,
    createdBy: 'u1',
    players: {
      u1: { name: 'Slow', tableName: 'T1', lane: 0, color: '#000', progress: 800, speed: 50, joinedAt: 1 },
      u2: { name: 'Second', tableName: 'T2', lane: 1, color: '#000', progress: 1000, speed: 0, joinedAt: 2, finishedAt: 5000 },
      u3: { name: 'First', tableName: 'T3', lane: 2, color: '#000', progress: 1000, speed: 0, joinedAt: 3, finishedAt: 4200 },
    },
  });
  assert.deepEqual(
    sorted.map((p) => p.name),
    ['First', 'Second', 'Slow']
  );
  assert.equal(findNextOpenLane({ id: 'r1', name: 'R', status: 'waiting', createdAt: 1, createdBy: 'u1', players: { u1: { name: 'A', tableName: 'T1', lane: 0, color: '#000', progress: 0, speed: 0, joinedAt: 1 } } }), 1);
});
