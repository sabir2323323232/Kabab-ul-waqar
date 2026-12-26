import React, { useState, useEffect, useMemo } from 'react';
import { ArrowRight, CheckCircle2, Car, ReceiptText, Flame } from 'lucide-react';
import { TopBar } from './components/TopBar';
import { BottomNav } from './components/BottomNav';
import { FoodImage } from './components/FoodImage';
import { RegisterModal } from './components/RegisterModal';
import { ItemDetailModal } from './components/ItemDetailModal';
import { CustomOrderBuilder } from './components/CustomOrderBuilder';
import { IMAGE_ASSETS } from './data/seedMenu';
import {
  getOrCreateCustomerId,
  getSavedProfile,
  requestCustomerBill,
  subscribeBills,
  subscribeCurrentCustomer,
  subscribeMenu,
  subscribeOffers,
  subscribeOrders,
} from './services/realtimeStore';
import { BillRequest, CustomerProfile, MenuCategory, MenuItem, Offer, Order } from './types/models';
import {
  calculateOrdersTotal,
  formatCurrency,
  mergeOrderItems,
  REGISTER_BONUS_POINTS,
} from './utils/orderMath';

const CATEGORIES: Array<{ key: 'All' | MenuCategory; label: string }> = [
  { key: 'All', label: 'Sab Items' },
  { key: 'Buns & Pao', label: 'Pao Kabab' },
  { key: 'Kababs', label: 'Kabab' },
  { key: 'Sides', label: 'Raita & Naan' },
  { key: 'Drinks', label: 'Cold Drinks' },
];

export default function App() {
  const [customerId, setCustomerId] = useState(() => getOrCreateCustomerId());
  const [profile, setProfile] = useState<CustomerProfile | null>(() => getSavedProfile());
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [bills, setBills] = useState<BillRequest[]>([]);
  const [activeCategory, setActiveCategory] = useState<'All' | MenuCategory>('All');
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [billLoading, setBillLoading] = useState(false);
  const [toast, setToast] = useState<{ title: string; detail: string; showOrderLink?: boolean } | null>(null);

  useEffect(() => {
    const unsubMenu = subscribeMenu((items) => setMenu(items));
    const unsubOffers = subscribeOffers((list) => setOffers(list));
    const unsubOrders = subscribeOrders((list) => setOrders(list));
    const unsubBills = subscribeBills((list) => setBills(list));
    const unsubProfile = subscribeCurrentCustomer(customerId, (p) => {
      if (p) setProfile(p);
    });
    return () => {
      unsubMenu();
      unsubOffers();
      unsubOrders();
      unsubBills();
      unsubProfile();
    };
  }, [customerId]);

  const myOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.customerId === customerId || (profile && o.customerId === profile.id)
      ),
    [orders, customerId, profile]
  );

  const myBills = useMemo(
    () =>
      bills.filter(
        (b) => b.customerId === customerId || (profile && b.customerId === profile.id)
      ),
    [bills, customerId, profile]
  );

  const paidOrderIds = useMemo(
    () => new Set(myBills.filter((b) => b.status === 'paid').flatMap((b) => b.orderIds || [])),
    [myBills]
  );

  const unpaidOrders = useMemo(
    () => myOrders.filter((o) => !paidOrderIds.has(o.id)),
    [myOrders, paidOrderIds]
  );

  const myActiveOrderCount = unpaidOrders.length;
  const currentBillTotal = calculateOrdersTotal(unpaidOrders);
  const openBillRequest = myBills.find((b) => b.status !== 'paid') || null;
  const activeOffer = offers[0] || null;

  const visibleMenu = useMemo(() => {
    if (activeCategory === 'All') return menu;
    return menu.filter((item) => item.category === activeCategory);
  }, [menu, activeCategory]);

  function showBanner(title: string, detail: string, showOrderLink = false) {
    setToast({ title, detail, showOrderLink });
    window.setTimeout(() => {
      setToast((curr) => (curr?.title === title ? null : curr));
    }, 6000);
  }

  function openOfferOrder(offer: Offer) {
    if (offer.price <= 0) return;
    setSelectedItem({
      id: `offer_${offer.id}`,
      name: offer.title,
      shortDesc: offer.description || 'Special Offer',
      description: offer.description || 'Kabab ul Waqar special deal.',
      price: offer.price,
      category: 'Kababs',
      image: offer.image,
      available: true,
      servingNote: offer.discountLabel || 'Special Offer',
    });
  }

  async function handleQuickBillMangwao() {
    if (unpaidOrders.length === 0) return;
    setBillLoading(true);
    try {
      const tableName = unpaidOrders[0]?.tableName || profile?.preferredTable || 'Table';
      const customerName = profile?.name || unpaidOrders[0]?.customerName || 'Guest';
      await requestCustomerBill({
        customerId: profile?.id || customerId,
        customerName,
        tableName,
        orderIds: unpaidOrders.map((o) => o.id),
        itemsSummary: mergeOrderItems(unpaidOrders),
        customNotes: unpaidOrders.map((o) => o.customNote).filter(Boolean),
        totalAmount: currentBillTotal,
      });
      showBanner(
        'Bill request bhej di gayi hai!',
        `${customerName} (${tableName}) · Total ${formatCurrency(currentBillTotal)}`,
        true
      );
    } finally {
      setBillLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#1A1715]">
      <TopBar
        activePage="home"
        profile={profile}
        onOpenRegister={() => setRegisterOpen(true)}
        orderCount={myActiveOrderCount}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-md bg-[#1A1715] text-white px-4 py-3.5 rounded-xl shadow-xl flex items-start gap-3 animate-grill-pop"
        >
          <CheckCircle2 className="w-5 h-5 text-[#34D399] shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold">{toast.title}</p>
            <p className="text-xs text-[#D6CFC5] mt-0.5">{toast.detail}</p>
          </div>
          {toast.showOrderLink && (
            <a
              href="/order.html"
              className="text-xs font-semibold text-[#FCD34D] underline underline-offset-2 whitespace-nowrap shrink-0 mt-0.5"
            >
              Order Dekho
            </a>
          )}
        </div>
      )}

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-24 space-y-9">
        {/* Top Bill Mangwao Strip (visible when customer has active saved orders) */}
        {unpaidOrders.length > 0 && (
          <section className="animate-fade-up animate-ember-glow bg-[#1A1715] text-white rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#FCD34D]">
                {profile?.name || unpaidOrders[0]?.customerName} · {unpaidOrders[0]?.tableName}
              </p>
              <p className="text-sm sm:text-base font-semibold mt-0.5">
                {unpaidOrders.length} Order · Total:{' '}
                <span className="font-mono text-[#FCD34D] tabular-nums">
                  {formatCurrency(currentBillTotal)}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <a
                href="/order.html"
                className="px-4 py-2.5 rounded-xl bg-[#2C241E] hover:bg-[#3B3027] text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition-transform active:scale-95"
              >
                Order Dekho
              </a>
              <button
                type="button"
                disabled={Boolean(openBillRequest) || billLoading}
                onClick={handleQuickBillMangwao}
                className="btn-sheen px-4 py-2.5 rounded-xl bg-[#B45309] hover:bg-[#D97706] disabled:bg-[#1B6B4A] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-transform active:scale-95"
              >
                <ReceiptText className="w-4 h-4" />
                <span>
                  {openBillRequest
                    ? openBillRequest.status === 'sent'
                      ? 'Bill Mil Gaya'
                      : 'Bill Bheja Hai'
                    : billLoading
                    ? 'Bhej Rahe...'
                    : 'Bill Mangwao'}
                </span>
              </button>
            </div>
          </section>
        )}

        {/* Top Dual Action Buttons (Directly below header / Register) */}
        <section
          aria-label="Quick actions"
          className="animate-fade-up flex items-center justify-center sm:justify-start gap-3 sm:gap-4"
        >
          <a
            href="#menu-grid"
            className="btn-sheen flex-1 sm:flex-none px-6 py-3.5 rounded-xl bg-[#B45309] hover:bg-[#92400E] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-md transition-all duration-200 hover:-translate-y-0.5 active:scale-95 whitespace-nowrap"
          >
            <span>Menu Dekho</span>
            <ArrowRight className="w-4 h-4" />
          </a>
          <a
            href="#custom-order"
            className="flex-1 sm:flex-none px-6 py-3.5 rounded-xl bg-white border border-[#D6CFC5] hover:border-[#B45309] text-[#1A1715] text-sm font-semibold inline-flex items-center justify-center shadow-xs transition-all duration-200 hover:-translate-y-0.5 active:scale-95 whitespace-nowrap"
          >
            Apna Order Banao
          </a>
        </section>

        {/* Full-Width Live Admin Offer Showcase (NO game button attached) */}
        <section
          aria-label="Special Offer"
          className="animate-fade-up [animation-delay:80ms] animate-ember-glow relative rounded-3xl overflow-hidden border border-[#E7E2DB] bg-[#1A1715] aspect-[16/9] sm:aspect-[21/9]"
        >
          <div className="w-full h-full overflow-hidden">
            <FoodImage
              src={activeOffer?.image || IMAGE_ASSETS.hero}
              alt={activeOffer?.title || 'Kabab ul Waqar Special Offer'}
              className="w-full h-full animate-ken-burns"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-[#1A1715]/90 via-[#1A1715]/30 to-transparent" />

          {activeOffer ? (
            <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-white">
              <div className="max-w-xl animate-fade-up">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FCD34D] tracking-wide">
                  <Flame className="w-3.5 h-3.5" />
                  <span>{activeOffer.discountLabel || 'Special Offer'}</span>
                </p>
                <h2 className="font-display text-2xl sm:text-4xl font-bold mt-1 leading-tight">
                  {activeOffer.title}
                </h2>
                {activeOffer.description && (
                  <p className="text-xs sm:text-sm text-[#E7E2DB] mt-1.5 leading-relaxed">
                    {activeOffer.description}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <div className="text-left sm:text-right">
                  {activeOffer.oldPrice && (
                    <p className="font-mono text-xs text-[#D6CFC5] line-through tabular-nums">
                      {formatCurrency(activeOffer.oldPrice)}
                    </p>
                  )}
                  {activeOffer.price > 0 && (
                    <p className="font-mono text-2xl sm:text-3xl font-bold text-[#FCD34D] tabular-nums">
                      {formatCurrency(activeOffer.price)}
                    </p>
                  )}
                </div>
                {activeOffer.price > 0 && (
                  <button
                    type="button"
                    onClick={() => openOfferOrder(activeOffer)}
                    className="btn-sheen px-5 py-3 rounded-xl bg-[#B45309] hover:bg-[#D97706] text-white text-sm font-semibold cursor-pointer whitespace-nowrap transition-transform active:scale-95"
                  >
                    Order Karo
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8 flex items-end justify-between text-white">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FCD34D]">
                  <Flame className="w-3.5 h-3.5" />
                  <span>Live Offer</span>
                </p>
                <h2 className="font-display text-xl sm:text-3xl font-bold mt-1">
                  Khas Offer Jald Aa Rahi Hai
                </h2>
              </div>
            </div>
          )}
        </section>

        {/* Secondary Admin Offers (if more than 1 offer is posted in Firebase /offers) */}
        {offers.length > 1 && (
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {offers.slice(1).map((offer, i) => (
              <article
                key={offer.id}
                style={{ animationDelay: `${120 + i * 70}ms` }}
                className="animate-fade-up bg-white border border-[#E7E2DB] rounded-2xl p-4 flex items-center gap-4 hover:-translate-y-0.5 hover:shadow-md transition-all"
              >
                <div className="w-24 h-20 rounded-xl overflow-hidden shrink-0 bg-[#F1EDE7]">
                  <FoodImage src={offer.image} alt={offer.title} className="w-full h-full" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] font-semibold text-[#B45309]">
                    {offer.discountLabel || 'Special Offer'}
                  </p>
                  <h3 className="font-display text-lg font-bold text-[#1A1715] truncate">{offer.title}</h3>
                  {offer.description && (
                    <p className="text-xs text-[#574F49] line-clamp-1">{offer.description}</p>
                  )}
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-[#1A1715] tabular-nums">
                      {offer.price > 0 ? formatCurrency(offer.price) : ''}
                    </span>
                    {offer.price > 0 && (
                      <button
                        type="button"
                        onClick={() => openOfferOrder(offer)}
                        className="text-xs font-semibold text-[#B45309] hover:underline cursor-pointer"
                      >
                        Order Karo
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}

        {/* Live Menu Grid */}
        <section id="menu-grid" aria-labelledby="menu-heading" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E7E2DB] pb-4 animate-fade-up [animation-delay:140ms]">
            <h2 id="menu-heading" className="font-display text-2xl sm:text-3xl font-bold text-[#1A1715]">
              Aaj Ka Menu
            </h2>

            <div
              role="tablist"
              aria-label="Category filter"
              className="flex items-center gap-1 p-1 bg-[#EFECE6] rounded-lg overflow-x-auto max-w-full"
            >
              {CATEGORIES.map(({ key, label }) => {
                const active = activeCategory === key;
                return (
                  <button
                    key={key}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => setActiveCategory(key)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      active
                        ? 'bg-white text-[#1A1715] shadow-xs scale-[1.02]'
                        : 'text-[#574F49] hover:text-[#1A1715]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {visibleMenu.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-2xl border border-[#E7E2DB]">
              <p className="text-sm text-[#574F49]">Is category mein abhi koi item nahi hai.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {visibleMenu.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  style={{ animationDelay: `${Math.min(idx * 65, 390)}ms` }}
                  onClick={() => setSelectedItem(item)}
                  className="animate-fade-up group text-left bg-white border border-[#E7E2DB] rounded-2xl overflow-hidden hover:-translate-y-1 hover:shadow-xl hover:border-[#D6B083] transition-all duration-200 flex flex-col cursor-pointer focus-visible:outline-2 focus-visible:outline-[#B45309]"
                >
                  <div className="aspect-[4/3] w-full bg-[#F1EDE7] overflow-hidden">
                    <FoodImage
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full group-hover:scale-[1.07] transition-transform duration-500 ease-out"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col">
                    <p className="text-xs text-[#6A6159]">
                      {item.category}
                      {item.spiceLevel ? ` · ${item.spiceLevel}` : ''}
                      {!item.available ? ' · Khatam' : ''}
                    </p>
                    <h3 className="font-display text-lg font-bold text-[#1A1715] mt-1 group-hover:text-[#B45309] transition-colors">
                      {item.name}
                    </h3>
                    <p className="text-sm text-[#574F49] mt-1 line-clamp-2 flex-1">
                      {item.shortDesc}
                    </p>
                    <div className="mt-4 pt-3 border-t border-[#F1EDE7] flex items-center justify-between gap-2">
                      <span className="font-mono text-base font-semibold text-[#1A1715] tabular-nums">
                        {formatCurrency(item.price)}
                      </span>
                      <span className="text-xs font-semibold text-[#B45309] group-hover:translate-x-0.5 transition-transform">
                        {item.available ? 'Order Karo →' : 'Abhi Khatam'}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Custom Order Builder */}
        <div className="animate-fade-up [animation-delay:160ms]">
          <CustomOrderBuilder
            menu={menu}
            profile={profile}
            onOrderPlaced={(order, pointsEarned) => {
              showBanner(
                `${order.tableName} ka order save ho gaya!`,
                `${order.customerName} — apko ${pointsEarned} points mile.`,
                true
              );
            }}
          />
        </div>

        {/* Dedicated Separate Game Button Section (Below Menu & Offer) */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <a
            href="/game.html"
            className="btn-sheen animate-ember-glow group bg-[#1A1715] text-white rounded-2xl p-6 sm:p-7 flex items-center justify-between gap-4 hover:bg-[#26211E] hover:-translate-y-1 transition-all duration-200"
          >
            <div>
              <p className="text-xs font-semibold text-[#FCD34D]">Bumper Arena · Carrom</p>
              <h2 className="font-display text-2xl font-bold mt-1">Game Zone Khelo</h2>
            </div>
            <div className="w-14 h-14 rounded-2xl bg-[#B45309]/25 border border-[#F59E0B]/40 flex items-center justify-center shrink-0 animate-float-slow">
              <Car className="w-8 h-8 text-[#F59E0B]" />
            </div>
          </a>

          <a
            href="/order.html"
            className="group bg-white border border-[#E7E2DB] rounded-2xl p-6 sm:p-7 flex items-center justify-between gap-4 hover:border-[#B45309] hover:-translate-y-1 hover:shadow-lg transition-all duration-200"
          >
            <div>
              <p className="text-xs font-semibold text-[#B45309]">Save Orders</p>
              <h2 className="font-display text-2xl font-bold text-[#1A1715] mt-1">
                Apka Order aur Bill
              </h2>
            </div>
            <div className="w-14 h-14 rounded-2xl bg-[#FEF3C7] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <ReceiptText className="w-8 h-8 text-[#B45309]" />
            </div>
          </a>
        </section>
      </main>

      <footer className="max-w-6xl w-full mx-auto px-4 sm:px-6 pb-24 pt-6 border-t border-[#E7E2DB] flex flex-wrap items-center justify-between gap-4 text-xs text-[#6A6159]">
        <span>&copy; {new Date().getFullYear()} Kabab ul Waqar</span>
        <div className="flex items-center gap-5">
          <a href="/order.html" className="hover:text-[#1A1715]">Apka Order</a>
          <a href="/game.html" className="hover:text-[#1A1715]">Car Race</a>
          <a href="/reward.html" className="hover:text-[#1A1715]">Inamat</a>
          <a href="/profile.html" className="hover:text-[#1A1715]">Profile</a>
        </div>
      </footer>

      <BottomNav activePage="home" orderCount={myActiveOrderCount} />

      <RegisterModal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        onSuccess={(saved, mode) => {
          setProfile(saved);
          setCustomerId(saved.id);
          setRegisterOpen(false);
          if (mode === 'register') {
            showBanner(`Khush Aamdeed, ${saved.name}!`, `Register ho gaya — apko ${REGISTER_BONUS_POINTS} points mile.`);
          } else {
            showBanner(`Wapas Khush Aamdeed, ${saved.name}!`, `Login ho gaya · Points: ${saved.points ?? 0}`);
          }
        }}
      />

      <ItemDetailModal
        item={selectedItem}
        profile={profile}
        onClose={() => setSelectedItem(null)}
        onOrderPlaced={(order, pointsEarned) => {
          setSelectedItem(null);
          showBanner(
            `${order.tableName} ka order save ho gaya!`,
            `+${pointsEarned} points mile. Upar se Bill Mangwao click kar sakte hain.`,
            true
          );
        }}
      />
    </div>
  );
}
