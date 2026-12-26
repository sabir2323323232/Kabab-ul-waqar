import React, { useState, useEffect } from 'react';
import { Minus, Plus, Send } from 'lucide-react';
import { CustomerProfile, MenuItem, Order, OrderItem } from '../types/models';
import { TABLE_OPTIONS } from '../data/seedMenu';
import { calculateItemsTotal, formatCurrency, validateOrderIdentity } from '../utils/orderMath';
import { getOrCreateCustomerId, getSavedTable, placeOrder } from '../services/realtimeStore';

interface CustomOrderBuilderProps {
  menu: MenuItem[];
  profile: CustomerProfile | null;
  onOrderPlaced: (order: Order, pointsEarned: number, synced: boolean) => void;
}

export function CustomOrderBuilder({ menu, profile, onOrderPlaced }: CustomOrderBuilderProps) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [customNote, setCustomNote] = useState('');
  const [customerName, setCustomerName] = useState(profile?.name || '');
  const [tableName, setTableName] = useState(profile?.preferredTable || getSavedTable() || '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (profile?.name) setCustomerName(profile.name);
    if (profile?.preferredTable && !tableName) setTableName(profile.preferredTable);
  }, [profile]);

  const availableMenu = menu.filter((m) => m.available);

  const selectedItems: OrderItem[] = availableMenu
    .filter((m) => (counts[m.id] || 0) > 0)
    .map((m) => ({
      menuItemId: m.id,
      name: m.name,
      price: m.price,
      quantity: counts[m.id] || 0,
    }));

  const estimatedTotal = calculateItemsTotal(selectedItems);

  function adjustCount(id: string, delta: number) {
    setCounts((prev) => {
      const next = Math.max(0, Math.min(30, (prev[id] || 0) + delta));
      return { ...prev, [id]: next };
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const idErr = validateOrderIdentity(customerName, tableName);
    if (idErr) {
      setError(idErr);
      return;
    }
    if (selectedItems.length === 0 && customNote.trim().length < 3) {
      setError('Kam az kam ek item select karein ya neeche apna order likh dein.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const { order, pointsEarned, synced } = await placeOrder({
        customerId: profile?.id || getOrCreateCustomerId(),
        customerName: customerName.trim(),
        tableName: tableName.trim(),
        items: selectedItems,
        customNote: customNote.trim(),
        totalAmount: estimatedTotal,
        source:
          selectedItems.length > 0 && customNote.trim()
            ? 'mixed'
            : selectedItems.length > 0
            ? 'menu'
            : 'custom',
      });
      setCounts({});
      setCustomNote('');
      onOrderPlaced(order, pointsEarned, synced);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      id="custom-order"
      aria-labelledby="custom-order-heading"
      className="bg-white border border-[#E7E2DB] rounded-2xl p-6 sm:p-8"
    >
      <div className="max-w-2xl">
        <p className="text-xs font-semibold text-[#B45309] mb-1">Apni Marzi Ka Order</p>
        <h2 id="custom-order-heading" className="font-display text-2xl sm:text-3xl font-bold text-[#1A1715]">
          Apne Hisab Se Order Banao
        </h2>
        <p className="text-sm text-[#574F49] mt-2 leading-relaxed">
          Jitne kabab, raita ya Pepsi chahiye select karein — ya apna custom message likh kar seedha kitchen ko bhej dein. Apna name aur table ka name lazmi hai.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start" noValidate>
        <div className="lg:col-span-7 divide-y divide-[#F1EDE7] border border-[#E7E2DB] rounded-xl overflow-hidden">
          {availableMenu.map((item) => {
            const qty = counts[item.id] || 0;
            return (
              <div
                key={item.id}
                className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors ${
                  qty > 0 ? 'bg-[#FEF9EE]' : 'bg-white'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1A1715] truncate">{item.name}</p>
                  <p className="text-xs font-mono text-[#6A6159] tabular-nums">{formatCurrency(item.price)}</p>
                </div>

                <div className="inline-flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    aria-label={`${item.name} kam karein`}
                    onClick={() => adjustCount(item.id, -1)}
                    className="w-8 h-8 rounded-lg border border-[#D6CFC5] flex items-center justify-center text-[#1A1715] hover:bg-[#FAF8F5] cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-6 text-center text-sm font-mono font-semibold tabular-nums">
                    {qty}
                  </span>
                  <button
                    type="button"
                    aria-label={`${item.name} barhayein`}
                    onClick={() => adjustCount(item.id, 1)}
                    className="w-8 h-8 rounded-lg border border-[#D6CFC5] flex items-center justify-center text-[#1A1715] hover:bg-[#FAF8F5] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="lg:col-span-5 space-y-4 bg-[#FAF8F5] p-5 rounded-xl border border-[#E7E2DB]">
          <div>
            <label htmlFor="custom-customer-name" className="block text-xs font-semibold text-[#1A1715] mb-1">
              Apna Name *
            </label>
            <input
              id="custom-customer-name"
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Apna name likhein"
              className="w-full px-3 py-2.5 text-sm bg-white border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#B45309]"
            />
          </div>

          <div>
            <label htmlFor="custom-table-name" className="block text-xs font-semibold text-[#1A1715] mb-1">
              Table Ka Name *
            </label>
            <input
              id="custom-table-name"
              list="custom-table-options"
              type="text"
              value={tableName}
              onChange={(e) => setTableName(e.target.value)}
              placeholder="Jaise: Table 5"
              className="w-full px-3 py-2.5 text-sm bg-white border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#B45309]"
            />
            <datalist id="custom-table-options">
              {TABLE_OPTIONS.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </div>

          <div>
            <label htmlFor="custom-note-input" className="block text-xs font-semibold text-[#1A1715] mb-1">
              Apna Order Likh Dein (Optional)
            </label>
            <textarea
              id="custom-note-input"
              rows={3}
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="Jaise: 3 garam kabab, 1 extra raita, 2 thandi Pepsi le ao..."
              className="w-full px-3 py-2 text-sm bg-white border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#B45309] resize-none"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[#E7E2DB] text-sm">
            <span className="text-[#574F49]">
              {selectedItems.reduce((s, i) => s + i.quantity, 0)} items select kiye
            </span>
            <span className="font-mono font-semibold text-[#1A1715] tabular-nums">
              {formatCurrency(estimatedTotal)}
            </span>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C] bg-[#FEE2E2] px-3 py-2 rounded-lg">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-4 rounded-xl bg-[#1A1715] hover:bg-[#322C27] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'Order Bhej Rahe...' : 'Order Bhejo'}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
