import {
  ref,
  onValue,
  push,
  set,
  update,
  remove,
  get,
} from 'firebase/database';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { getFirebaseAuth, getRealtimeDb } from '../firebase/config';
import { IMAGE_ASSETS, SEED_MENU_ITEMS } from '../data/seedMenu';
import {
  BillRequest,
  CustomerProfile,
  KingCard,
  KingCardRole,
  KingPlayer,
  KingRoom,
  MenuItem,
  Offer,
  Order,
  Redemption,
  SyncState,
} from '../types/models';
import {
  calculateOrderRewardPoints,
  formatCouponCode,
  normalizePhoneKey,
  REGISTER_BONUS_POINTS,
} from '../utils/orderMath';
import {
  dealBalancedHands,
  findNextOpenSeat,
  KING_BOT_PROFILES,
  KING_ROOM_CAPACITY,
  KING_WIN_REWARD_POINTS,
} from '../game/kingGameRules';

const LS_KEYS = {
  profile: 'kwq_profile_v1',
  table: 'kwq_last_table_v1',
  menu: 'kwq_menu_cache_v1',
  orders: 'kwq_orders_cache_v1',
  bills: 'kwq_bills_cache_v1',
  redemptions: 'kwq_redemptions_cache_v1',
  deviceId: 'kwq_device_id_v1',
};

function readLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLS<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function getOrCreateCustomerId(): string {
  const existingProfile = readLS<CustomerProfile | null>(LS_KEYS.profile, null);
  if (existingProfile?.id) return existingProfile.id;

  const existingDevice = readLS<string | null>(LS_KEYS.deviceId, null);
  if (existingDevice) return existingDevice;

  const newId = `cust_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  writeLS(LS_KEYS.deviceId, newId);
  return newId;
}

export function getSavedProfile(): CustomerProfile | null {
  return readLS<CustomerProfile | null>(LS_KEYS.profile, null);
}

export function saveLocalProfile(profile: CustomerProfile): void {
  writeLS(LS_KEYS.profile, profile);
  writeLS(LS_KEYS.deviceId, profile.id);
  if (profile.preferredTable) {
    writeLS(LS_KEYS.table, profile.preferredTable);
  }
}

export function logoutLocalCustomer(): void {
  try {
    signOut(getFirebaseAuth()).catch(() => {});
    localStorage.removeItem(LS_KEYS.profile);
    const freshDevice = `cust_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    writeLS(LS_KEYS.deviceId, freshDevice);
  } catch {
    // ignore
  }
}

function mapFirebaseAuthError(err: unknown): string {
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'Ye email pehle se register hai! Upar "Login Karo" tab se Email aur Password daal kar login karein.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email ya Password ghalat hai. Dobara check karein.';
    case 'auth/weak-password':
      return 'Password kam az kam 6 characters ka rakhein.';
    case 'auth/invalid-email':
      return 'Sahi email address likhein.';
    case 'auth/too-many-requests':
      return 'Bohat zyada koshishein ho gayin. Thori dair baad try karein.';
    case 'auth/operation-not-allowed':
      return 'Firebase Email/Password Auth enable nahi hai. Firebase Console mein Authentication -> Email/Password on karein.';
    case 'auth/network-request-failed':
      return 'Internet ya Firebase se connect nahi ho saka. Net check karein.';
    default:
      return 'Kuch masla aa gaya. Dobara koshish karein.';
  }
}

export function getSavedTable(): string {
  return readLS<string>(LS_KEYS.table, '');
}

export function saveLocalTable(tableName: string): void {
  writeLS(LS_KEYS.table, tableName.trim());
}

function mapSnapshotToList<T extends { id: string }>(val: unknown): T[] {
  if (!val || typeof val !== 'object') return [];
  return Object.entries(val as Record<string, Omit<T, 'id'>>).map(([key, item]) => ({
    ...(item as object),
    id: key,
  })) as T[];
}

function resolveSmartFoodImage(id: string, name: string, rawImage: unknown): string {
  if (typeof rawImage === 'string' && rawImage.trim().length > 0) {
    return rawImage.trim();
  }
  const key = `${id} ${name}`.toLowerCase();
  if (key.includes('pao')) return IMAGE_ASSETS.paoKabab;
  if (key.includes('100')) return IMAGE_ASSETS.specialKabab;
  if (key.includes('50')) return IMAGE_ASSETS.kabab50;
  if (key.includes('raita') || key.includes('chutney') || key.includes('dahi')) return IMAGE_ASSETS.raita;
  if (key.includes('pepsi') || key.includes('cola') || key.includes('drink')) return IMAGE_ASSETS.pepsi;
  if (key.includes('naan') || key.includes('roti')) return IMAGE_ASSETS.naan;
  return IMAGE_ASSETS.singleKabab;
}

function normalizeCategory(rawCat: unknown, name: string): MenuItem['category'] {
  const c = String(rawCat || '').toLowerCase();
  const n = name.toLowerCase();
  if (n.includes('pao') || c.includes('pao') || c.includes('bun')) return 'Buns & Pao';
  if (c.includes('drink') || n.includes('pepsi') || n.includes('cola')) return 'Drinks';
  if (c.includes('side') || n.includes('raita') || n.includes('naan')) return 'Sides';
  return 'Kababs';
}

function normalizeMenuItem(id: string, raw: Record<string, unknown>, index: number): MenuItem {
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : id;
  const rawDesc =
    (typeof raw.shortDesc === 'string' && raw.shortDesc.trim()) ||
    (typeof raw.desc === 'string' && raw.desc.trim()) ||
    (typeof raw.description === 'string' && raw.description.trim()) ||
    'Kabab ul Waqar ka taaza garam item.';
  const fullDesc =
    (typeof raw.description === 'string' && raw.description.trim()) ||
    (typeof raw.desc === 'string' && raw.desc.trim()) ||
    rawDesc;

  const sortMap: Record<string, number> = {
    pao_kabab: 1,
    'pao-kabab': 1,
    ek_kabab: 2,
    'ek-kabab': 2,
    kabab_50: 3,
    'kabab-50': 3,
    kabab_100: 4,
    'kabab-100': 4,
    raita: 5,
    pepsi: 6,
    naan: 7,
  };

  return {
    id,
    name,
    shortDesc: rawDesc,
    description: fullDesc,
    price: Number.isFinite(Number(raw.price)) ? Number(raw.price) : 0,
    category: normalizeCategory(raw.category, name),
    image: resolveSmartFoodImage(id, name, raw.image || raw.imageUrl || raw.img),
    available: raw.available !== false,
    spiceLevel:
      raw.spiceLevel === 'Mild' || raw.spiceLevel === 'Medium' || raw.spiceLevel === 'Spicy'
        ? raw.spiceLevel
        : name.toLowerCase().includes('100')
        ? 'Spicy'
        : name.toLowerCase().includes('raita') ||
          name.toLowerCase().includes('pepsi') ||
          name.toLowerCase().includes('naan')
        ? 'Mild'
        : 'Medium',
    servingNote:
      typeof raw.servingNote === 'string' && raw.servingNote.trim()
        ? raw.servingNote.trim()
        : normalizeCategory(raw.category, name) === 'Drinks'
        ? 'Full thandi serve'
        : 'Garam serve',
    sortOrder: typeof raw.sortOrder === 'number' ? raw.sortOrder : sortMap[id] ?? 20 + index,
  };
}

// ============ LIVE MENU (FROM FIREBASE) ============

export function subscribeMenu(
  cb: (items: MenuItem[], sync: SyncState) => void
): () => void {
  const cached = readLS<MenuItem[]>(LS_KEYS.menu, SEED_MENU_ITEMS);
  cb(cached.length ? cached : SEED_MENU_ITEMS, 'connecting');

  try {
    const db = getRealtimeDb();
    const menuRef = ref(db, 'menu');
    return onValue(
      menuRef,
      (snap) => {
        const val = snap.val();
        if (val && typeof val === 'object') {
          const list = Object.entries(val as Record<string, Record<string, unknown>>)
            .map(([id, raw], idx) => normalizeMenuItem(id, raw || {}, idx))
            .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
          if (list.length > 0) {
            writeLS(LS_KEYS.menu, list);
            cb(list, 'live');
            return;
          }
        }
        writeLS(LS_KEYS.menu, SEED_MENU_ITEMS);
        cb(SEED_MENU_ITEMS, 'live');
      },
      () => {
        cb(readLS<MenuItem[]>(LS_KEYS.menu, SEED_MENU_ITEMS), 'local-fallback');
      }
    );
  } catch {
    cb(cached, 'local-fallback');
    return () => {};
  }
}

// ============ LIVE OFFERS (SET FROM EXTERNAL ADMIN PANEL) ============

function normalizeOffer(id: string, raw: Record<string, unknown>): Offer {
  const title =
    (typeof raw.title === 'string' && raw.title.trim()) ||
    (typeof raw.name === 'string' && raw.name.trim()) ||
    'Khas Offer';
  const description =
    (typeof raw.description === 'string' && raw.description.trim()) ||
    (typeof raw.desc === 'string' && raw.desc.trim()) ||
    (typeof raw.details === 'string' && raw.details.trim()) ||
    '';
  const price = Number.isFinite(Number(raw.price)) ? Number(raw.price) : 0;
  const oldPrice = Number.isFinite(Number(raw.oldPrice)) && Number(raw.oldPrice) > 0 ? Number(raw.oldPrice) : undefined;
  const discountLabel =
    (typeof raw.discountLabel === 'string' && raw.discountLabel.trim()) ||
    (typeof raw.discount === 'string' && raw.discount.trim()) ||
    (typeof raw.badge === 'string' && raw.badge.trim()) ||
    undefined;

  return {
    id,
    title,
    description,
    price,
    oldPrice,
    discountLabel,
    image: resolveSmartFoodImage(id, title, raw.image || raw.imageUrl || raw.img),
    active: raw.active !== false,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
  };
}

export function subscribeOffers(cb: (offers: Offer[]) => void): () => void {
  try {
    const db = getRealtimeDb();
    return onValue(
      ref(db, 'offers'),
      (snap) => {
        const val = snap.val();
        if (!val || typeof val !== 'object') {
          cb([]);
          return;
        }
        const obj = val as Record<string, unknown>;
        // Support either a single offer object directly at /offers OR a map of offers
        if (typeof obj.title === 'string' || typeof obj.name === 'string') {
          const single = normalizeOffer('main-offer', obj);
          cb(single.active ? [single] : []);
          return;
        }
        const list = Object.entries(obj)
          .filter(([, v]) => v && typeof v === 'object')
          .map(([id, raw]) => normalizeOffer(id, raw as Record<string, unknown>))
          .filter((o) => o.active)
          .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
        cb(list);
      },
      () => cb([])
    );
  } catch {
    return () => {};
  }
}

// ============ USERS: REGISTER (5 PTS) + LOGIN ============

export async function registerOrUpdateCustomer(input: {
  id?: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  password?: string;
  preferredTable?: string;
}): Promise<{ profile?: CustomerProfile; synced: boolean; isNew: boolean; error?: string }> {
  const existing = getSavedProfile();
  const cleanEmail = input.email.trim().toLowerCase();
  const auth = getFirebaseAuth();
  const db = getRealtimeDb();

  // New account creation with real Firebase Auth Email + Password
  if (!existing && !input.id && input.password) {
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, input.password);
      const uid = cred.user.uid;
      const profile: CustomerProfile = {
        id: uid,
        name: input.name.trim(),
        phone: input.phone.trim(),
        email: cleanEmail,
        city: input.city.trim(),
        preferredTable: input.preferredTable?.trim() || getSavedTable() || '',
        points: REGISTER_BONUS_POINTS,
        totalOrders: 0,
        totalSpent: 0,
        registeredAt: Date.now(),
      };
      const { id: _ignore, ...rest } = profile;
      await update(ref(db, `users/${uid}`), {
        ...rest,
        createdAt: profile.registeredAt,
      });
      saveLocalProfile(profile);
      return { profile, synced: true, isNew: true };
    } catch (err) {
      return { synced: false, isNew: false, error: mapFirebaseAuthError(err) };
    }
  }

  // Profile update for already signed-in customer
  const uid = auth.currentUser?.uid || input.id || existing?.id || getOrCreateCustomerId();
  const profile: CustomerProfile = {
    id: uid,
    name: input.name.trim(),
    phone: input.phone.trim(),
    email: cleanEmail || existing?.email || '',
    city: input.city.trim(),
    preferredTable: input.preferredTable?.trim() || existing?.preferredTable || getSavedTable() || '',
    points: existing ? existing.points ?? 0 : REGISTER_BONUS_POINTS,
    totalOrders: existing?.totalOrders ?? 0,
    totalSpent: existing?.totalSpent ?? 0,
    registeredAt: existing?.registeredAt ?? Date.now(),
  };

  saveLocalProfile(profile);

  try {
    const { id: _ignore, ...rest } = profile;
    await update(ref(db, `users/${uid}`), rest);
    return { profile, synced: true, isNew: !existing };
  } catch {
    return { profile, synced: false, isNew: !existing };
  }
}

export async function loginCustomerWithEmailPassword(
  email: string,
  password: string
): Promise<{ profile: CustomerProfile | null; error?: string }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    return { profile: null, error: 'Apna Email aur Password dono likhein.' };
  }

  try {
    const auth = getFirebaseAuth();
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    const uid = cred.user.uid;
    const db = getRealtimeDb();
    const snap = await get(ref(db, `users/${uid}`));
    const raw = (snap.exists() ? snap.val() : {}) as Partial<CustomerProfile>;

    const found: CustomerProfile = {
      id: uid,
      name: raw.name || cred.user.displayName || cleanEmail.split('@')[0],
      phone: raw.phone || '',
      email: raw.email || cred.user.email || cleanEmail,
      city: raw.city || '',
      preferredTable: raw.preferredTable || '',
      points: typeof raw.points === 'number' ? raw.points : 0,
      totalOrders: typeof raw.totalOrders === 'number' ? raw.totalOrders : 0,
      totalSpent: typeof raw.totalSpent === 'number' ? raw.totalSpent : 0,
      registeredAt: typeof raw.registeredAt === 'number' ? raw.registeredAt : Date.now(),
    };
    saveLocalProfile(found);
    return { profile: found };
  } catch (err) {
    return {
      profile: null,
      error: mapFirebaseAuthError(err),
    };
  }
}

export async function addCustomerPoints(
  customerId: string,
  pointsToAdd: number,
  spendDelta = 0,
  orderCountDelta = 0
): Promise<void> {
  const local = getSavedProfile();
  if (local && local.id === customerId) {
    const updated: CustomerProfile = {
      ...local,
      points: Math.max(0, (local.points || 0) + pointsToAdd),
      totalSpent: (local.totalSpent || 0) + spendDelta,
      totalOrders: (local.totalOrders || 0) + orderCountDelta,
    };
    saveLocalProfile(updated);
  }

  try {
    const db = getRealtimeDb();
    const userRef = ref(db, `users/${customerId}`);
    const snap = await get(userRef);
    if (snap.exists()) {
      const data = snap.val() as Partial<CustomerProfile>;
      await update(userRef, {
        points: Math.max(0, (data.points ?? 0) + pointsToAdd),
        totalSpent: (data.totalSpent ?? 0) + spendDelta,
        totalOrders: (data.totalOrders ?? 0) + orderCountDelta,
      });
    }
  } catch {
    // local already updated
  }
}

export function subscribeCurrentCustomer(
  customerId: string,
  cb: (profile: CustomerProfile | null) => void
): () => void {
  const saved = getSavedProfile();
  cb(saved);
  let unsubDb: (() => void) | null = null;
  let unsubAuth: (() => void) | null = null;

  const attachDb = (uid: string) => {
    if (unsubDb) unsubDb();
    try {
      const db = getRealtimeDb();
      unsubDb = onValue(
        ref(db, `users/${uid}`),
        (snap) => {
          if (snap.exists()) {
            const raw = snap.val() as Partial<CustomerProfile>;
            const merged: CustomerProfile = {
              id: uid,
              name: raw.name || saved?.name || 'Customer',
              phone: raw.phone || '',
              email: raw.email || '',
              city: raw.city || '',
              preferredTable: raw.preferredTable || '',
              points: typeof raw.points === 'number' ? raw.points : 0,
              totalOrders: typeof raw.totalOrders === 'number' ? raw.totalOrders : 0,
              totalSpent: typeof raw.totalSpent === 'number' ? raw.totalSpent : 0,
              registeredAt: typeof raw.registeredAt === 'number' ? raw.registeredAt : Date.now(),
            };
            saveLocalProfile(merged);
            cb(merged);
          }
        },
        () => cb(getSavedProfile())
      );
    } catch {
      // ignore
    }
  };

  attachDb(customerId);

  try {
    unsubAuth = onAuthStateChanged(getFirebaseAuth(), (user) => {
      if (user?.uid) {
        attachDb(user.uid);
      }
    });
  } catch {
    // ignore
  }

  return () => {
    if (unsubDb) unsubDb();
    if (unsubAuth) unsubAuth();
  };
}

// ============ PERMANENT ORDERS (SAVED IN FIREBASE) ============

export function subscribeOrders(
  cb: (orders: Order[], sync: SyncState) => void
): () => void {
  const cached = readLS<Order[]>(LS_KEYS.orders, []);
  cb(cached, 'connecting');
  try {
    const db = getRealtimeDb();
    return onValue(
      ref(db, 'orders'),
      (snap) => {
        const list = mapSnapshotToList<Order>(snap.val()).sort(
          (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)
        );
        writeLS(LS_KEYS.orders, list);
        cb(list, 'live');
      },
      () => {
        cb(readLS<Order[]>(LS_KEYS.orders, []), 'local-fallback');
      }
    );
  } catch {
    cb(cached, 'local-fallback');
    return () => {};
  }
}

export async function placeOrder(
  payload: Omit<Order, 'id' | 'status' | 'createdAt' | 'updatedAt'>
): Promise<{ order: Order; synced: boolean; pointsEarned: number }> {
  const now = Date.now();
  const tempId = `ord_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const order: Order = {
    ...payload,
    id: tempId,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };

  saveLocalTable(payload.tableName);
  const pointsEarned = calculateOrderRewardPoints(payload.totalAmount || 50);

  let finalOrder = order;
  let synced = false;

  try {
    const db = getRealtimeDb();
    const newRef = push(ref(db, 'orders'));
    const { id: _ignore, ...dbPayload } = order;
    await set(newRef, dbPayload);
    finalOrder = { ...order, id: newRef.key || tempId };
    synced = true;
  } catch {
    synced = false;
  }

  const cached = readLS<Order[]>(LS_KEYS.orders, []);
  if (!cached.some((o) => o.id === finalOrder.id)) {
    writeLS(LS_KEYS.orders, [finalOrder, ...cached]);
  }

  await addCustomerPoints(payload.customerId, pointsEarned, payload.totalAmount, 1);

  return { order: finalOrder, synced, pointsEarned };
}

// ============ BILL MANGWAO (SENT TO EXTERNAL ADMIN IN REAL TIME) ============

export function subscribeBills(
  cb: (bills: BillRequest[], sync: SyncState) => void
): () => void {
  const cached = readLS<BillRequest[]>(LS_KEYS.bills, []);
  cb(cached, 'connecting');
  try {
    const db = getRealtimeDb();
    return onValue(
      ref(db, 'billRequests'),
      (snap) => {
        const list = mapSnapshotToList<BillRequest>(snap.val()).sort(
          (a, b) => (b.requestedAt ?? 0) - (a.requestedAt ?? 0)
        );
        writeLS(LS_KEYS.bills, list);
        cb(list, 'live');
      },
      () => cb(readLS<BillRequest[]>(LS_KEYS.bills, []), 'local-fallback')
    );
  } catch {
    cb(cached, 'local-fallback');
    return () => {};
  }
}

export async function requestCustomerBill(
  payload: Omit<BillRequest, 'id' | 'status' | 'requestedAt' | 'updatedAt'>
): Promise<{ bill: BillRequest; synced: boolean }> {
  const now = Date.now();
  const bill: BillRequest = {
    ...payload,
    id: `bill_${now}_${Math.random().toString(36).slice(2, 6)}`,
    status: 'requested',
    requestedAt: now,
    updatedAt: now,
  };

  let synced = false;
  try {
    const db = getRealtimeDb();
    const newRef = push(ref(db, 'billRequests'));
    const { id: _ignore, ...dbPayload } = bill;
    await set(newRef, dbPayload);
    bill.id = newRef.key || bill.id;
    for (const oid of payload.orderIds) {
      update(ref(db, `orders/${oid}`), { billRequested: true }).catch(() => {});
    }
    synced = true;
  } catch {
    synced = false;
  }

  const cached = readLS<BillRequest[]>(LS_KEYS.bills, []);
  writeLS(LS_KEYS.bills, [bill, ...cached]);
  return { bill, synced };
}

// ============ REWARDS & REDEMPTIONS (1000+ POINTS) ============

export function subscribeRedemptions(
  cb: (redemptions: Redemption[], sync: SyncState) => void
): () => void {
  const cached = readLS<Redemption[]>(LS_KEYS.redemptions, []);
  cb(cached, 'connecting');
  try {
    const db = getRealtimeDb();
    return onValue(
      ref(db, 'redemptions'),
      (snap) => {
        const list = mapSnapshotToList<Redemption>(snap.val()).sort(
          (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)
        );
        writeLS(LS_KEYS.redemptions, list);
        cb(list, 'live');
      },
      () => cb(readLS<Redemption[]>(LS_KEYS.redemptions, []), 'local-fallback')
    );
  } catch {
    cb(cached, 'local-fallback');
    return () => {};
  }
}

export async function redeemRewardVoucher(input: {
  customerId: string;
  customerName: string;
  voucherId: string;
  voucherTitle: string;
  pointsCost: number;
}): Promise<{ redemption: Redemption; synced: boolean }> {
  const now = Date.now();
  const couponCode = formatCouponCode(input.voucherId, now + Math.floor(Math.random() * 999));
  const redemption: Redemption = {
    id: `red_${now}`,
    customerId: input.customerId,
    customerName: input.customerName,
    voucherId: input.voucherId,
    voucherTitle: input.voucherTitle,
    pointsCost: input.pointsCost,
    couponCode,
    status: 'active',
    createdAt: now,
  };

  let synced = false;
  try {
    const db = getRealtimeDb();
    const newRef = push(ref(db, 'redemptions'));
    const { id: _ignore, ...payload } = redemption;
    await set(newRef, payload);
    redemption.id = newRef.key || redemption.id;
    synced = true;
  } catch {
    synced = false;
  }

  const cached = readLS<Redemption[]>(LS_KEYS.redemptions, []);
  writeLS(LS_KEYS.redemptions, [redemption, ...cached]);
  await addCustomerPoints(input.customerId, -input.pointsCost, 0, 0);
  return { redemption, synced };
}

// ============ ONLINE KING POLICE CHOR GAL ROOMS (/kingGameRooms) ============

const KING_SEAT_ACCENTS = ['#F59E0B', '#38BDF8', '#A78BFA', '#2DD4BF'];

function buildHandsMapForPlayers(
  players: Record<string, Omit<KingPlayer, 'id'>>
): Record<string, KingCard[]> {
  const dealt = dealBalancedHands();
  const hands: Record<string, KingCard[]> = {};
  const entries = Object.entries(players).sort((a, b) => a[1].seat - b[1].seat);
  entries.forEach(([playerId, player], idx) => {
    const slot = player.seat >= 0 && player.seat < KING_ROOM_CAPACITY ? player.seat : idx;
    hands[playerId] = dealt[slot] || dealt[idx];
  });
  return hands;
}

export function subscribeKingRooms(
  cb: (rooms: KingRoom[], sync: SyncState) => void
): () => void {
  cb([], 'connecting');
  try {
    const db = getRealtimeDb();
    return onValue(
      ref(db, 'kingGameRooms'),
      (snap) => {
        const val = snap.val();
        if (!val || typeof val !== 'object') {
          cb([], 'live');
          return;
        }
        const now = Date.now();
        const list: KingRoom[] = Object.entries(val as Record<string, Omit<KingRoom, 'id'>>)
          .map(([id, room]) => ({
            ...room,
            id,
            players: room.players || {},
            passes: room.passes || {},
            hands: room.hands || {},
            round: room.round || 1,
            matchNumber: room.matchNumber || 1,
          }))
          .filter((r) => {
            const ageMs = now - (r.createdAt || 0);
            if (ageMs > 2 * 60 * 60 * 1000) return false;
            const humanPlayers = Object.values(r.players || {}).filter((p) => !p.isBot).length;
            if (r.status === 'finished' && ageMs > 5 * 60 * 1000) return false;
            if (humanPlayers === 0 && ageMs > 2 * 60 * 1000) return false;
            return true;
          })
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        cb(list, 'live');
      },
      () => cb([], 'local-fallback')
    );
  } catch {
    cb([], 'local-fallback');
    return () => {};
  }
}

export async function createKingRoom(input: {
  roomName: string;
  playerId: string;
  playerName: string;
  tableName: string;
}): Promise<KingRoom> {
  const now = Date.now();
  const safeName = input.roomName.trim() || `Table ${Math.floor((now % 900) + 100)}`;
  const hostName = input.playerName.trim() || 'Player';
  const roomData: Omit<KingRoom, 'id'> = {
    name: safeName,
    status: 'waiting',
    createdAt: now,
    createdBy: hostName,
    hostId: input.playerId,
    round: 1,
    matchNumber: 1,
    players: {
      [input.playerId]: {
        name: hostName,
        tableName: input.tableName.trim() || 'Table 1',
        seat: 0,
        accent: KING_SEAT_ACCENTS[0],
        wins: 0,
        joinedAt: now,
      },
    },
  };

  const tempId = `king_${now}_${Math.random().toString(36).slice(2, 5)}`;
  try {
    const db = getRealtimeDb();
    const newRef = push(ref(db, 'kingGameRooms'));
    await set(newRef, roomData);
    return { id: newRef.key || tempId, ...roomData };
  } catch {
    return { id: tempId, ...roomData };
  }
}

export async function joinKingRoom(input: {
  room: KingRoom;
  playerId: string;
  playerName: string;
  tableName: string;
}): Promise<{ ok: boolean; error?: string; room?: KingRoom }> {
  const existing = input.room.players || {};
  const count = Object.keys(existing).length;

  if (existing[input.playerId]) {
    return { ok: true, room: input.room };
  }
  if (count >= KING_ROOM_CAPACITY) {
    return { ok: false, error: 'Ye room full hai (4/4). Naya room banayein!' };
  }
  if (input.room.status !== 'waiting') {
    return { ok: false, error: 'Is room mein game shuru ho chuka hai. Doosra room join karein!' };
  }

  const usedSeats = Object.values(existing).map((p) => p.seat);
  const seat = findNextOpenSeat(usedSeats);
  const playerData: Omit<KingPlayer, 'id'> = {
    name: input.playerName.trim() || 'Player',
    tableName: input.tableName.trim() || 'Table 1',
    seat,
    accent: KING_SEAT_ACCENTS[seat % KING_SEAT_ACCENTS.length],
    wins: 0,
    joinedAt: Date.now(),
  };

  const mergedPlayers = {
    ...existing,
    [input.playerId]: playerData,
  };

  try {
    const db = getRealtimeDb();
    await set(ref(db, `kingGameRooms/${input.room.id}/players/${input.playerId}`), playerData);

    const snap = await get(ref(db, `kingGameRooms/${input.room.id}/players`));
    const latestPlayers = (snap.exists() ? snap.val() : mergedPlayers) as Record<
      string,
      Omit<KingPlayer, 'id'>
    >;
    if (Object.keys(latestPlayers).length >= KING_ROOM_CAPACITY) {
      const hands = buildHandsMapForPlayers(latestPlayers);
      await update(ref(db, `kingGameRooms/${input.room.id}`), {
        status: 'playing',
        round: 1,
        hands,
        passes: null,
        winnerId: null,
        winnerName: null,
        winningRole: null,
        rewardAwarded: false,
      });
    }
    return {
      ok: true,
      room: {
        ...input.room,
        players: latestPlayers,
      },
    };
  } catch {
    return { ok: false, error: 'Room join karne mein masla aaya. Dobara koshish karein.' };
  }
}

export async function startKingRoomNow(
  roomId: string,
  currentRoom: KingRoom,
  fillBots: boolean
): Promise<KingRoom | null> {
  const playersCopy: Record<string, Omit<KingPlayer, 'id'>> = { ...(currentRoom.players || {}) };

  if (fillBots) {
    const usedSeats = new Set(Object.values(playersCopy).map((p) => p.seat));
    let botIdx = 0;
    for (let seat = 0; seat < KING_ROOM_CAPACITY; seat++) {
      if (!usedSeats.has(seat)) {
        const botPreset = KING_BOT_PROFILES[botIdx % KING_BOT_PROFILES.length];
        botIdx += 1;
        const botId = `bot_seat_${seat}`;
        playersCopy[botId] = {
          name: botPreset.name,
          tableName: 'Bot',
          seat,
          accent: botPreset.accent,
          wins: 0,
          joinedAt: Date.now(),
          isBot: true,
          botStyle: botPreset.style,
        };
      }
    }
  }

  const hands = buildHandsMapForPlayers(playersCopy);
  const patch = {
    status: 'playing' as const,
    round: 1,
    hands,
    passes: null,
    lastTrace: null,
    winnerId: null,
    winnerName: null,
    winningRole: null,
    rewardAwarded: false,
    players: playersCopy,
  };

  try {
    const db = getRealtimeDb();
    await update(ref(db, `kingGameRooms/${roomId}`), patch);
    return {
      ...currentRoom,
      ...patch,
      passes: {},
      lastTrace: [],
      winnerId: undefined,
      winnerName: undefined,
      winningRole: undefined,
      rewardAwarded: false,
    };
  } catch {
    return null;
  }
}

export async function submitKingPass(input: {
  roomId: string;
  playerId: string;
  cardId: string;
}): Promise<void> {
  try {
    const db = getRealtimeDb();
    await set(
      ref(db, `kingGameRooms/${input.roomId}/passes/${input.playerId}`),
      input.cardId
    );
  } catch {
    // ignore transient errors; retry allowed
  }
}

export async function submitKingBotPasses(
  roomId: string,
  botPasses: Record<string, string>
): Promise<void> {
  if (Object.keys(botPasses).length === 0) return;
  try {
    const db = getRealtimeDb();
    await update(ref(db, `kingGameRooms/${roomId}/passes`), botPasses);
  } catch {
    // ignore
  }
}

export async function commitKingRoundAdvance(input: {
  roomId: string;
  nextRound: number;
  nextHands: Record<string, KingCard[]>;
  lastTrace: { seat: number; toSeat: number; cardId: string; role: KingCardRole }[];
}): Promise<void> {
  try {
    const db = getRealtimeDb();
    await update(ref(db, `kingGameRooms/${input.roomId}`), {
      round: input.nextRound,
      hands: input.nextHands,
      passes: null,
      lastTrace: input.lastTrace,
    });
  } catch {
    // ignore
  }
}

export async function claimKingVictory(input: {
  roomId: string;
  winnerId: string;
  winnerName: string;
  winningRole: KingCardRole;
  isBot?: boolean;
}): Promise<boolean> {
  try {
    const db = getRealtimeDb();
    const roomRef = ref(db, `kingGameRooms/${input.roomId}`);
    const snap = await get(roomRef);
    if (!snap.exists()) return false;
    const room = snap.val() as Partial<KingRoom>;
    if (room.winnerId) {
      return room.winnerId === input.winnerId;
    }

    const currentWins = room.players?.[input.winnerId]?.wins || 0;
    await update(roomRef, {
      status: 'finished',
      winnerId: input.winnerId,
      winnerName: input.winnerName,
      winningRole: input.winningRole,
      rewardAwarded: !input.isBot,
      [`players/${input.winnerId}/wins`]: currentWins + 1,
    });

    if (!input.isBot) {
      await addCustomerPoints(input.winnerId, KING_WIN_REWARD_POINTS, 0, 0);
    }
    return true;
  } catch {
    return false;
  }
}

export async function startKingNextMatch(
  roomId: string,
  currentRoom: KingRoom
): Promise<void> {
  try {
    const db = getRealtimeDb();
    const hands = buildHandsMapForPlayers(currentRoom.players || {});
    await update(ref(db, `kingGameRooms/${roomId}`), {
      status: 'playing',
      round: 1,
      matchNumber: (currentRoom.matchNumber || 1) + 1,
      hands,
      passes: null,
      lastTrace: null,
      winnerId: null,
      winnerName: null,
      winningRole: null,
      rewardAwarded: false,
    });
  } catch {
    // ignore
  }
}

export async function leaveKingRoom(roomId: string, playerId: string): Promise<void> {
  try {
    const db = getRealtimeDb();
    await remove(ref(db, `kingGameRooms/${roomId}/players/${playerId}`));
  } catch {
    // ignore
  }
}
