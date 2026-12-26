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

export type RaceRoomStatus = 'waiting' | 'countdown' | 'racing' | 'finished';

export interface RacePlayer {
  id: string;
  name: string;
  tableName: string;
  lane: number; // 0..3
  color: string;
  progress: number; // 0..1000 meters
  speed: number;
  joinedAt: number;
  finishedAt?: number;
  rank?: number;
}

export interface RaceRoom {
  id: string;
  name: string;
  status: RaceRoomStatus;
  createdAt: number;
  createdBy: string;
  countdownEndsAt?: number;
  startedAt?: number;
  winnerId?: string;
  winnerName?: string;
  rewardClaimed?: boolean;
  players: Record<string, Omit<RacePlayer, 'id'>>;
}

export type SyncState = 'connecting' | 'live' | 'local-fallback';

export type ArcadeGameId = 'bumper' | 'carrom' | 'race';

export type BumperPowerType = 'shield' | 'turbo' | 'magnet';

export interface BumperPowerUp {
  id: string;
  type: BumperPowerType;
  x: number;
  y: number;
  spawnedAt: number;
}

export interface BumperPlayer {
  id: string;
  name: string;
  tableName: string;
  slot: number; // 0..3
  color: string;
  accent: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  alive: boolean;
  eliminatedAt?: number;
  kos: number;
  shieldUntil?: number;
  turboUntil?: number;
  magnetUntil?: number;
  dashReadyAt?: number;
  joinedAt: number;
  isBot?: boolean;
}

export type BumperRoomStatus = 'waiting' | 'countdown' | 'playing' | 'finished';

export interface BumperRoom {
  id: string;
  name: string;
  status: BumperRoomStatus;
  createdAt: number;
  createdBy: string;
  hostId: string;
  countdownEndsAt?: number;
  startedAt?: number;
  arenaRadius: number;
  winnerId?: string;
  winnerName?: string;
  powerUps?: Record<string, BumperPowerUp>;
  players: Record<string, Omit<BumperPlayer, 'id'>>;
}

export type CarromCoinColor = 'white' | 'black' | 'red';

export interface CarromCoin {
  id: string;
  color: CarromCoinColor;
  x: number;
  y: number;
  vx: number;
  vy: number;
  pocketed: boolean;
}

export interface CarromPlayer {
  id: string;
  name: string;
  tableName: string;
  seat: number; // 0 (bottom), 1 (top), 2 (left), 3 (right)
  team: 'white' | 'black';
  score: number;
  joinedAt: number;
  isBot?: boolean;
}

export interface CarromShotPayload {
  shotSeq: number;
  byPlayerId: string;
  strikerX: number;
  strikerY: number;
  vx: number;
  vy: number;
  firedAt: number;
}

export type CarromRoomStatus = 'waiting' | 'playing' | 'finished';

export interface CarromRoom {
  id: string;
  name: string;
  status: CarromRoomStatus;
  capacity: 2 | 4;
  createdAt: number;
  createdBy: string;
  hostId: string;
  turnSeat: number;
  queenPendingTeam?: 'white' | 'black' | null;
  queenOwnerTeam?: 'white' | 'black' | null;
  coins: CarromCoin[];
  lastShot?: CarromShotPayload | null;
  shotSeq: number;
  winnerTeam?: 'white' | 'black';
  winnerName?: string;
  players: Record<string, Omit<CarromPlayer, 'id'>>;
}

