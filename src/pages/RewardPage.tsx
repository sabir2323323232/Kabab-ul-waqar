import React, { useState, useEffect, useMemo } from 'react';
import { Car, CheckCircle2, Ticket } from 'lucide-react';
import { TopBar } from '../components/TopBar';
import { BottomNav } from '../components/BottomNav';
import { FoodImage } from '../components/FoodImage';
import { RegisterModal } from '../components/RegisterModal';
import { REWARD_VOUCHERS } from '../data/seedMenu';
import {
  getOrCreateCustomerId,
  getSavedProfile,
  redeemRewardVoucher,
  subscribeCurrentCustomer,
  subscribeOrders,
  subscribeRedemptions,
} from '../services/realtimeStore';
import { CustomerProfile, Order, Redemption, RewardVoucher } from '../types/models';
import { canRedeemVoucher, REGISTER_BONUS_POINTS } from '../utils/orderMath';

export function RewardPage() {
  const [customerId, setCustomerId] = useState(() => getOrCreateCustomerId());
  const [profile, setProfile] = useState<CustomerProfile | null>(() => getSavedProfile());
  const [orders, setOrders] = useState<Order[]>([]);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);

  useEffect(() => {
    const u1 = subscribeCurrentCustomer(customerId, (p) => {
      if (p) setProfile(p);
    });
    const u2 = subscribeOrders(setOrders);
    const u3 = subscribeRedemptions(setRedemptions);
    return () => {
      u1();
      u2();
      u3();
    };
  }, [customerId]);

  const points = profile?.points ?? 0;
  const myActiveOrders = useMemo(
    () => orders.filter((o) => o.customerId === customerId && o.status !== 'served').length,
    [orders, customerId]
  );
  const myRedemptions = useMemo(
    () =>
      redemptions.filter(
        (r) => r.customerId === customerId || (profile && r.customerId === profile.id)
      ),
    [redemptions, customerId, profile]
  );

  async function handleRedeem(voucher: RewardVoucher) {
    if (!profile) {
      setRegisterOpen(true);
      return;
    }
    if (!canRedeemVoucher(points, voucher.pointsCost)) return;

    setRedeemingId(voucher.id);
    try {
      const { redemption } = await redeemRewardVoucher({
        customerId: profile.id,
        customerName: profile.name,
        voucherId: voucher.id,
        voucherTitle: voucher.title,
        pointsCost: voucher.pointsCost,
      });
      setNotice(`"${voucher.title}" mil gaya! Counter par yeh code dikhayein: ${redemption.couponCode}`);
    } finally {
      setRedeemingId(null);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#1A1715]">
      <TopBar
        activePage="reward"
        profile={profile}
        onOpenRegister={() => setRegisterOpen(true)}
        orderCount={myActiveOrders}
      />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-8 pb-24 space-y-10">
        {/* Points Banner */}
        <section className="bg-[#1A1715] text-white rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div>
            <p className="text-xs font-semibold text-[#FCD34D]">Kabab ul Waqar Inamat Club</p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1">
              {profile ? `${profile.name} Ke Points` : 'Inamat aur Points'}
            </h1>
            <p className="text-sm text-[#D6CFC5] mt-2 max-w-md">
              Inamat 1000 points se shuru hote hain! Order karein ya 4-player online Car Race jeetein (har jeet par +1 point).
            </p>
          </div>
          <div className="text-left sm:text-right shrink-0">
            <p className="text-xs text-[#D6CFC5]">Apka Balance</p>
            <p className="font-mono text-4xl font-bold text-[#FCD34D] tabular-nums mt-0.5">
              {points} <span className="text-base font-sans font-medium text-white">pts</span>
            </p>
            {!profile && (
              <button
                type="button"
                onClick={() => setRegisterOpen(true)}
                className="mt-3 px-4 py-2 rounded-lg bg-[#B45309] hover:bg-[#D97706] text-white text-xs font-semibold cursor-pointer"
              >
                Register (+{REGISTER_BONUS_POINTS} pts)
              </button>
            )}
          </div>
        </section>

        {notice && (
          <div
            role="status"
            className="bg-[#E8F4EE] border border-[#BBDEC9] text-[#1B6B4A] px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {/* Redeemable Vouchers (Starting from 1000 points) */}
        <section className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#1A1715]">1000+ Points Se Free Items</h2>
              <p className="text-xs text-[#6A6159] mt-0.5">
                Raita Free 1000 points se shuru hota hai.
              </p>
            </div>
            <a
              href="/game.html"
              className="text-sm font-semibold text-[#B45309] hover:underline underline-offset-4 inline-flex items-center gap-1.5"
            >
              <Car className="w-4 h-4" />
              <span>Car Race Khel Kar Points Jeetein</span>
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {REWARD_VOUCHERS.map((voucher) => {
              const unlocked = canRedeemVoucher(points, voucher.pointsCost);
              const remaining = Math.max(0, voucher.pointsCost - points);
              return (
                <article
                  key={voucher.id}
                  className="bg-white border border-[#E7E2DB] rounded-2xl overflow-hidden flex flex-col"
                >
                  <div className="aspect-[4/3] bg-[#F1EDE7]">
                    <FoodImage src={voucher.image} alt={voucher.title} className="w-full h-full" />
                  </div>
                  <div className="p-5 flex-1 flex flex-col">
                    <p className="text-xs text-[#6A6159]">{voucher.discountLabel}</p>
                    <h3 className="font-display text-lg font-bold text-[#1A1715] mt-1">
                      {voucher.title}
                    </h3>
                    <p className="text-xs text-[#574F49] mt-1.5 flex-1">{voucher.description}</p>
                    <div className="mt-4 pt-3 border-t border-[#F1EDE7] flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold text-[#B45309] tabular-nums">
                        {voucher.pointsCost} pts
                      </span>
                      <button
                        type="button"
                        disabled={!unlocked || redeemingId === voucher.id}
                        onClick={() => handleRedeem(voucher)}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#1A1715] hover:bg-[#322C27] text-white disabled:bg-[#EAE4DC] disabled:text-[#7A7067] cursor-pointer disabled:cursor-not-allowed transition-colors"
                      >
                        {redeemingId === voucher.id
                          ? 'Wait...'
                          : unlocked
                          ? 'Free Hasil Karein'
                          : `${remaining} pts aur`}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Active Coupons */}
        <section className="bg-white border border-[#E7E2DB] rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Ticket className="w-5 h-5 text-[#B45309]" />
            <h2 className="font-display text-xl font-bold text-[#1A1715]">Apke Free Coupons</h2>
          </div>

          {myRedemptions.length === 0 ? (
            <p className="text-sm text-[#574F49] py-2">
              Abhi koi coupon nahi liya. 1000 points pure hone par Raita ya kabab free hasil karein.
            </p>
          ) : (
            <div className="divide-y divide-[#F1EDE7]">
              {myRedemptions.map((r) => (
                <div key={r.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[#1A1715]">{r.voucherTitle}</p>
                    <p className="font-mono text-xs text-[#B45309] font-semibold mt-0.5">
                      {r.couponCode}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold px-2.5 py-1 rounded-md ${
                      r.status === 'active'
                        ? 'bg-[#E8F4EE] text-[#1B6B4A]'
                        : 'bg-[#F1EDE7] text-[#6A6159]'
                    }`}
                  >
                    {r.status === 'active' ? 'Counter Pe Dikhayein' : 'Use Ho Gaya'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <BottomNav activePage="reward" orderCount={myActiveOrders} />

      <RegisterModal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        onSuccess={(saved, mode) => {
          setProfile(saved);
          setCustomerId(saved.id);
          setRegisterOpen(false);
          setNotice(
            mode === 'register'
              ? `Khush Aamdeed, ${saved.name}! Apko ${REGISTER_BONUS_POINTS} welcome points mile.`
              : `Wapas Khush Aamdeed, ${saved.name}!`
          );
        }}
      />
    </div>
  );
}
