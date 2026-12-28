export type MenuCategory = 'Kababs' | 'Buns & Pao' | 'Sides' | 'Drinks';

export interface MenuItem {
  id: string;
  name: string;
  shortDesc: string;
  description: string;
  price: number;
  category: MenuCategory;
  image: string;
  available: boolean;
  spiceLevel?: 'Mild' | 'Medium' | 'Spicy';
  servingNote?: string;
  sortOrder?: number;
}

export interface Offer {
  id: string;
  title: string;
  description: string;
  price: number;
  oldPrice?: number;
  discountLabel?: string;
  image: string;
  active: boolean;
  createdAt?: number;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
}

export type OrderStatus = 'pending' | 'preparing' | 'ready' | 'served';

export interface Order {
  id: string;
  customerId: string;
  customerName: string;
  tableName: string;
  items: OrderItem[];
  customNote: string;
  totalAmount: number;
  status: OrderStatus;
  createdAt: number;
  updatedAt: number;
  source: 'menu' | 'custom' | 'mixed';
  billRequested?: boolean;
}

export type BillStatus = 'requested' | 'sent' | 'paid';

export interface BillRequest {
  id: string;
  customerId: string;
  customerName: string;
  tableName: string;
  orderIds: string[];
  itemsSummary: OrderItem[];
  customNotes: string[];
  totalAmount: number;
  status: BillStatus;
  adminMessage?: string;
  requestedAt: number;
  updatedAt: number;
}

export interface CustomerProfile {
  id: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  preferredTable?: string;
  points: number;
  totalOrders: number;
  totalSpent: number;
  registeredAt: number;
}

export interface RewardVoucher {
  id: string;
  title: string;
  description: string;
  pointsCost: number;
  discountLabel: string;
  image: string;
}

export interface Redemption {
  id: string;
  customerId: string;
  customerName: string;
  voucherId: string;
  voucherTitle: string;
  pointsCost: number;
  couponCode: string;
  status: 'active' | 'used';
  createdAt: number;
}

export type SyncState = 'connecting' | 'live' | 'local-fallback';

// ============ 8 BALL POOL TYPES ============

export type PoolMode = '1v1' | '2v2' | '4p';
export type PoolBallGroup = 'solids' | 'stripes' | 'any';
export type PoolTeamId = 'gold' | 'mint';
export type PoolRoomStatus = 'waiting' | 'playing' | 'finished';

export interface PoolBall {
  id: number; // 0 = cue ball, 1..7 = solids, 8 = eight ball, 9..15 = stripes
  x: number;
  y: number;
  vx: number;
  vy: number;
  potted: boolean;
  pocketIndex?: number;
  spinZ?: number; // slight visual roll rotation accumulator
}

export interface PoolStats {
  force: number; // 1..10
  aim: number;   // 1..10
  spin: number;  // 1..10
  time: number;  // 1..10
}

export interface PoolCueDef {
  id: string;
  name: string;
  description: string;
  price: number;
  minLevel: number;
  shaftColor: string;
  buttColor: string;
  accentColor: string;
  tipColor: string;
  ringColor: string;
  stats: PoolStats;
  tier: 'Starter' | 'Pro' | 'Epic' | 'Legend';
}

export interface PoolTableDef {
  id: string;
  name: string;
  description: string;
  price: number;
  minLevel: number;
  feltCenter: string;
  feltEdge: string;
  cushionColor: string;
  railOuter: string;
  railInner: string;
  trimGold: string;
  pocketRim: string;
  diamondColor: string;
  tier: 'Classic' | 'Club' | 'VIP' | 'Legend';
}

export interface PoolChalkDef {
  id: string;
  name: string;
  description: string;
  price: number;
  minLevel: number;
  color: string;
  glowColor: string;
  bonusSpin: number;
  bonusAim: number;
  bonusForce: number;
  tier: 'Basic' | 'Pro' | 'Master' | 'Legend';
}

export interface PoolProfile {
  playerId: string;
  coins: number;
  xp: number;
  level: number;
  wins: number;
  losses: number;
  matchesPlayed: number;
  ballsPotted: number;
  winStreak: number;
  bestStreak: number;
  ownedCues: string[];
  ownedTables: string[];
  ownedChalks: string[];
  equippedCueId: string;
  equippedTableId: string;
  equippedChalkId: string;
  dailyClaimedDate?: string;
}

export interface PoolPlayer {
  id: string;
  name: string;
  tableName: string;
  seat: number; // 0..3
  team?: PoolTeamId; // for 2v2: 0,2 = gold; 1,3 = mint
  group: PoolBallGroup; // for 1v1 & 2v2
  score: number; // for 4p FFA or potted count
  accent: string;
  level: number;
  cueId: string;
  isBot?: boolean;
  joinedAt: number;
}

export interface PoolShotRecord {
  seq: number;
  shooterId: string;
  angle: number;
  power: number; // 0..1
  spinX: number; // -1..1
  spinY: number; // -1..1
  cueX: number;
  cueY: number;
  ts: number;
}

export interface PoolRoom {
  id: string;
  name: string;
  mode: PoolMode;
  tableThemeId: string;
  entryCoins: number;
  potCoins: number;
  status: PoolRoomStatus;
  createdAt: number;
  createdBy: string;
  hostId: string;
  turnSeat: number;
  turnStartedAt: number;
  turnDurationSec: number;
  ballInHand: boolean;
  shotSeq: number;
  balls: PoolBall[];
  lastShot?: PoolShotRecord;
  lastMessage?: string;
  winnerId?: string;
  winnerName?: string;
  winnerTeam?: PoolTeamId;
  rewardAwarded?: boolean;
  players: Record<string, Omit<PoolPlayer, 'id'>>;
}

