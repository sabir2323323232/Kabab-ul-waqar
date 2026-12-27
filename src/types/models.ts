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

export type KingCardRole = 'king' | 'police' | 'chor' | 'gal';

export interface KingCard {
  id: string;
  role: KingCardRole;
}

export type KingRoomStatus = 'waiting' | 'playing' | 'finished';

export interface KingPlayer {
  id: string;
  name: string;
  tableName: string;
  seat: number; // 0..3 clockwise
  accent: string;
  wins: number;
  joinedAt: number;
  isBot?: boolean;
  botStyle?: 'strategist' | 'rusher' | 'tracker';
}

export interface KingRoom {
  id: string;
  name: string;
  status: KingRoomStatus;
  createdAt: number;
  createdBy: string;
  hostId: string;
  round: number; // 1-based pass turn within the current match
  matchNumber: number; // 1-based game number inside the room
  hands?: Record<string, KingCard[]>; // playerId -> 4 cards
  passes?: Record<string, string>; // playerId -> chosen cardId for current round
  lastTrace?: { seat: number; toSeat: number; cardId: string; role: KingCardRole }[];
  winnerId?: string;
  winnerName?: string;
  winningRole?: KingCardRole;
  rewardAwarded?: boolean;
  players: Record<string, Omit<KingPlayer, 'id'>>;
}

