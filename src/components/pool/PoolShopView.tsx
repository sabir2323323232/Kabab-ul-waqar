import React, { useState } from 'react';
import { Check, Coins, Lock, ShoppingBag, Sparkles } from 'lucide-react';
import { PoolCueDef, PoolProfile, PoolTableDef } from '../../types/models';
import {
  applyPoolPurchase,
  computeLevelFromTotalXp,
  POOL_CHALKS,
  POOL_CUES,
  POOL_TABLES,
  ShopCategory,
} from '../../game/poolCatalog';
import { poolAudio } from '../../game/poolAudio';

interface PoolShopViewProps {
  profile: PoolProfile;
  onUpdateProfile: (next: PoolProfile) => void;
}

export function PoolShopView({ profile, onUpdateProfile }: PoolShopViewProps) {
  const [tab, setTab] = useState<ShopCategory>('cues');
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const lvInfo = computeLevelFromTotalXp(profile.xp);

  function showNotice(text: string, tone: 'ok' | 'err') {
    setNotice({ text, tone });
    window.setTimeout(() => setNotice((n) => (n?.text === text ? null : n)), 3200);
  }

  function handleBuy(category: ShopCategory, itemId: string) {
    const res = applyPoolPurchase(profile, category, itemId);
    if (!res.ok) {
      poolAudio.foulTone();
      showNotice(res.error || 'Khareedari nahi ho saki.', 'err');
      return;
    }
    poolAudio.coinBuy();
    onUpdateProfile(res.profile);
    showNotice('Mubarak! Naya item unlock aur equip ho gaya.', 'ok');
  }

  function handleEquip(category: ShopCategory, itemId: string) {
    const next: PoolProfile = {
      ...profile,
      equippedCueId: category === 'cues' ? itemId : profile.equippedCueId,
      equippedTableId: category === 'tables' ? itemId : profile.equippedTableId,
      equippedChalkId: category === 'chalks' ? itemId : profile.equippedChalkId,
    };
    poolAudio.ballClack(450);
    onUpdateProfile(next);
    showNotice('Equip ho gaya! Agle match mein nazar aayega.', 'ok');
  }

  return (
    <div className="space-y-5">
      {/* Header + Balance + Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-2">
            <ShoppingBag className="w-6 h-6 text-[#F59E0B]" />
            <span>Pool Shop</span>
          </h2>
          <p className="text-xs sm:text-sm text-[#CBD5E1] mt-0.5">
            Coins se naye Cues, Tables aur Chalks khareedo — poori game customize karo!
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <div className="px-4 py-2 rounded-xl bg-[#1A2421] border border-[#F59E0B]/40 flex items-center gap-2">
            <Coins className="w-4 h-4 text-[#FBBF24]" />
            <span className="font-mono text-base font-bold text-[#FDE68A] tabular-nums">
              {profile.coins.toLocaleString()}
            </span>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#141D1A] rounded-xl border border-white/10">
            {([
              ['cues', 'Cues'],
              ['tables', 'Tables'],
              ['chalks', 'Chalks'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  tab === key
                    ? 'bg-[#F59E0B] text-[#111827]'
                    : 'text-[#CBD5E1] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border ${
            notice.tone === 'ok'
              ? 'bg-[#064E3B] border-[#10B981]/50 text-[#D1FAE5]'
              : 'bg-[#7F1D1D] border-[#F87171]/50 text-[#FEE2E2]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Cues Grid */}
      {tab === 'cues' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {POOL_CUES.map((cue) => {
            const owned = profile.ownedCues.includes(cue.id);
            const equipped = profile.equippedCueId === cue.id;
            const lockedLevel = lvInfo.level < cue.minLevel && !owned;
            return (
              <article
                key={cue.id}
                className={`rounded-2xl p-4 flex flex-col justify-between gap-4 border transition-colors ${
                  equipped
                    ? 'bg-[#123528] border-[#10B981]'
                    : 'bg-[#141D1A] border-white/10 hover:border-white/25'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-[#FDE68A]">{cue.tier}</span>
                    <span className="text-[#94A3B8]">
                      {cue.minLevel > 1 ? `Level ${cue.minLevel}+` : 'All Levels'}
                    </span>
                  </div>

                  {/* Cue Stick Vector Preview */}
                  <div className="h-14 rounded-xl bg-[#0A100E] border border-white/10 flex items-center justify-center px-4">
                    <CuePreviewSvg cue={cue} />
                  </div>

                  <div>
                    <h3 className="font-display text-lg font-bold text-white">{cue.name}</h3>
                    <p className="text-xs text-[#CBD5E1] mt-0.5 leading-snug">{cue.description}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[11px]">
                    <StatBar label="Force" value={cue.stats.force} color="#F59E0B" />
                    <StatBar label="Aim" value={cue.stats.aim} color="#34D399" />
                    <StatBar label="Spin" value={cue.stats.spin} color="#38BDF8" />
                    <StatBar label="Time" value={cue.stats.time} color="#F472B6" />
                  </div>
                </div>

                {equipped ? (
                  <div className="h-10 rounded-xl bg-[#059669]/25 border border-[#10B981]/60 text-[#A7F3D0] text-xs font-bold flex items-center justify-center gap-1.5">
                    <Check className="w-4 h-4" />
                    <span>Equipped</span>
                  </div>
                ) : owned ? (
                  <button
                    type="button"
                    onClick={() => handleEquip('cues', cue.id)}
                    className="h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    Equip Karo
                  </button>
                ) : lockedLevel ? (
                  <div className="h-10 rounded-xl bg-white/5 border border-white/10 text-[#94A3B8] text-xs font-bold flex items-center justify-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Level {cue.minLevel} Chahiye</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleBuy('cues', cue.id)}
                    className="h-10 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#111827] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Coins className="w-3.5 h-3.5" />
                    <span>Khareedo · {cue.price.toLocaleString()}</span>
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Tables Grid */}
      {tab === 'tables' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {POOL_TABLES.map((tbl) => {
            const owned = profile.ownedTables.includes(tbl.id);
            const equipped = profile.equippedTableId === tbl.id;
            const lockedLevel = lvInfo.level < tbl.minLevel && !owned;
            return (
              <article
                key={tbl.id}
                className={`rounded-2xl p-4 flex flex-col justify-between gap-4 border transition-colors ${
                  equipped
                    ? 'bg-[#123528] border-[#10B981]'
                    : 'bg-[#141D1A] border-white/10 hover:border-white/25'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-[#FDE68A]">{tbl.tier}</span>
                    <span className="text-[#94A3B8]">
                      {tbl.minLevel > 1 ? `Level ${tbl.minLevel}+` : 'All Levels'}
                    </span>
                  </div>

                  <TableSwatchPreview table={tbl} />

                  <div>
                    <h3 className="font-display text-lg font-bold text-white">{tbl.name}</h3>
                    <p className="text-xs text-[#CBD5E1] mt-0.5 leading-snug">{tbl.description}</p>
                  </div>
                </div>

                {equipped ? (
                  <div className="h-10 rounded-xl bg-[#059669]/25 border border-[#10B981]/60 text-[#A7F3D0] text-xs font-bold flex items-center justify-center gap-1.5">
                    <Check className="w-4 h-4" />
                    <span>Active Table</span>
                  </div>
                ) : owned ? (
                  <button
                    type="button"
                    onClick={() => handleEquip('tables', tbl.id)}
                    className="h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    Table Lagao
                  </button>
                ) : lockedLevel ? (
                  <div className="h-10 rounded-xl bg-white/5 border border-white/10 text-[#94A3B8] text-xs font-bold flex items-center justify-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Level {tbl.minLevel} Chahiye</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleBuy('tables', tbl.id)}
                    className="h-10 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#111827] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Coins className="w-3.5 h-3.5" />
                    <span>Khareedo · {tbl.price.toLocaleString()}</span>
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Chalks Grid */}
      {tab === 'chalks' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {POOL_CHALKS.map((ch) => {
            const owned = profile.ownedChalks.includes(ch.id);
            const equipped = profile.equippedChalkId === ch.id;
            const lockedLevel = lvInfo.level < ch.minLevel && !owned;
            return (
              <article
                key={ch.id}
                className={`rounded-2xl p-4 flex flex-col justify-between gap-4 border transition-colors ${
                  equipped
                    ? 'bg-[#123528] border-[#10B981]'
                    : 'bg-[#141D1A] border-white/10 hover:border-white/25'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-[#FDE68A]">{ch.tier}</span>
                    <span className="text-[#94A3B8]">Lv {ch.minLevel}+</span>
                  </div>

                  <div className="h-16 rounded-xl bg-[#0A100E] border border-white/10 flex items-center justify-center">
                    <div
                      style={{ backgroundColor: ch.color, boxShadow: `0 8px 20px -6px ${ch.glowColor}` }}
                      className="w-11 h-11 rounded-lg border-2 border-white/30 flex items-center justify-center"
                    >
                      <Sparkles className="w-5 h-5 text-white/85" />
                    </div>
                  </div>

                  <div>
                    <h3 className="font-display text-base font-bold text-white">{ch.name}</h3>
                    <p className="text-xs text-[#CBD5E1] mt-0.5 leading-snug">{ch.description}</p>
                  </div>
                </div>

                {equipped ? (
                  <div className="h-10 rounded-xl bg-[#059669]/25 border border-[#10B981]/60 text-[#A7F3D0] text-xs font-bold flex items-center justify-center gap-1.5">
                    <Check className="w-4 h-4" />
                    <span>Equipped</span>
                  </div>
                ) : owned ? (
                  <button
                    type="button"
                    onClick={() => handleEquip('chalks', ch.id)}
                    className="h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    Equip Karo
                  </button>
                ) : lockedLevel ? (
                  <div className="h-10 rounded-xl bg-white/5 border border-white/10 text-[#94A3B8] text-xs font-bold flex items-center justify-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Lv {ch.minLevel} Chahiye</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleBuy('chalks', ch.id)}
                    className="h-10 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#111827] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Coins className="w-3.5 h-3.5" />
                    <span>{ch.price.toLocaleString()}</span>
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function CuePreviewSvg({ cue }: { cue: PoolCueDef }) {
  return (
    <svg viewBox="0 0 260 24" className="w-full h-6" aria-hidden="true">
      <rect x="4" y="9" width="7" height="6" rx="2" fill={cue.tipColor} />
      <rect x="11" y="9" width="9" height="6" fill={cue.ringColor} />
      <polygon points="20,9 128,7.5 128,16.5 20,15" fill={cue.shaftColor} />
      <rect x="128" y="7" width="8" height="10" fill={cue.accentColor} />
      <polygon points="136,7.5 256,5.2 256,18.8 136,16.5" fill={cue.buttColor} />
      <rect x="176" y="6.8" width="7" height="10.4" fill={cue.accentColor} />
      <rect x="228" y="5.8" width="10" height="12.4" fill={cue.accentColor} />
    </svg>
  );
}

function TableSwatchPreview({ table }: { table: PoolTableDef }) {
  return (
    <div
      style={{ backgroundColor: table.railOuter, borderColor: table.trimGold }}
      className="h-24 rounded-xl p-2 border-2 flex items-center justify-center shadow-inner"
    >
      <div
        style={{
          background: `radial-gradient(circle at center, ${table.feltCenter}, ${table.feltEdge})`,
        }}
        className="w-full h-full rounded-md relative overflow-hidden flex items-center justify-center"
      >
        <div className="flex items-center gap-1.5">
          <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
          <span className="w-4 h-4 rounded-full bg-[#111827] text-white text-[8px] font-bold flex items-center justify-center shadow-sm">
            8
          </span>
          <span className="w-4 h-4 rounded-full bg-[#FACC15] shadow-sm" />
          <span className="w-4 h-4 rounded-full bg-[#DC2626] shadow-sm" />
        </div>
      </div>
    </div>
  );
}

function StatBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[#CBD5E1]">
        <span>{label}</span>
        <span className="font-mono font-bold tabular-nums">{value}/10</span>
      </div>
      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
        <div
          style={{ width: `${value * 10}%`, backgroundColor: color }}
          className="h-full rounded-full"
        />
      </div>
    </div>
  );
}
