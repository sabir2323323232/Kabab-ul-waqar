import { PoolChalkDef, PoolCueDef, PoolMode, PoolProfile, PoolStats, PoolTableDef } from '../types/models';

export const POOL_STARTING_COINS = 1500;
export const POOL_WIN_LOYALTY_POINTS = 2;

export const POOL_SEAT_ACCENTS = ['#F59E0B', '#10B981', '#38BDF8', '#F472B6'];

export const POOL_BOT_NAMES = [
  'Ustad Tariq',
  'Chacha Rack',
  'Ali Breaker',
  'Sana Cue',
  'Bilal Shot',
  'Zain Spin',
];

export const POOL_CUES: PoolCueDef[] = [
  {
    id: 'cue_classic',
    name: 'Classic Maple',
    description: 'Smooth starter cue — balanced feel for learning clean bank shots.',
    price: 0,
    minLevel: 1,
    shaftColor: '#F3DFBA',
    buttColor: '#5B341D',
    accentColor: '#C89246',
    tipColor: '#2563EB',
    ringColor: '#E5E7EB',
    stats: { force: 4, aim: 4, spin: 3, time: 4 },
    tier: 'Starter',
  },
  {
    id: 'cue_amber',
    name: 'Amber Striker',
    description: 'Warm inlaid walnut cue with extended guide line and extra punch.',
    price: 450,
    minLevel: 1,
    shaftColor: '#F7E7C8',
    buttColor: '#7C2D12',
    accentColor: '#F59E0B',
    tipColor: '#1D4ED8',
    ringColor: '#FDE68A',
    stats: { force: 6, aim: 6, spin: 5, time: 5 },
    tier: 'Pro',
  },
  {
    id: 'cue_emerald',
    name: 'Emerald Viper',
    description: 'Tournament carbon shaft with tight spin grip and sharp aim assist.',
    price: 1100,
    minLevel: 2,
    shaftColor: '#E5F7EE',
    buttColor: '#064E3B',
    accentColor: '#34D399',
    tipColor: '#059669',
    ringColor: '#A7F3D0',
    stats: { force: 7, aim: 8, spin: 7, time: 6 },
    tier: 'Pro',
  },
  {
    id: 'cue_sapphire',
    name: 'Sapphire Wave',
    description: 'Precision navy cue crafted for high-accuracy long rail shots.',
    price: 2200,
    minLevel: 3,
    shaftColor: '#E0F2FE',
    buttColor: '#1E3A8A',
    accentColor: '#38BDF8',
    tipColor: '#0284C7',
    ringColor: '#BAE6FD',
    stats: { force: 8, aim: 9, spin: 8, time: 8 },
    tier: 'Epic',
  },
  {
    id: 'cue_crimson',
    name: 'Crimson King',
    description: 'Heavy-hitting pro cue with fierce break power and buttery follow-through.',
    price: 3800,
    minLevel: 4,
    shaftColor: '#FFF1E6',
    buttColor: '#7F1D1D',
    accentColor: '#FB7185',
    tipColor: '#B91C1C',
    ringColor: '#FCD34D',
    stats: { force: 9, aim: 9, spin: 9, time: 8 },
    tier: 'Epic',
  },
  {
    id: 'cue_gold',
    name: 'Golden Sovereign',
    description: 'Full-max legendary cue with longest aim line, top spin, and timer.',
    price: 6000,
    minLevel: 5,
    shaftColor: '#FFFBEB',
    buttColor: '#1C1917',
    accentColor: '#FBBF24',
    tipColor: '#D97706',
    ringColor: '#FEF08A',
    stats: { force: 10, aim: 10, spin: 10, time: 10 },
    tier: 'Legend',
  },
];

export const POOL_TABLES: PoolTableDef[] = [
  {
    id: 'table_green',
    name: 'Tournament Green',
    description: 'Iconic championship baize with warm mahogany rails and brass pockets.',
    price: 0,
    minLevel: 1,
    feltCenter: '#137A4B',
    feltEdge: '#0B4E30',
    cushionColor: '#0D5E3A',
    railOuter: '#3F2314',
    railInner: '#6D3D23',
    trimGold: '#D4A545',
    pocketRim: '#B98A32',
    diamondColor: '#F5E6C8',
    tier: 'Classic',
  },
  {
    id: 'table_blue',
    name: 'Pro Arena Blue',
    description: 'Fast tournament electric-blue cloth with dark walnut rails.',
    price: 600,
    minLevel: 1,
    feltCenter: '#1D6FA5',
    feltEdge: '#10446B',
    cushionColor: '#165A87',
    railOuter: '#1E242D',
    railInner: '#364152',
    trimGold: '#CBD5E1',
    pocketRim: '#94A3B8',
    diamondColor: '#F1F5F9',
    tier: 'Club',
  },
  {
    id: 'table_crimson',
    name: 'Velvet Crimson',
    description: 'Deep ruby lounge felt framed by espresso hardwood and antique brass.',
    price: 1400,
    minLevel: 2,
    feltCenter: '#8E2430',
    feltEdge: '#54121B',
    cushionColor: '#6F1A24',
    railOuter: '#2A1812',
    railInner: '#4F2F23',
    trimGold: '#EAB308',
    pocketRim: '#CA8A04',
    diamondColor: '#FEF3C7',
    tier: 'Club',
  },
  {
    id: 'table_slate',
    name: 'Obsidian Night',
    description: 'Sleek charcoal tournament cloth where bright balls pop with razor contrast.',
    price: 2600,
    minLevel: 3,
    feltCenter: '#334155',
    feltEdge: '#1E293B',
    cushionColor: '#263244',
    railOuter: '#0F172A',
    railInner: '#1F2937',
    trimGold: '#38BDF8',
    pocketRim: '#0284C7',
    diamondColor: '#E0F2FE',
    tier: 'VIP',
  },
  {
    id: 'table_royal',
    name: 'Royal Club Gold',
    description: 'Deep emerald-teal VIP baize bordered with black ebony and 24k gold trim.',
    price: 4500,
    minLevel: 4,
    feltCenter: '#0F6B66',
    feltEdge: '#083F3C',
    cushionColor: '#0A5450',
    railOuter: '#181410',
    railInner: '#382B1E',
    trimGold: '#F59E0B',
    pocketRim: '#D97706',
    diamondColor: '#FDE68A',
    tier: 'Legend',
  },
];

export const POOL_CHALKS: PoolChalkDef[] = [
  {
    id: 'chalk_blue',
    name: 'Standard Blue',
    description: 'Reliable everyday club chalk for clean hits.',
    price: 0,
    minLevel: 1,
    color: '#3B82F6',
    glowColor: '#60A5FA',
    bonusSpin: 0,
    bonusAim: 0,
    bonusForce: 0,
    tier: 'Basic',
  },
  {
    id: 'chalk_mint',
    name: 'Pro Emerald',
    description: 'Extra tip grip: +1 Aim and +1 Spin boost on every cue.',
    price: 380,
    minLevel: 1,
    color: '#10B981',
    glowColor: '#34D399',
    bonusSpin: 1,
    bonusAim: 1,
    bonusForce: 0,
    tier: 'Pro',
  },
  {
    id: 'chalk_amber',
    name: 'Saffron Grip',
    description: 'Tournament paste: +1 Force, +1 Aim, and +2 Spin.',
    price: 950,
    minLevel: 2,
    color: '#F59E0B',
    glowColor: '#FBBF24',
    bonusSpin: 2,
    bonusAim: 1,
    bonusForce: 1,
    tier: 'Master',
  },
  {
    id: 'chalk_diamond',
    name: 'Diamond Master',
    description: 'Zero-miscue luxury chalk: +2 Force, +2 Aim, +2 Spin.',
    price: 2400,
    minLevel: 4,
    color: '#38BDF8',
    glowColor: '#BAE6FD',
    bonusSpin: 2,
    bonusAim: 2,
    bonusForce: 2,
    tier: 'Legend',
  },
];

export const POOL_CITIES = [
  { id: 'friendly', name: 'Friendly Table', entryCoins: 0, winBonus: 180, xpWin: 90, xpLoss: 30, desc: 'Free practice & casual matches' },
  { id: 'lahore', name: 'Lahore Lounge', entryCoins: 100, winBonus: 320, xpWin: 140, xpLoss: 45, desc: 'Double pot stakes for rising players' },
  { id: 'karachi', name: 'Karachi Club', entryCoins: 250, winBonus: 650, xpWin: 200, xpLoss: 60, desc: 'Pro hall with crisp coin rewards' },
  { id: 'champions', name: 'Champions Hall', entryCoins: 500, winBonus: 1300, xpWin: 320, xpLoss: 90, desc: 'High-stakes showdown for legends' },
];

export function getPoolCue(id?: string): PoolCueDef {
  return POOL_CUES.find((c) => c.id === id) || POOL_CUES[0];
}

export function getPoolTable(id?: string): PoolTableDef {
  return POOL_TABLES.find((t) => t.id === id) || POOL_TABLES[0];
}

export function getPoolChalk(id?: string): PoolChalkDef {
  return POOL_CHALKS.find((c) => c.id === id) || POOL_CHALKS[0];
}

export function getEffectiveCueStats(cueId?: string, chalkId?: string): PoolStats {
  const cue = getPoolCue(cueId);
  const chalk = getPoolChalk(chalkId);
  return {
    force: Math.min(10, cue.stats.force + chalk.bonusForce),
    aim: Math.min(10, cue.stats.aim + chalk.bonusAim),
    spin: Math.min(10, cue.stats.spin + chalk.bonusSpin),
    time: Math.min(10, cue.stats.time),
  };
}

export function getTurnDurationSec(stats: PoolStats): number {
  return Math.round(24 + stats.time * 2.2); // 26s..46s
}

export function getModeCapacity(mode: PoolMode): number {
  return mode === '1v1' ? 2 : 4;
}

export function getTeamForPoolSeat(seat: number): 'gold' | 'mint' {
  return seat % 2 === 0 ? 'gold' : 'mint';
}

export function findNextOpenPoolSeat(usedSeats: number[], capacity: number): number {
  const set = new Set(usedSeats);
  for (let i = 0; i < capacity; i++) {
    if (!set.has(i)) return i;
  }
  return 0;
}

// Level progression: smooth curve so users feel rewarded right away
export function getXpForNextLevel(level: number): number {
  const lv = Math.max(1, Math.floor(level));
  return 100 + (lv - 1) * 75;
}

export function computeLevelFromTotalXp(totalXp: number): {
  level: number;
  currentXp: number;
  nextLevelXp: number;
  progressPct: number;
  rankTitle: string;
} {
  let rem = Math.max(0, Math.floor(totalXp));
  let level = 1;
  while (rem >= getXpForNextLevel(level) && level < 99) {
    rem -= getXpForNextLevel(level);
    level += 1;
  }
  const nextLevelXp = getXpForNextLevel(level);
  const progressPct = Math.min(100, Math.round((rem / nextLevelXp) * 100));
  return {
    level,
    currentXp: rem,
    nextLevelXp,
    progressPct,
    rankTitle: getRankTitle(level),
  };
}

export function getRankTitle(level: number): string {
  if (level >= 15) return 'Grand Master';
  if (level >= 10) return 'Cue Legend';
  if (level >= 7) return 'Club Champion';
  if (level >= 5) return 'Pro Hustler';
  if (level >= 3) return 'Sharp Shooter';
  if (level >= 2) return 'Street Chalker';
  return 'Rookie Player';
}

export function createDefaultPoolProfile(playerId: string): PoolProfile {
  return {
    playerId,
    coins: POOL_STARTING_COINS,
    xp: 0,
    level: 1,
    wins: 0,
    losses: 0,
    matchesPlayed: 0,
    ballsPotted: 0,
    winStreak: 0,
    bestStreak: 0,
    ownedCues: ['cue_classic'],
    ownedTables: ['table_green'],
    ownedChalks: ['chalk_blue'],
    equippedCueId: 'cue_classic',
    equippedTableId: 'table_green',
    equippedChalkId: 'chalk_blue',
  };
}

export type ShopCategory = 'cues' | 'tables' | 'chalks';

export function canPurchasePoolItem(
  profile: PoolProfile,
  category: ShopCategory,
  itemId: string
): { ok: boolean; reason?: string; price?: number } {
  const item =
    category === 'cues'
      ? POOL_CUES.find((c) => c.id === itemId)
      : category === 'tables'
      ? POOL_TABLES.find((t) => t.id === itemId)
      : POOL_CHALKS.find((c) => c.id === itemId);

  if (!item) return { ok: false, reason: 'Item nahi mila.' };

  const owned =
    category === 'cues'
      ? profile.ownedCues
      : category === 'tables'
      ? profile.ownedTables
      : profile.ownedChalks;

  if (owned.includes(itemId)) {
    return { ok: false, reason: 'Ye pehle se aapke paas hai!' };
  }
  const lvInfo = computeLevelFromTotalXp(profile.xp);
  if (lvInfo.level < item.minLevel) {
    return { ok: false, reason: `Level ${item.minLevel} chahiye (abhi Level ${lvInfo.level} hai).` };
  }
  if (profile.coins < item.price) {
    return { ok: false, reason: `${item.price - profile.coins} aur coins chahiye!` };
  }
  return { ok: true, price: item.price };
}

export function applyPoolPurchase(
  profile: PoolProfile,
  category: ShopCategory,
  itemId: string
): { ok: boolean; profile: PoolProfile; error?: string } {
  const check = canPurchasePoolItem(profile, category, itemId);
  if (!check.ok || check.price === undefined) {
    return { ok: false, profile, error: check.reason };
  }

  const next: PoolProfile = {
    ...profile,
    coins: profile.coins - check.price,
    ownedCues: [...profile.ownedCues],
    ownedTables: [...profile.ownedTables],
    ownedChalks: [...profile.ownedChalks],
  };

  if (category === 'cues') {
    next.ownedCues.push(itemId);
    next.equippedCueId = itemId;
  } else if (category === 'tables') {
    next.ownedTables.push(itemId);
    next.equippedTableId = itemId;
  } else {
    next.ownedChalks.push(itemId);
    next.equippedChalkId = itemId;
  }
  return { ok: true, profile: next };
}

export function applyMatchOutcome(
  profile: PoolProfile,
  outcome: {
    won: boolean;
    ballsPotted: number;
    coinsDelta: number;
    xpGained: number;
  }
): {
  profile: PoolProfile;
  leveledUp: boolean;
  newLevel: number;
  levelUpBonusCoins: number;
} {
  const prevLv = computeLevelFromTotalXp(profile.xp).level;
  const nextXp = Math.max(0, profile.xp + Math.max(0, Math.round(outcome.xpGained)));
  const nextLv = computeLevelFromTotalXp(nextXp).level;
  const leveledUp = nextLv > prevLv;
  const levelUpBonusCoins = leveledUp ? (nextLv - prevLv) * 250 : 0;
  const nextStreak = outcome.won ? profile.winStreak + 1 : 0;

  return {
    leveledUp,
    newLevel: nextLv,
    levelUpBonusCoins,
    profile: {
      ...profile,
      xp: nextXp,
      level: nextLv,
      coins: Math.max(0, Math.round(profile.coins + outcome.coinsDelta + levelUpBonusCoins)),
      wins: profile.wins + (outcome.won ? 1 : 0),
      losses: profile.losses + (outcome.won ? 0 : 1),
      matchesPlayed: profile.matchesPlayed + 1,
      ballsPotted: profile.ballsPotted + Math.max(0, Math.round(outcome.ballsPotted)),
      winStreak: nextStreak,
      bestStreak: Math.max(profile.bestStreak, nextStreak),
    },
  };
}
