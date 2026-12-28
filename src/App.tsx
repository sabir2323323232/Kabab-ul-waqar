import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Flame,
  Gamepad2,
  Gift,
  Plus,
  ReceiptText,
  UtensilsCrossed,
} from 'lucide-react';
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

const EMBER_SPARKS = [
  { left: '14%', bottom: '18%', size: 'w-1.5 h-1.5', delay: '0s', dur: '4.6s' },
  { left: '32%', bottom: '12%', size: 'w-1 h-1', delay: '1.1s', dur: '5.2s' },
  { left: '54%', bottom: '20%', size: 'w-1.5 h-1.5', delay: '0.5s', dur: '4.2s' },
  { left: '72%', bottom: '14%', size: 'w-1 h-1', delay: '2.0s', dur: '5.6s' },
  { left: '84%', bottom: '22%', size: 'w-1.5 h-1.5', delay: '1.5s', dur: '4.9s' },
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
          className="fixed top-20 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-md bg-[#1A1715] text-white px-4 py-3.5 rounded-xl shadow-2xl border border-[#3E3127] flex items-start gap-3 animate-grill-pop"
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

      {/* Active Order / Bill Mangwao Strip (visible when customer has saved orders) */}
      {unpaidOrders.length > 0 && (
        <div className="bg-[#1A1715] border-b border-[#332720] text-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm">
              <span className="font-semibold text-[#FCD34D]">
                {profile?.name || unpaidOrders[0]?.customerName} · {unpaidOrders[0]?.tableName}
              </span>
              <span className="text-[#D6CFC5]">
                {unpaidOrders.length} Order · Total:{' '}
                <strong className="font-mono text-white tabular-nums">
                  {formatCurrency(currentBillTotal)}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <a
                href="/order.html"
                className="px-4 py-2 rounded-lg bg-[#2C241E] hover:bg-[#3B3027] text-white text-xs font-semibold whitespace-nowrap transition-colors"
              >
                Order Dekho
              </a>
              <button
                type="button"
                disabled={Boolean(openBillRequest) || billLoading}
                onClick={handleQuickBillMangwao}
                className="btn-sheen px-4 py-2 rounded-lg bg-[#B45309] hover:bg-[#D97706] disabled:bg-[#1B6B4A] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              >
                <ReceiptText className="w-3.5 h-3.5" />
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
          </div>
        </div>
      )}

      {/* Full-Bleed Charcoal Grill Restaurant Hero */}
      <section className="relative bg-[#140F0C] overflow-hidden">
        <div className="relative w-full min-h-[430px] sm:min-h-[500px] lg:min-h-[540px] flex items-end">
          <img
            src={IMAGE_ASSETS.heroGrill}
            alt="Kabab ul Waqar live charcoal seekh kabab grill"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center animate-ken-burns"
          />
          {/* Balanced warm espresso scrim so food shines AND typography stays razor-crisp */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#140F0C] via-[#140F0C]/55 to-[#140F0C]/25" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#140F0C]/80 via-[#140F0C]/35 to-transparent" />

          {/* Subtle rising charcoal embers */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {EMBER_SPARKS.map((sp, i) => (
              <span
                key={i}
                style={{
                  left: sp.left,
                  bottom: sp.bottom,
                  animationDelay: sp.delay,
                  animationDuration: sp.dur,
                }}
                className={`absolute ${sp.size} rounded-full bg-[#FBBF24] animate-ember-drift`}
              />
            ))}
          </div>

          <div className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-16 pb-10 sm:pb-14">
            <div className="max-w-2xl space-y-5 animate-fade-up">
              <p className="text-xs sm:text-sm font-semibold uppercase tracking-[0.16em] text-[#FCD34D]">
                Koile Par Taaza Tayar · Kabab House
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.75rem] font-bold text-white leading-[1.06] tracking-tight [text-wrap:balance]">
                Asli Koile Ke Kabab, Seedha Apki Table Par
              </h1>
              <p className="text-sm sm:text-base text-[#E7E2DB] max-w-xl leading-relaxed">
                Garma garam seekh kabab, toasted Pao Kabab, tandoori naan aur thanda mint raita — table se seedha order karein aur har order par points jeetein.
              </p>

              {/* Top Dual Action Buttons (immediately reachable above the fold) */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#menu-grid"
                  className="btn-sheen px-6 py-3.5 rounded-xl bg-[#B45309] hover:bg-[#D97706] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-lg shadow-black/30 transition-all duration-200 hover:-translate-y-0.5 active:scale-95 whitespace-nowrap"
                >
                  <UtensilsCrossed className="w-4 h-4" />
                  <span>Menu Dekho</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                <a
                  href="#custom-order"
                  className="px-6 py-3.5 rounded-xl bg-white hover:bg-[#FAF8F5] text-[#1A1715] text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-lg shadow-black/25 transition-all duration-200 hover:-translate-y-0.5 active:scale-95 whitespace-nowrap"
                >
                  <span>Apna Order Banao</span>
                </a>
              </div>

              {/* Clean unboxed metadata strip (zero pills) */}
              <div className="pt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[#D6CFC5]">
                <span>Pao Kabab</span>
                <span aria-hidden="true" className="text-[#F59E0B]">·</span>
                <span>Seekh Kabab</span>
                <span aria-hidden="true" className="text-[#F59E0B]">·</span>
                <span>Tandoori Naan</span>
                <span aria-hidden="true" className="text-[#F59E0B]">·</span>
                <span className="text-[#FCD34D] font-medium">1000+ Points par Free Khana</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-12 sm:pt-16 pb-28 space-y-16 sm:space-y-20">
        {/* Live Menu Grid (Photo-first 3-column restaurant showcase) */}
        <section id="menu-grid" aria-labelledby="menu-heading" className="space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 border-b border-[#E7E2DB] pb-5 animate-fade-up">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B45309]">
                Hamara Taaza Menu
              </p>
              <h2
                id="menu-heading"
                className="font-display text-3xl sm:text-4xl font-bold text-[#1A1715] mt-1 tracking-tight"
              >
                Aaj Ka Khaas Menu
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Category filter"
              className="flex items-center gap-1 p-1 bg-[#EFECE6] rounded-xl overflow-x-auto max-w-full"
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
                    className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer ${
                      active
                        ? 'bg-white text-[#1A1715] shadow-xs'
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
            <div className="text-center py-14 bg-white rounded-2xl border border-[#E7E2DB]">
              <p className="text-sm text-[#574F49]">Is category mein abhi koi item nahi hai.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
              {visibleMenu.map((item, idx) => {
                const isDesktopOrphan =
                  visibleMenu.length > 1 &&
                  visibleMenu.length % 3 === 1 &&
                  idx === visibleMenu.length - 1;
                return (
                  <button
                    key={item.id}
                    type="button"
                    style={{ animationDelay: `${Math.min(idx * 65, 390)}ms` }}
                    onClick={() => setSelectedItem(item)}
                    className={`animate-menu-reveal group text-left bg-white border border-[#E7E2DB] rounded-2xl overflow-hidden hover:-translate-y-1.5 hover:shadow-xl hover:border-[#D6B083] transition-all duration-300 ease-out cursor-pointer focus-visible:outline-2 focus-visible:outline-[#B45309] ${
                      isDesktopOrphan
                        ? 'flex flex-col lg:flex-row lg:col-span-3'
                        : 'flex flex-col'
                    }`}
                  >
                    <div
                      className={`bg-[#F1EDE7] overflow-hidden relative shrink-0 ${
                        isDesktopOrphan
                          ? 'aspect-[4/3] w-full lg:w-[38%] lg:aspect-[16/10]'
                          : 'aspect-[4/3] w-full'
                      }`}
                    >
                      <FoodImage
                        src={item.image}
                        alt={item.name}
                        className="w-full h-full group-hover:scale-[1.07] transition-transform duration-500 ease-out"
                      />
                      {!item.available && (
                        <div className="absolute inset-0 bg-[#1A1715]/60 flex items-center justify-center">
                          <span className="text-xs font-semibold uppercase tracking-wider text-white bg-[#1A1715] px-3 py-1.5 rounded-lg">
                            Abhi Khatam
                          </span>
                        </div>
                      )}
                    </div>
                    <div
                      className={`p-5 sm:p-6 flex-1 flex flex-col ${
                        isDesktopOrphan ? 'lg:justify-center lg:p-8' : ''
                      }`}
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#7A6F66]">
                        {item.category}
                        {item.spiceLevel ? ` · ${item.spiceLevel}` : ''}
                      </p>
                      <h3
                        className={`font-display font-bold text-[#1A1715] mt-1.5 group-hover:text-[#B45309] transition-colors ${
                          isDesktopOrphan ? 'text-xl lg:text-3xl' : 'text-xl'
                        }`}
                      >
                        {item.name}
                      </h3>
                      <p
                        className={`text-sm text-[#574F49] mt-1.5 line-clamp-2 leading-relaxed ${
                          isDesktopOrphan ? 'lg:text-base lg:max-w-xl' : 'flex-1'
                        }`}
                      >
                        {item.shortDesc}
                      </p>
                      <div className="mt-5 pt-4 border-t border-[#F1EDE7] flex items-center justify-between gap-2">
                        <span className="font-mono text-lg font-bold text-[#1A1715] tabular-nums">
                          {formatCurrency(item.price)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] group-hover:translate-x-0.5 transition-transform">
                          <Plus className="w-3.5 h-3.5" />
                          <span>{item.available ? 'Order Karo' : 'Unavailable'}</span>
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Live Admin Special Offer OR Atmospheric Restaurant Dining Showcase (NO game button attached) */}
        <section aria-label="Special Offer" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden bg-[#1A1715] text-white shadow-xl">
            <div className="lg:col-span-7 relative min-h-[260px] sm:min-h-[340px] overflow-hidden">
              <FoodImage
                src={activeOffer?.image || IMAGE_ASSETS.storyFeast}
                alt={activeOffer?.title || 'Kabab ul Waqar dining table spread'}
                className="w-full h-full object-cover animate-ken-burns"
              />
            </div>

            <div className="lg:col-span-5 p-7 sm:p-10 flex flex-col justify-center gap-5">
              {activeOffer ? (
                <>
                  <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#FCD34D]">
                    <Flame className="w-4 h-4" />
                    <span>{activeOffer.discountLabel || 'Aaj Ki Khas Offer'}</span>
                  </p>
                  <h2 className="font-display text-3xl sm:text-4xl font-bold leading-tight [text-wrap:balance]">
                    {activeOffer.title}
                  </h2>
                  {activeOffer.description && (
                    <p className="text-sm text-[#D6CFC5] leading-relaxed">
                      {activeOffer.description}
                    </p>
                  )}
                  <div className="flex items-center gap-4 pt-1">
                    {activeOffer.oldPrice && (
                      <span className="font-mono text-sm text-[#A89F96] line-through tabular-nums">
                        {formatCurrency(activeOffer.oldPrice)}
                      </span>
                    )}
                    {activeOffer.price > 0 && (
                      <span className="font-mono text-3xl font-bold text-[#FCD34D] tabular-nums">
                        {formatCurrency(activeOffer.price)}
                      </span>
                    )}
                  </div>
                  {activeOffer.price > 0 && (
                    <button
                      type="button"
                      onClick={() => openOfferOrder(activeOffer)}
                      className="btn-sheen self-start px-6 py-3 rounded-xl bg-[#B45309] hover:bg-[#D97706] text-white text-sm font-semibold cursor-pointer whitespace-nowrap transition-transform active:scale-95"
                    >
                      Offer Order Karo
                    </button>
                  )}
                </>
              ) : (
                <>
                  <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#FCD34D]">
                    <Flame className="w-4 h-4" />
                    <span>Kabab ul Waqar</span>
                  </p>
                  <h2 className="font-display text-3xl sm:text-4xl font-bold leading-tight [text-wrap:balance]">
                    Garam Koila, Asli Masala, Har Bite Yaadgar
                  </h2>
                  <p className="text-sm text-[#D6CFC5] leading-relaxed">
                    Doston aur family ke sath baith kar taaza seekh kabab, buttered naan aur pudina raita ka lutf uthayein. Apna table order seedha yahan se bhejein — aur 1000+ points par free items hasil karein.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <a
                      href="#custom-order"
                      className="btn-sheen px-5 py-3 rounded-xl bg-[#B45309] hover:bg-[#D97706] text-white text-sm font-semibold whitespace-nowrap transition-colors"
                    >
                      Table Order Bhejo
                    </a>
                    <a
                      href="/reward.html"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#FCD34D] hover:text-white transition-colors"
                    >
                      <Gift className="w-4 h-4" />
                      <span>Free Inamat Dekho</span>
                    </a>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Secondary Admin Offers (if more than 1 offer is posted in Firebase /offers) */}
          {offers.length > 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {offers.slice(1).map((offer, i) => (
                <article
                  key={offer.id}
                  style={{ animationDelay: `${100 + i * 70}ms` }}
                  className="animate-fade-up bg-white border border-[#E7E2DB] rounded-2xl p-4 flex items-center gap-4 hover:-translate-y-0.5 hover:shadow-md transition-all"
                >
                  <div className="w-24 h-20 rounded-xl overflow-hidden shrink-0 bg-[#F1EDE7]">
                    <FoodImage src={offer.image} alt={offer.title} className="w-full h-full" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#B45309]">
                      {offer.discountLabel || 'Special Offer'}
                    </p>
                    <h3 className="font-display text-lg font-bold text-[#1A1715] truncate">
                      {offer.title}
                    </h3>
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
            </div>
          )}
        </section>

        {/* Custom Order Builder */}
        <div className="animate-fade-up">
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

        {/* Dedicated Game Zone Showcase — 8 Ball Pool Club */}
        <section aria-labelledby="game-zone-heading" className="space-y-5">
          <div className="rounded-3xl bg-gradient-to-br from-[#0F3326] via-[#13261F] to-[#0B110F] text-white border border-[#C89246]/35 p-6 sm:p-10 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="space-y-4 max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#FDE68A] flex items-center gap-2">
                <Gamepad2 className="w-4 h-4" />
                <span>Offline Bots · Online 1v1, 2v2 &amp; 4 Dost</span>
              </p>
              <h2
                id="game-zone-heading"
                className="font-display text-3xl sm:text-5xl font-bold leading-tight [text-wrap:balance]"
              >
                8 Ball Pool Club
              </h2>
              <p className="text-sm sm:text-base text-[#D1E7DC] leading-relaxed">
                Play Store jaisa smooth 8 Ball Pool — <strong>offline bots</strong> ya <strong>4 doston ke sath online</strong> khelo! Level barhao, coins kamao, aur Shop se naye <strong>Cues, Tables aur Chalks</strong> khareedo. Online jeetne par <strong>+2 Loyalty Points</strong> bhi!
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="/game.html?autostart=1"
                  className="btn-sheen px-5 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#111827] text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                >
                  <span>Offline Khelo</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                <a
                  href="/game.html?tab=online&mode=4p"
                  className="px-5 py-3 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#052E16] text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                >
                  <span>4 Dost Online</span>
                </a>
                <a
                  href="/game.html?tab=shop"
                  className="px-5 py-3 rounded-xl border border-[#FCD34D]/60 text-[#FEF3C7] hover:bg-white/10 text-sm font-bold whitespace-nowrap transition-colors"
                >
                  <span>Pool Shop</span>
                </a>
              </div>
            </div>

            {/* Clean Stylized Miniature Pool Table Emblem */}
            <div
              aria-hidden="true"
              className="w-full lg:w-[360px] shrink-0 rounded-2xl bg-[#3F2314] p-3 border-2 border-[#C89246]/70 shadow-2xl"
            >
              <div
                style={{
                  background: 'radial-gradient(circle at center, #15803D 0%, #0A4D28 100%)',
                }}
                className="aspect-[16/9] rounded-lg relative overflow-hidden flex items-center justify-center border border-black/40"
              >
                <div className="w-3 h-3 rounded-full bg-black absolute top-0 left-0 -translate-x-1/3 -translate-y-1/3" />
                <div className="w-3 h-3 rounded-full bg-black absolute top-0 right-0 translate-x-1/3 -translate-y-1/3" />
                <div className="w-3 h-3 rounded-full bg-black absolute bottom-0 left-0 -translate-x-1/3 translate-y-1/3" />
                <div className="w-3 h-3 rounded-full bg-black absolute bottom-0 right-0 translate-x-1/3 translate-y-1/3" />

                <div className="flex items-center gap-6">
                  <div className="w-8 h-8 rounded-full bg-[#FAF8F2] shadow-lg ring-1 ring-black/20" />
                  <div className="w-12 h-12 rounded-full bg-[#111827] shadow-xl flex items-center justify-center ring-2 ring-[#FDE68A]/40">
                    <span className="w-6 h-6 rounded-full bg-white text-[#111827] font-mono text-sm font-bold flex items-center justify-center">
                      8
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <span className="w-6 h-6 rounded-full bg-[#FACC15] shadow" />
                    <span className="w-6 h-6 rounded-full bg-[#DC2626] shadow" />
                    <span className="w-6 h-6 rounded-full bg-[#2563EB] shadow" />
                    <span className="w-6 h-6 rounded-full bg-[#EA580C] shadow" />
                  </div>
                </div>
              </div>
              <div className="mt-2.5 flex items-center justify-between text-[11px] font-semibold text-[#FDE68A] px-1">
                <span>6 Pro Cues · 5 Tables · 4 Chalks</span>
                <span className="text-[#6EE7B7]">Levels &amp; Coins</span>
              </div>
            </div>
          </div>
        </section>

        {/* Clean Bill & Orders Shortcut */}
        <section className="bg-white border border-[#E7E2DB] rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#B45309]">
              Order &amp; Billing
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1A1715]">
              Apka Order aur Bill Dekhein
            </h2>
            <p className="text-sm text-[#574F49]">
              Saare save kiye huay orders, status aur ek click mein Bill Mangwao option.
            </p>
          </div>
          <a
            href="/order.html"
            className="px-6 py-3 rounded-xl bg-[#1A1715] hover:bg-[#B45309] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <ReceiptText className="w-4 h-4" />
            <span>Apka Order Kholo</span>
          </a>
        </section>
      </main>

      <footer className="max-w-6xl w-full mx-auto px-4 sm:px-6 pb-24 pt-6 border-t border-[#E7E2DB] flex flex-wrap items-center justify-between gap-4 text-xs text-[#6A6159]">
        <span>&copy; {new Date().getFullYear()} Kabab ul Waqar</span>
        <div className="flex items-center gap-5">
          <a href="/order.html" className="hover:text-[#1A1715]">Apka Order</a>
          <a href="/game.html" className="hover:text-[#1A1715]">Games</a>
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
