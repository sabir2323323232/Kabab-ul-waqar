import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CARROM_CENTER,
  CARROM_COIN_RADIUS,
  CARROM_POCKETS,
  CARROM_STRIKER_RADIUS,
  createInitialCarromCoins,
  getCarromScores,
  resolveCarromTurn,
  stepCarromPhysics,
  CarromBody,
} from './carromRules.ts';
import { CarromCoin } from '../types/models.ts';

test('createInitialCarromCoins sets up 9 white, 9 black, and 1 red queen', () => {
  const coins = createInitialCarromCoins();
  assert.equal(coins.length, 19);
  assert.equal(coins.filter((c) => c.color === 'white').length, 9);
  assert.equal(coins.filter((c) => c.color === 'black').length, 9);
  assert.equal(coins.filter((c) => c.color === 'red').length, 1);
});

test('stepCarromPhysics transfers momentum from striker to coin and pockets coin', () => {
  const target = {
    id: 'w1',
    color: 'white' as const,
    x: CARROM_POCKETS[0].x + 28,
    y: CARROM_POCKETS[0].y + 28,
    vx: 0,
    vy: 0,
    pocketed: false,
  };
  const striker = {
    id: 'striker',
    x: target.x + CARROM_COIN_RADIUS + CARROM_STRIKER_RADIUS - 2,
    y: target.y + CARROM_COIN_RADIUS + CARROM_STRIKER_RADIUS - 2,
    vx: -500,
    vy: -500,
    radius: CARROM_STRIKER_RADIUS,
    mass: 1.5,
    isStriker: true,
    pocketed: false,
  };

  let coins: CarromCoin[] = [target];
  let curStriker: CarromBody = striker;
  let pocketed = false;
  for (let i = 0; i < 30; i++) {
    const res = stepCarromPhysics(coins, curStriker, 0.016);
    coins = res.coins;
    curStriker = res.striker;
    if (res.pocketedThisStep.includes('w1')) {
      pocketed = true;
      break;
    }
  }
  assert.equal(pocketed, true);
});

test('resolveCarromTurn enforces queen cover and foul penalty', () => {
  const coins = createInitialCarromCoins();
  // Pocket red queen only -> pending cover, keep turn
  const redOnly = coins.map((c) => (c.id === 'queen' ? { ...c, pocketed: true } : c));
  const r1 = resolveCarromTurn({
    coins: redOnly,
    pocketedIds: ['queen'],
    shooterTeam: 'white',
    queenPendingTeam: null,
    queenOwnerTeam: null,
  });
  assert.equal(r1.queenPendingTeam, 'white');
  assert.equal(r1.keepTurn, true);

  // Fail to cover next shot -> queen returns to center
  const r2 = resolveCarromTurn({
    coins: r1.coins,
    pocketedIds: [],
    shooterTeam: 'white',
    queenPendingTeam: 'white',
    queenOwnerTeam: null,
  });
  assert.equal(r2.queenPendingTeam, null);
  assert.equal(r2.coins.find((c) => c.id === 'queen')?.pocketed, false);

  // Cover with white coin -> +3 bonus score
  const both = coins.map((c) => (c.id === 'queen' || c.id === 'inner_0' ? { ...c, pocketed: true } : c));
  const r3 = resolveCarromTurn({
    coins: both,
    pocketedIds: ['queen', 'inner_0'],
    shooterTeam: 'white',
    queenPendingTeam: null,
    queenOwnerTeam: null,
  });
  assert.equal(r3.queenOwnerTeam, 'white');
  const score = getCarromScores(r3.coins, r3.queenOwnerTeam);
  assert.equal(score.white, 4); // 1 coin + 3 queen

  // Foul returns pocketed coin near center
  const r4 = resolveCarromTurn({
    coins: r3.coins,
    pocketedIds: ['striker'],
    shooterTeam: 'white',
    queenPendingTeam: null,
    queenOwnerTeam: 'white',
  });
  assert.equal(r4.foul, true);
  assert.equal(r4.keepTurn, false);
  const returnedCoin = r4.coins.find((c) => c.id === 'inner_0');
  assert.equal(returnedCoin?.pocketed, false);
  assert.ok(Math.hypot((returnedCoin?.x ?? 0) - CARROM_CENTER, (returnedCoin?.y ?? 0) - CARROM_CENTER) < 120);
});
