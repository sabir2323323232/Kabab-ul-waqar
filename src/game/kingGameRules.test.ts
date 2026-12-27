import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyClockwisePass,
  chooseSmartBotPass,
  createDeck16,
  dealBalancedHands,
  findNextOpenSeat,
  getBotClaimDelayMs,
  getBotPassDelayMs,
  getRelativeTableSeat,
  getRoleCounts,
  getWinningRole,
  KING_HAND_SIZE,
  KING_ROLES,
  KING_ROOM_CAPACITY,
  KingCard,
} from './kingGameRules';

function makeSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('createDeck16 builds exact 16 cards with 4 King, 4 Police, 4 Chor, 4 Gal', () => {
  const deck = createDeck16();
  assert.equal(deck.length, 16);
  const uniqueIds = new Set(deck.map((c) => c.id));
  assert.equal(uniqueIds.size, 16);
  const counts = getRoleCounts(deck);
  for (const role of KING_ROLES) {
    assert.equal(counts[role], 4);
  }
});

test('dealBalancedHands deals 4x4 hands with no instant winner across 50 seeds', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const hands = dealBalancedHands(makeSeededRng(seed));
    assert.equal(hands.length, KING_ROOM_CAPACITY);
    const seen = new Set<string>();
    for (const hand of hands) {
      assert.equal(hand.length, KING_HAND_SIZE);
      assert.equal(getWinningRole(hand), null, `Seed ${seed} dealt an instant winner`);
      for (const card of hand) {
        assert.equal(seen.has(card.id), false);
        seen.add(card.id);
      }
    }
    assert.equal(seen.size, 16);
  }
});

test('getWinningRole detects all 4 identical cards for every role', () => {
  for (const role of KING_ROLES) {
    const winHand: KingCard[] = [0, 1, 2, 3].map((i) => ({ id: `${role}_${i}`, role }));
    assert.equal(getWinningRole(winHand), role);
  }
  const mixedHand: KingCard[] = [
    { id: 'king_0', role: 'king' },
    { id: 'king_1', role: 'king' },
    { id: 'king_2', role: 'king' },
    { id: 'chor_0', role: 'chor' },
  ];
  assert.equal(getWinningRole(mixedHand), null);
});

test('applyClockwisePass shifts cards clockwise (0->1->2->3->0) and preserves all 16 cards', () => {
  const hands = dealBalancedHands(makeSeededRng(99));
  const picks = hands.map((h) => h[0].id);
  const { nextHands, trace } = applyClockwisePass(hands, picks);

  assert.equal(trace.length, 4);
  for (let seat = 0; seat < 4; seat++) {
    const toSeat = (seat + 1) % 4;
    assert.equal(nextHands[seat].length, 4);
    assert.equal(trace[seat].fromSeat, seat);
    assert.equal(trace[seat].toSeat, toSeat);
    assert.ok(nextHands[toSeat].some((c) => c.id === picks[seat]));
  }
  const totalIds = new Set(nextHands.flat().map((c) => c.id));
  assert.equal(totalIds.size, 16);
});

test('applyClockwisePass throws if a player picks a card not in their hand', () => {
  const hands = dealBalancedHands(makeSeededRng(7));
  assert.throws(() => {
    applyClockwisePass(hands, [hands[1][0].id, hands[1][0].id, hands[2][0].id, hands[3][0].id]);
  });
});

test('chooseSmartBotPass always protects 3-of-a-kind and passes the single odd card', () => {
  const hand: KingCard[] = [
    { id: 'king_0', role: 'king' },
    { id: 'king_1', role: 'king' },
    { id: 'king_2', role: 'king' },
    { id: 'police_0', role: 'police' },
  ];
  for (const style of ['strategist', 'rusher', 'tracker'] as const) {
    const picked = chooseSmartBotPass(hand, style, {}, makeSeededRng(42));
    assert.equal(picked.id, 'police_0');
  }
});

test('chooseSmartBotPass keeps a pair over singletons', () => {
  const hand: KingCard[] = [
    { id: 'chor_0', role: 'chor' },
    { id: 'chor_1', role: 'chor' },
    { id: 'gal_0', role: 'gal' },
    { id: 'king_0', role: 'king' },
  ];
  const picked = chooseSmartBotPass(hand, 'strategist', { preferredRole: 'chor' }, makeSeededRng(12));
  assert.notEqual(picked.role, 'chor');
});

test('findNextOpenSeat and getRelativeTableSeat work accurately in clockwise order', () => {
  assert.equal(findNextOpenSeat([0, 2]), 1);
  assert.equal(findNextOpenSeat([0, 1, 2]), 3);
  assert.equal(getRelativeTableSeat(0, 0), 'bottom');
  assert.equal(getRelativeTableSeat(1, 0), 'right');
  assert.equal(getRelativeTableSeat(2, 0), 'top');
  assert.equal(getRelativeTableSeat(3, 0), 'left');
  assert.equal(getRelativeTableSeat(0, 2), 'top');
  assert.equal(getRelativeTableSeat(3, 2), 'right');
});

test('bot difficulty scales pass and claim delays cleanly (pro < fast < normal)', () => {
  const fixedRng = () => 0.5;
  assert.ok(getBotPassDelayMs(0, 'pro') < getBotPassDelayMs(0, 'fast'));
  assert.ok(getBotPassDelayMs(0, 'fast') < getBotPassDelayMs(0, 'normal'));
  assert.ok(getBotClaimDelayMs('strategist', fixedRng, 'pro') < getBotClaimDelayMs('strategist', fixedRng, 'fast'));
  assert.ok(getBotClaimDelayMs('strategist', fixedRng, 'fast') < getBotClaimDelayMs('strategist', fixedRng, 'normal'));
});
