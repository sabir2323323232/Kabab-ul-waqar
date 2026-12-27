import { Order, OrderItem } from '../types/models';

export const REGISTER_BONUS_POINTS = 5;

export function calculateItemsTotal(items: OrderItem[]): number {
  return items.reduce((sum, item) => {
    const price = Number.isFinite(item.price) && item.price > 0 ? item.price : 0;
    const qty = Number.isFinite(item.quantity) && item.quantity > 0 ? Math.floor(item.quantity) : 0;
    return sum + price * qty;
  }, 0);
}

export function mergeOrderItems(orders: Order[]): OrderItem[] {
  const map = new Map<string, OrderItem>();
  for (const order of orders) {
    for (const item of order.items || []) {
      const key = `${item.menuItemId || item.name}-${item.price}`;
      const existing = map.get(key);
      if (existing) {
        existing.quantity += item.quantity;
      } else {
        map.set(key, { ...item });
      }
    }
  }
  return Array.from(map.values());
}

export function calculateOrdersTotal(orders: Order[]): number {
  return orders.reduce((sum, o) => sum + (Number.isFinite(o.totalAmount) ? o.totalAmount : 0), 0);
}

export function calculateOrderRewardPoints(totalAmount: number): number {
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) return 0;
  // Har Rs. 10 ke order par 1 point, minimum 5 points
  return Math.max(5, Math.floor(totalAmount / 10));
}

export function validateOrderIdentity(customerName: string, tableName: string): string | null {
  const cleanName = customerName.trim();
  const cleanTable = tableName.trim();
  if (cleanName.length < 2) {
    return 'Meherbani kar ke apna name lazmi likhein.';
  }
  if (cleanTable.length < 1) {
    return 'Apni table ka name lazmi likhein (jaise Table 4).';
  }
  return null;
}

export function validateRegistration(input: {
  name: string;
  phone: string;
  email: string;
  city: string;
  password?: string;
  requirePassword?: boolean;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (input.name.trim().length < 2) {
    errors.name = 'Apna poora name likhein.';
  }
  const digits = input.phone.replace(/\D/g, '');
  if (digits.length < 10) {
    errors.phone = 'Sahi mobile number likhein (kam az kam 10 digits).';
  }
  const emailTrim = input.email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
    errors.email = 'Sahi email address likhein.';
  }
  if (input.city.trim().length < 2) {
    errors.city = 'Apne sheher ka name likhein.';
  }
  if (input.requirePassword) {
    const pass = (input.password || '').trim();
    if (pass.length < 6) {
      errors.password = 'Password kam az kam 6 characters ka hona chahiye.';
    }
  }
  return errors;
}

export function validateLogin(email: string, password: string): string | null {
  const emailTrim = email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
    return 'Sahi email address likhein.';
  }
  if (!password || password.length < 6) {
    return 'Apna password likhein (kam az kam 6 characters).';
  }
  return null;
}

export function canRedeemVoucher(points: number, cost: number): boolean {
  return Number.isFinite(points) && Number.isFinite(cost) && cost > 0 && points >= cost;
}

export function formatCouponCode(voucherId: string, seed: number): string {
  const prefix = voucherId
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4)
    .padEnd(4, 'K');
  const num = (Math.abs(Math.floor(seed)) % 9000) + 1000;
  return `KWQ-${prefix}-${num}`;
}

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rs. ${safe.toLocaleString('en-PK')}`;
}

export function formatOrderTime(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function normalizePhoneKey(phone: string): string {
  return phone.replace(/\D/g, '').slice(-10);
}

export function getStatusLabel(status: Order['status']): string {
  switch (status) {
    case 'pending':
      return 'Order Mil Gaya';
    case 'preparing':
      return 'Grill Pe Tayar Ho Raha';
    case 'ready':
      return 'Tayyar Hai';
    case 'served':
      return 'Table Pe Pohuch Gaya';
    default:
      return 'Order Mil Gaya';
  }
}
