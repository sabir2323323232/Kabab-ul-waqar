import React from 'react';
import { Home, ReceiptText, Gamepad2, Gift, User } from 'lucide-react';
import { PageKey } from './TopBar';

interface BottomNavProps {
  activePage: PageKey;
  orderCount?: number;
}

const ITEMS: Array<{
  key: PageKey;
  label: string;
  href: string;
  Icon: React.FC<{ className?: string; strokeWidth?: number }>;
}> = [
  { key: 'home', label: 'Home', href: '/index.html', Icon: Home },
  { key: 'order', label: 'Order', href: '/order.html', Icon: ReceiptText },
  { key: 'game', label: 'Games', href: '/game.html', Icon: Gamepad2 },
  { key: 'reward', label: 'Inamat', href: '/reward.html', Icon: Gift },
  { key: 'profile', label: 'Profile', href: '/profile.html', Icon: User },
];

export function BottomNav({ activePage, orderCount = 0 }: BottomNavProps) {
  return (
    <nav
      aria-label="Bottom navigation"
      className="no-print md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-[#E7E2DB] shadow-[0_-4px_20px_rgba(26,23,21,0.06)]"
    >
      <div className="max-w-3xl mx-auto grid grid-cols-5 h-15">
        {ITEMS.map(({ key, label, href, Icon }) => {
          const active = activePage === key;
          return (
            <a
              key={key}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap transition-colors duration-150 ${
                active ? 'text-[#B45309] font-semibold' : 'text-[#6A6159] hover:text-[#1A1715]'
              }`}
            >
              <span className="relative">
                <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.7} />
                {key === 'order' && orderCount > 0 && (
                  <span
                    className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#B45309] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums"
                    aria-label={`${orderCount} active orders`}
                  >
                    {orderCount}
                  </span>
                )}
              </span>
              <span>{label}</span>
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-[#B45309] rounded-full"
                />
              )}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
