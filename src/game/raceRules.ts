import { RacePlayer, RaceRoom } from '../types/models';

export const ROOM_CAPACITY = 4;
export const TRACK_LENGTH_METERS = 1000;
export const MAX_SPEED = 115; // meters/sec scaled nicely for ~10-18s exciting sprint
export const ACCEL_RATE = 92;
export const BRAKE_RATE = 150;
export const COAST_DRAG = 36;
export const RACE_WIN_REWARD_POINTS = 1;

export const CAR_COLORS = ['#D97706', '#2563EB', '#059669', '#DC2626'];

export interface SpeedBreaker {
  id: number;
  atMeter: number;
  label: string;
}

export const TRACK_BREAKERS: SpeedBreaker[] = [
  { id: 1, atMeter: 260, label: 'Brake!' },
  { id: 2, atMeter: 540, label: 'Breaker!' },
  { id: 3, atMeter: 810, label: 'Signal!' },
];

export function isBreakerZone(progress: number): SpeedBreaker | null {
  return TRACK_BREAKERS.find((b) => progress >= b.atMeter - 22 && progress <= b.atMeter + 18) || null;
}

export function stepCarPhysics(input: {
  progress: number;
  speed: number;
  accelerating: boolean;
  braking: boolean;
  dtSeconds: number;
  inBreaker: boolean;
}): { progress: number; speed: number; hitBreaker: boolean } {
  const dt = Math.max(0, Math.min(0.05, input.dtSeconds));
  let speed = Math.max(0, input.speed);
  let hitBreaker = false;

  if (input.braking) {
    speed = Math.max(0, speed - BRAKE_RATE * dt);
  } else if (input.accelerating) {
    speed = Math.min(MAX_SPEED, speed + ACCEL_RATE * dt);
  } else {
    speed = Math.max(0, speed - COAST_DRAG * dt);
  }

  // If crossing a speed breaker too fast without braking, car bumps and loses speed!
  if (input.inBreaker && speed > 58 && !input.braking) {
    speed = Math.max(22, speed * 0.42);
    hitBreaker = true;
  }

  const nextProgress = Math.min(TRACK_LENGTH_METERS, input.progress + speed * dt);
  return { progress: nextProgress, speed, hitBreaker };
}

export function countRoomPlayers(room: RaceRoom): number {
  return Object.keys(room.players || {}).length;
}

export function isRoomReadyToStart(room: RaceRoom): boolean {
  return room.status === 'waiting' && countRoomPlayers(room) >= ROOM_CAPACITY;
}

export function getRoomPlayersSorted(room: RaceRoom): RacePlayer[] {
  const list: RacePlayer[] = Object.entries(room.players || {}).map(([id, p]) => ({
    id,
    ...p,
  }));
  return list.sort((a, b) => {
    if (a.finishedAt && b.finishedAt) return a.finishedAt - b.finishedAt;
    if (a.finishedAt) return -1;
    if (b.finishedAt) return 1;
    if (b.progress !== a.progress) return b.progress - a.progress;
    return a.lane - b.lane;
  });
}

export function findNextOpenLane(room: RaceRoom): number {
  const used = new Set(Object.values(room.players || {}).map((p) => p.lane));
  for (let lane = 0; lane < ROOM_CAPACITY; lane++) {
    if (!used.has(lane)) return lane;
  }
  return 0;
}

export function calculateWinnerReward(rank: number, isPractice: boolean): number {
  if (isPractice) return 0;
  return rank === 1 ? RACE_WIN_REWARD_POINTS : 0;
}
