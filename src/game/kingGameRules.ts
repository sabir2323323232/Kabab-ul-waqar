export type KingCardRole = 'king' | 'police' | 'chor' | 'gal';

export interface KingCard {
  id: string;
  role: KingCardRole;
}

export type KingBotStyle = 'strategist' | 'rusher' | 'tracker';

export interface KingPassTrace {
  fromSeat: number;
  toSeat: number;
  card: KingCard;
}

export interface KingBotMemory {
  lastPassedRole?: KingCardRole;
  repeatPassCount?: number;
  receivedCounts?: Partial<Record<KingCardRole, number>>;
  preferredRole?: KingCardRole;
}

export const KING_ROLES: KingCardRole[] = ['king', 'police', 'chor', 'gal'];
export const KING_ROOM_CAPACITY = 4;
export const KING_HAND_SIZE = 4;
export const KING_WIN_REWARD_POINTS = 1;

export interface KingRoleMeta {
  role: KingCardRole;
  label: string;
  shortLabel: string;
  subLabel: string;
  badgeText: string;
  accentHex: string;
  bgClass: string;
  borderClass: string;
  ringClass: string;
  textClass: string;
}

export const KING_ROLE_META: Record<KingCardRole, KingRoleMeta> = {
  king: {
    role: 'king',
    label: 'King',
    shortLabel: 'K',
    subLabel: 'Badshah',
    badgeText: 'Royal Crown',
    accentHex: '#DC2626',
    bgClass: 'bg-[#5A141E]',
    borderClass: 'border-[#F59E0B]',
    ringClass: 'ring-[#FCD34D]',
    textClass: 'text-[#FEE2E2]',
  },
  police: {
    role: 'police',
    label: 'Police',
    shortLabel: 'P',
    subLabel: 'Inspector',
    badgeText: 'Shield',
    accentHex: '#2563EB',
    bgClass: 'bg-[#12264D]',
    borderClass: 'border-[#93C5FD]',
    ringClass: 'ring-[#60A5FA]',
    textClass: 'text-[#DBEAFE]',
  },
  chor: {
    role: 'chor',
    label: 'Chor',
    shortLabel: 'C',
    subLabel: 'Bandit',
    badgeText: 'Lantern',
    accentHex: '#7C3AED',
    bgClass: 'bg-[#261A38]',
    borderClass: 'border-[#C4B5FD]',
    ringClass: 'ring-[#A78BFA]',
    textClass: 'text-[#EDE9FE]',
  },
  gal: {
    role: 'gal',
    label: 'Gal',
    shortLabel: 'G',
    subLabel: 'Lotus',
    badgeText: 'Flower',
    accentHex: '#0D9488',
    bgClass: 'bg-[#0C3B38]',
    borderClass: 'border-[#5EEAD4]',
    ringClass: 'ring-[#2DD4BF]',
    textClass: 'text-[#CCFBF1]',
  },
};

export interface KingBotProfile {
  seat: number;
  id: string;
  name: string;
  style: KingBotStyle;
  accent: string;
  tagline: string;
}

export const KING_BOT_PROFILES: KingBotProfile[] = [
  {
    seat: 1,
    id: 'bot_1',
    name: 'Ustad Bot',
    style: 'strategist',
    accent: '#F59E0B',
    tagline: 'Set Tracker',
  },
  {
    seat: 2,
    id: 'bot_2',
    name: 'Chacha Shaatir',
    style: 'rusher',
    accent: '#38BDF8',
    tagline: 'Tez Chaalein',
  },
  {
    seat: 3,
    id: 'bot_3',
    name: 'Khan Sahab',
    style: 'tracker',
    accent: '#A78BFA',
    tagline: 'Dimaag Se',
  },
];

/**
 * Generates the exact 16-card deck: 4 King, 4 Police, 4 Chor, 4 Gal.
 */
export function createDeck16(): KingCard[] {
  const deck: KingCard[] = [];
  for (const role of KING_ROLES) {
    for (let i = 0; i < KING_HAND_SIZE; i++) {
      deck.push({ id: `${role}_${i}`, role });
    }
  }
  return deck;
}

/**
 * Fisher-Yates shuffle returning a new array.
 */
export function shuffleCards<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/**
 * Counts how many cards of each role exist in a hand.
 */
export function getRoleCounts(hand: KingCard[]): Record<KingCardRole, number> {
  const counts: Record<KingCardRole, number> = {
    king: 0,
    police: 0,
    chor: 0,
    gal: 0,
  };
  for (const card of hand) {
    counts[card.role] += 1;
  }
  return counts;
}

/**
 * Returns the winning role if the hand contains all 4 identical cards; otherwise null.
 */
export function getWinningRole(hand: KingCard[]): KingCardRole | null {
  if (!hand || hand.length !== KING_HAND_SIZE) return null;
  const first = hand[0].role;
  for (let i = 1; i < hand.length; i++) {
    if (hand[i].role !== first) return null;
  }
  return first;
}

/**
 * Returns highest duplicate count in a hand (1..4) and the dominant role(s).
 */
export function getHandBestSet(hand: KingCard[]): { role: KingCardRole; count: number } {
  const counts = getRoleCounts(hand);
  let bestRole: KingCardRole = hand[0]?.role ?? 'king';
  let bestCount = -1;
  for (const role of KING_ROLES) {
    if (counts[role] > bestCount) {
      bestCount = counts[role];
      bestRole = role;
    }
  }
  return { role: bestRole, count: bestCount };
}

/**
 * Deals 4 mixed cards to each of 4 seats (0..3).
 * Guarantees NO player begins the game with an instant 4-of-a-kind win.
 */
export function dealBalancedHands(rng: () => number = Math.random): KingCard[][] {
  for (let attempt = 0; attempt < 25; attempt++) {
    const deck = shuffleCards(createDeck16(), rng);
    const hands: KingCard[][] = [
      deck.slice(0, 4),
      deck.slice(4, 8),
      deck.slice(8, 12),
      deck.slice(12, 16),
    ];
    const hasInstantWinner = hands.some((h) => getWinningRole(h) !== null);
    if (!hasInstantWinner) {
      return hands;
    }
  }

  // Deterministic safe fallback (guaranteed 1 of each role per seat, then swapped once)
  const safe: KingCard[][] = [[], [], [], []];
  for (let r = 0; r < KING_ROLES.length; r++) {
    const role = KING_ROLES[r];
    for (let s = 0; s < KING_ROOM_CAPACITY; s++) {
      safe[(s + r) % KING_ROOM_CAPACITY].push({ id: `${role}_${s}`, role });
    }
  }
  return safe;
}

/**
 * Sort a player's hand so identical roles sit nicely next to each other.
 */
export function sortHandByRole(hand: KingCard[]): KingCard[] {
  const order: Record<KingCardRole, number> = {
    king: 0,
    police: 1,
    chor: 2,
    gal: 3,
  };
  return [...hand].sort((a, b) => {
    const diff = order[a.role] - order[b.role];
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });
}

/**
 * Validates that every seat selected a card actually present in its own hand,
 * and moves each selected card CLOCKWISE: seat 0 -> 1 -> 2 -> 3 -> 0.
 * Returns the updated 4 hands plus trace records for flying-card animations.
 */
export function applyClockwisePass(
  hands: KingCard[][],
  selectedCardIds: string[]
): { nextHands: KingCard[][]; trace: KingPassTrace[] } {
  if (hands.length !== KING_ROOM_CAPACITY || selectedCardIds.length !== KING_ROOM_CAPACITY) {
    throw new Error('Exactly 4 hands and 4 selected card IDs are required.');
  }

  const remaining: KingCard[][] = [];
  const outgoing: KingCard[] = [];

  for (let seat = 0; seat < KING_ROOM_CAPACITY; seat++) {
    const hand = hands[seat];
    const targetId = selectedCardIds[seat];
    const idx = hand.findIndex((c) => c.id === targetId);
    if (idx === -1) {
      throw new Error(`Seat ${seat} selected card "${targetId}" which is not in hand.`);
    }
    const chosen = hand[idx];
    outgoing.push(chosen);
    remaining.push(hand.filter((_, i) => i !== idx));
  }

  const trace: KingPassTrace[] = [];
  const nextHands: KingCard[][] = remaining.map((r) => [...r]);

  for (let fromSeat = 0; fromSeat < KING_ROOM_CAPACITY; fromSeat++) {
    const toSeat = (fromSeat + 1) % KING_ROOM_CAPACITY;
    const card = outgoing[fromSeat];
    nextHands[toSeat].push(card);
    trace.push({ fromSeat, toSeat, card });
  }

  return { nextHands, trace };
}

/**
 * Smart bot AI decision engine.
 * - Never breaks a 4-of-a-kind if already complete (fallback passes index 0 only if forced).
 * - Always protects a 3-of-a-kind and passes the odd card immediately!
 * - Protects its strongest pair, tie-breaking by bot personality & incoming card memory.
 * - Avoids getting stuck passing the exact same unwanted role twice if alternatives exist.
 */
export function chooseSmartBotPass(
  hand: KingCard[],
  style: KingBotStyle = 'strategist',
  memory: KingBotMemory = {},
  rng: () => number = Math.random
): KingCard {
  if (hand.length === 0) {
    throw new Error('Bot cannot pick from an empty hand.');
  }

  const counts = getRoleCounts(hand);
  const winning = getWinningRole(hand);
  if (winning) {
    // Bot will normally claim victory immediately; fallback returns last card safely.
    return hand[0];
  }

  // If bot has 3 of a kind, ALWAYS pass the single odd card!
  const oddForTriple = hand.find((c) => counts[c.role] === 1 && Object.values(counts).includes(3));
  if (oddForTriple) {
    return oddForTriple;
  }

  // Determine the role the bot wants to collect
  const uniqueRolesInHand = KING_ROLES.filter((r) => counts[r] > 0);
  let targetRole = uniqueRolesInHand[0];
  let bestScore = -999;

  for (const role of uniqueRolesInHand) {
    let score = counts[role] * 10;

    // Memory bonus: roles received more often are likely flowing clockwise into this seat!
    const received = memory.receivedCounts?.[role] ?? 0;
    if (style === 'tracker') {
      score += received * 3.2;
    } else if (style === 'strategist') {
      score += received * 2.1;
    } else {
      score += received * 0.8;
    }

    // Commitment bonus to previously locked target role
    if (memory.preferredRole === role) {
      score += style === 'rusher' ? 3.5 : 2.2;
    }

    // Tiny deterministic variety for tie breaking
    score += rng() * 0.4;

    if (score > bestScore) {
      bestScore = score;
      targetRole = role;
    }
  }

  // Candidate unwanted cards (anything not matching targetRole)
  const unwanted = hand.filter((c) => c.role !== targetRole);
  if (unwanted.length === 0) {
    return hand[0];
  }

  // Sort unwanted so lowest-count role goes first; break deadlocks if repeated same role 2+ times
  const ranked = [...unwanted].sort((a, b) => {
    const countDiff = counts[a.role] - counts[b.role];
    if (countDiff !== 0) return countDiff;

    const aRepeatPenalty =
      memory.lastPassedRole === a.role && (memory.repeatPassCount ?? 0) >= 2 ? 1 : 0;
    const bRepeatPenalty =
      memory.lastPassedRole === b.role && (memory.repeatPassCount ?? 0) >= 2 ? 1 : 0;
    if (aRepeatPenalty !== bRepeatPenalty) return aRepeatPenalty - bRepeatPenalty;

    const aRec = memory.receivedCounts?.[a.role] ?? 0;
    const bRec = memory.receivedCounts?.[b.role] ?? 0;
    // Prefer discarding roles we rarely receive
    return aRec - bRec;
  });

  return ranked[0];
}

/**
 * Finds the lowest available seat index (0..3) in a room player map.
 */
export function findNextOpenSeat(usedSeats: Iterable<number>): number {
  const taken = new Set(usedSeats);
  for (let s = 0; s < KING_ROOM_CAPACITY; s++) {
    if (!taken.has(s)) return s;
  }
  return 0;
}

export type KingBotDifficulty = 'normal' | 'fast' | 'pro';

export const KING_DIFFICULTY_META: Record<
  KingBotDifficulty,
  { label: string; shortDesc: string; claimScale: number; passBaseMs: number; passStepMs: number }
> = {
  normal: {
    label: 'Normal',
    shortDesc: 'Aaram Se',
    claimScale: 1.35,
    passBaseMs: 560,
    passStepMs: 220,
  },
  fast: {
    label: 'Tez',
    shortDesc: 'Smart & Fast',
    claimScale: 1.0,
    passBaseMs: 380,
    passStepMs: 160,
  },
  pro: {
    label: 'Ustad Pro',
    shortDesc: 'Full Power',
    claimScale: 0.72,
    passBaseMs: 240,
    passStepMs: 120,
  },
};

/**
 * Computes how quickly a bot locks its unwanted card based on selected difficulty.
 */
export function getBotPassDelayMs(
  seatIndexOffset: number,
  difficulty: KingBotDifficulty = 'fast'
): number {
  const cfg = KING_DIFFICULTY_META[difficulty];
  return cfg.passBaseMs + seatIndexOffset * cfg.passStepMs;
}

/**
 * Computes how long a smart bot pauses before slamming the WIN button (ms),
 * scaled by difficulty while still giving a real human player an exciting slap window!
 */
export function getBotClaimDelayMs(
  style: KingBotStyle,
  rng: () => number = Math.random,
  difficulty: KingBotDifficulty = 'fast'
): number {
  const base = style === 'rusher' ? 1150 : style === 'strategist' ? 1450 : 1650;
  const scaled = base * KING_DIFFICULTY_META[difficulty].claimScale;
  return Math.round(scaled + rng() * 280);
}

/**
 * Maps absolute seat index (0..3) into viewer-relative position:
 * 0 = bottom (You), 1 = right, 2 = top, 3 = left (clockwise order!).
 */
export function getRelativeTableSeat(
  absoluteSeat: number,
  viewerSeat: number
): 'bottom' | 'right' | 'top' | 'left' {
  const rel = ((absoluteSeat - viewerSeat) % KING_ROOM_CAPACITY + KING_ROOM_CAPACITY) % KING_ROOM_CAPACITY;
  if (rel === 0) return 'bottom';
  if (rel === 1) return 'right';
  if (rel === 2) return 'top';
  return 'left';
}
