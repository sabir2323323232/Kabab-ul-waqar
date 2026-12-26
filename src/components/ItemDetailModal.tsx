import React, { useState, useEffect } from 'react';
import { X, Minus, Plus } from 'lucide-react';
import { CustomerProfile, MenuItem, Order } from '../types/models';
import { FoodImage } from './FoodImage';
import { TABLE_OPTIONS } from '../data/seedMenu';
import { formatCurrency, validateOrderIdentity } from '../utils/orderMath';
import { getOrCreateCustomerId, getSavedTable, placeOrder } from '../services/realtimeStore';

interface ItemDetailModalProps {
  item: MenuItem | null;
  profile: CustomerProfile | null;
  onClose: () => void;
  onOrderPlaced: (order: Order, pointsEarned: number, synced: boolean) => void;
}

export function ItemDetailModal({ item, profile, onClose, onOrderPlaced }: ItemDetailModalProps) {
  const [quantity, setQuantity] = useState(1);
  const [customerName, setCustomerName] = useState('');
  const [tableName, setTableName] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!item) return;
    setQuantity(1);
    setCustomerName(profile?.name || '');
    setTableName(profile?.preferredTable || getSavedTable() || '');
    setNote('');
    setError(null);
  }, [item, profile]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;

  const subtotal = item.price * quantity;

  async function handleOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!item) return;
    const currentItem = item;
    const validationErr = validateOrderIdentity(customerName, tableName);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const { order, pointsEarned, synced } = await placeOrder({
        customerId: profile?.id || getOrCreateCustomerId(),
        customerName: customerName.trim(),
        tableName: tableName.trim(),
        items: [
          {
            menuItemId: currentItem.id,
            name: currentItem.name,
            price: currentItem.price,
            quantity,
          },
        ],
        customNote: note.trim(),
        totalAmount: subtotal,
        source: 'menu',
      });
      onOrderPlaced(order, pointsEarned, synced);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-[#1A1715]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-detail-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white sm:rounded-2xl rounded-t-2xl shadow-2xl border border-[#E7E2DB] animate-grill-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative aspect-[16/10] w-full bg-[#F1EDE7] overflow-hidden">
          <FoodImage src={item.image} alt={item.name} className="w-full h-full" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Details band karein"
            className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 text-[#1A1715] flex items-center justify-center shadow-md hover:bg-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleOrder} className="p-6 space-y-5" noValidate>
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#6A6159]">
                {item.category}
                {item.spiceLevel ? ` · ${item.spiceLevel}` : ''}
                {item.servingNote ? ` · ${item.servingNote}` : ''}
              </p>
              <h2 id="item-detail-title" className="font-display text-2xl font-bold text-[#1A1715] mt-1">
                {item.name}
              </h2>
            </div>
            <p className="font-mono text-lg font-semibold text-[#B45309] tabular-nums whitespace-nowrap shrink-0">
              {formatCurrency(item.price)}
            </p>
          </div>

          <p className="text-sm text-[#574F49] leading-relaxed">{item.description}</p>

          <div className="flex items-center justify-between py-3 border-y border-[#F1EDE7]">
            <span className="text-sm font-medium text-[#1A1715]">Kitne Chahiye (Qty)</span>
            <div className="inline-flex items-center gap-3">
              <button
                type="button"
                aria-label="Kam karein"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-9 h-9 rounded-lg border border-[#D6CFC5] flex items-center justify-center text-[#1A1715] hover:bg-[#FAF8F5] cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="font-mono text-base font-semibold w-8 text-center tabular-nums">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Barhayein"
                onClick={() => setQuantity((q) => Math.min(30, q + 1))}
                className="w-9 h-9 rounded-lg border border-[#D6CFC5] flex items-center justify-center text-[#1A1715] hover:bg-[#FAF8F5] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="order-customer-name" className="block text-xs font-semibold text-[#1A1715] mb-1">
                Apna Name *
              </label>
              <input
                id="order-customer-name"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Apna name likhein"
                className="w-full px-3 py-2.5 text-sm bg-[#FAF8F5] border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#B45309] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="order-table-name" className="block text-xs font-semibold text-[#1A1715] mb-1">
                Table Ka Name *
              </label>
              <input
                id="order-table-name"
                list="kwq-table-suggestions"
                type="text"
                value={tableName}
                onChange={(e) => setTableName(e.target.value)}
                placeholder="Jaise: Table 4"
                className="w-full px-3 py-2.5 text-sm bg-[#FAF8F5] border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#B45309] focus:bg-white"
              />
              <datalist id="kwq-table-suggestions">
                {TABLE_OPTIONS.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label htmlFor="order-note" className="block text-xs font-semibold text-[#1A1715] mb-1">
              Khas Hidayat (Optional)
            </label>
            <input
              id="order-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Jaise: Tez mirch, extra raita, thandi Pepsi"
              className="w-full px-3 py-2.5 text-sm bg-[#FAF8F5] border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#B45309] focus:bg-white"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C] bg-[#FEE2E2] px-3 py-2 rounded-lg">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !item.available}
            className="w-full py-3 px-4 rounded-xl bg-[#B45309] hover:bg-[#92400E] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer flex items-center justify-between"
          >
            <span>{submitting ? 'Order Bhej Rahe...' : item.available ? 'Abhi Order Karo' : 'Abhi Khatam Hai'}</span>
            <span className="font-mono tabular-nums">{formatCurrency(subtotal)}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
