import React, { useState, useEffect, useMemo } from 'react';
import { ReceiptText, CheckCircle2, Printer, Clock, ChefHat, Utensils } from 'lucide-react';
import { TopBar } from '../components/TopBar';
import { BottomNav } from '../components/BottomNav';
import { RegisterModal } from '../components/RegisterModal';
import {
  getOrCreateCustomerId,
  getSavedProfile,
  requestCustomerBill,
  subscribeBills,
  subscribeCurrentCustomer,
  subscribeOrders,
} from '../services/realtimeStore';
import { BillRequest, CustomerProfile, Order } from '../types/models';
import {
  calculateOrdersTotal,
  formatCurrency,
  formatOrderTime,
  getStatusLabel,
  mergeOrderItems,
} from '../utils/orderMath';

function OrderStepBadge({ status }: { status: Order['status'] }) {
  const styles: Record<Order['status'], { cls: string; Icon: React.FC<{ className?: string }> }> = {
    pending: { cls: 'text-[#92400E] bg-[#FEF3C7]', Icon: Clock },
    preparing: { cls: 'text-[#B45309] bg-[#FFEDD5]', Icon: ChefHat },
    ready: { cls: 'text-[#1B6B4A] bg-[#E8F4EE]', Icon: CheckCircle2 },
    served: { cls: 'text-[#574F49] bg-[#F1EDE7]', Icon: Utensils },
  };
  const { cls, Icon } = styles[status];
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold ${cls}`}>
      <Icon className="w-3.5 h-3.5" />
      <span>{getStatusLabel(status)}</span>
    </span>
  );
}

export function OrderPage() {
  const [customerId, setCustomerId] = useState(() => getOrCreateCustomerId());
  const [profile, setProfile] = useState<CustomerProfile | null>(() => getSavedProfile());
  const [orders, setOrders] = useState<Order[]>([]);
  const [bills, setBills] = useState<BillRequest[]>([]);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [requestingBill, setRequestingBill] = useState(false);
  const [billNotice, setBillNotice] = useState<string | null>(null);

  useEffect(() => {
    const u1 = subscribeOrders((list) => setOrders(list));
    const u2 = subscribeBills((list) => setBills(list));
    const u3 = subscribeCurrentCustomer(customerId, (p) => {
      if (p) setProfile(p);
    });
    return () => {
      u1();
      u2();
      u3();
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

  const paidIds = useMemo(
    () => new Set(myBills.filter((b) => b.status === 'paid').flatMap((b) => b.orderIds || [])),
    [myBills]
  );

  const unpaidOrders = useMemo(
    () => myOrders.filter((o) => !paidIds.has(o.id)),
    [myOrders, paidIds]
  );

  const latestBill = myBills[0] || null;
  const openBillRequest = myBills.find((b) => b.status !== 'paid') || null;
  const totalBill = calculateOrdersTotal(unpaidOrders);
  const mergedItems = mergeOrderItems(unpaidOrders);
  const customNotes = unpaidOrders.map((o) => o.customNote).filter((n) => n && n.trim().length > 0);
  const tableDisplay = unpaidOrders[0]?.tableName || profile?.preferredTable || 'Table';
  const nameDisplay = profile?.name || unpaidOrders[0]?.customerName || 'Guest';

  async function handleRequestBill() {
    if (unpaidOrders.length === 0) return;
    setRequestingBill(true);
    try {
      await requestCustomerBill({
        customerId: profile?.id || customerId,
        customerName: nameDisplay,
        tableName: tableDisplay,
        orderIds: unpaidOrders.map((o) => o.id),
        itemsSummary: mergedItems,
        customNotes,
        totalAmount: totalBill,
      });
      setBillNotice(
        `Apka Bill (${formatCurrency(totalBill)}) tamam items, name (${nameDisplay}) aur ${tableDisplay} ke sath bhej diya gaya hai.`
      );
    } finally {
      setRequestingBill(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#1A1715]">
      <TopBar
        activePage="order"
        profile={profile}
        onOpenRegister={() => setRegisterOpen(true)}
        orderCount={unpaidOrders.length}
      />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-24 space-y-7">
        {/* TOP BILL MANGWAO DASHBOARD CARD */}
        {unpaidOrders.length > 0 && (
          <section className="bg-[#1A1715] text-white rounded-2xl p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <p className="text-xs text-[#FCD34D] font-medium">
                {nameDisplay} · {tableDisplay}
              </p>
              <p className="font-display text-3xl sm:text-4xl font-bold tabular-nums mt-1">
                {formatCurrency(totalBill)}
              </p>
              <p className="text-xs text-[#D6CFC5] mt-1.5">
                {openBillRequest
                  ? openBillRequest.status === 'sent'
                    ? 'Bill tayar ho kar neeche aa gaya hai!'
                    : 'Bill request bhej di gayi hai — apke order aur payment ki details chali gayi hain.'
                  : `${unpaidOrders.length} order Firebase mein save hain — click kar ke Bill Mangwao bhej dein.`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {!openBillRequest ? (
                <button
                  type="button"
                  onClick={handleRequestBill}
                  disabled={requestingBill}
                  className="px-6 py-3.5 rounded-xl bg-[#B45309] hover:bg-[#D97706] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ReceiptText className="w-4 h-4" />
                  <span>{requestingBill ? 'Bhej Rahe...' : 'Bill Mangwao'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-5 py-3 rounded-xl bg-white text-[#1A1715] hover:bg-[#FAF8F5] text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-4 h-4" />
                  <span>Bill Print Karo</span>
                </button>
              )}
            </div>
          </section>
        )}

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#B45309]">Hamesha Firebase Mein Save</p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1A1715] mt-1">
              Apka Order aur Bill
            </h1>
          </div>
          <a
            href="/index.html#menu-grid"
            className="text-sm font-semibold text-[#B45309] hover:underline underline-offset-4 whitespace-nowrap"
          >
            + Aur Cheezein Add Karein
          </a>
        </div>

        {billNotice && (
          <div
            role="status"
            className="bg-[#E8F4EE] border border-[#BBDEC9] text-[#1B6B4A] px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{billNotice}</span>
          </div>
        )}

        {/* Latest Bill Summary Receipt */}
        {latestBill && (
          <section className="bg-white border border-[#E7E2DB] rounded-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-[#F1EDE7] pb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-[#1A1715]">
                  Kabab ul Waqar — Bill Summary
                </h2>
                <p className="text-xs text-[#6A6159] mt-0.5">
                  {latestBill.customerName} · {latestBill.tableName} · Waqt:{' '}
                  {formatOrderTime(latestBill.requestedAt)}
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap ${
                  latestBill.status === 'paid'
                    ? 'bg-[#E8F4EE] text-[#1B6B4A]'
                    : latestBill.status === 'sent'
                    ? 'bg-[#FEF3C7] text-[#92400E]'
                    : 'bg-[#F1EDE7] text-[#574F49]'
                }`}
              >
                {latestBill.status === 'paid'
                  ? 'Paid — Shukriya'
                  : latestBill.status === 'sent'
                  ? 'Bill Aa Gaya'
                  : 'Bill Mangwaya Hai'}
              </span>
            </div>

            <div className="space-y-2 text-sm">
              {latestBill.itemsSummary?.map((item, i) => (
                <div key={`${item.name}-${i}`} className="flex items-center justify-between">
                  <span className="text-[#1A1715]">
                    {item.quantity}x {item.name}
                  </span>
                  <span className="font-mono text-[#574F49] tabular-nums">
                    {formatCurrency(item.price * item.quantity)}
                  </span>
                </div>
              ))}
              {latestBill.customNotes?.map((note, i) => (
                <p key={i} className="text-xs text-[#6A6159] italic pt-1">
                  Hidayat: {note}
                </p>
              ))}
            </div>

            {latestBill.adminMessage && (
              <p className="text-sm text-[#1B6B4A] bg-[#E8F4EE] px-3.5 py-2.5 rounded-lg">
                Paigham: {latestBill.adminMessage}
              </p>
            )}

            <div className="pt-3 border-t border-[#E7E2DB] flex items-center justify-between font-semibold">
              <span>Kul Bill</span>
              <span className="font-mono text-lg tabular-nums">{formatCurrency(latestBill.totalAmount)}</span>
            </div>
          </section>
        )}

        {/* Permanent Orders List */}
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-[#1A1715]">Tamam Save Orders</h2>

          {myOrders.length === 0 ? (
            <div className="bg-white border border-[#E7E2DB] rounded-2xl p-10 text-center space-y-4">
              <ReceiptText className="w-10 h-10 text-[#B45309] mx-auto opacity-80" />
              <div>
                <h3 className="font-display text-xl font-bold text-[#1A1715]">Abhi koi order nahi hai</h3>
                <p className="text-sm text-[#574F49] mt-1">
                  Home menu se Pao Kabab, 50/100 wala Kabab, Raita ya Pepsi apni table par order karein.
                </p>
              </div>
              <a
                href="/index.html"
                className="inline-flex items-center px-5 py-2.5 rounded-xl bg-[#B45309] hover:bg-[#92400E] text-white text-sm font-semibold transition-colors"
              >
                Menu Dekho
              </a>
            </div>
          ) : (
            <div className="space-y-4">
              {myOrders.map((order) => (
                <article
                  key={order.id}
                  className="bg-white border border-[#E7E2DB] rounded-2xl p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#1A1715]">
                        {order.tableName} · {order.customerName}
                      </p>
                      <p className="text-xs text-[#6A6159] mt-0.5 tabular-nums">
                        {formatOrderTime(order.createdAt)} · Order #{order.id.slice(-5).toUpperCase()}
                      </p>
                    </div>
                    <OrderStepBadge status={order.status} />
                  </div>

                  {order.items && order.items.length > 0 && (
                    <ul className="divide-y divide-[#F5F2ED] text-sm">
                      {order.items.map((item, idx) => (
                        <li key={idx} className="py-1.5 flex items-center justify-between gap-4">
                          <span>
                            {item.quantity}x {item.name}
                          </span>
                          <span className="font-mono text-[#574F49] tabular-nums">
                            {formatCurrency(item.price * item.quantity)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {order.customNote && (
                    <p className="text-xs text-[#574F49] bg-[#FAF8F5] px-3 py-2 rounded-lg">
                      Custom Request: {order.customNote}
                    </p>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-[#F1EDE7] text-sm font-semibold">
                    <span>Order Ki Qeemat</span>
                    <span className="font-mono text-[#B45309] tabular-nums">
                      {order.totalAmount > 0 ? formatCurrency(order.totalAmount) : 'Custom order'}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      <BottomNav activePage="order" orderCount={unpaidOrders.length} />

      <RegisterModal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        onSuccess={(saved) => {
          setProfile(saved);
          setCustomerId(saved.id);
          setRegisterOpen(false);
        }}
      />
    </div>
  );
}
