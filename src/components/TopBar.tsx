import React from 'react';
import { BrandLogo } from './BrandLogo';
import { CustomerProfile } from '../types/models';

export type PageKey = 'home' | 'order' | 'game' | 'reward' | 'profile';

interface TopBarProps {
  activePage: PageKey;
  profile: CustomerProfile | null;
  onOpenRegister?: () => void;
  orderCount?: number;
}

const NAV_ITEMS: Array<{ key: PageKey; label: string; href: string }> = [
  { key: 'home', label: 'Home', href: '/index.html' },
  { key: 'order', label: 'Apka Order', href: '/order.html' },
  { key: 'game', label: 'Car Race', href: '/game.html' },
  { key: 'reward', label: 'Inamat', href: '/reward.html' },
  { key: 'profile', label: 'Profile', href: '/profile.html' },
];

export function TopBar({ activePage, profile, onOpenRegister, orderCount = 0 }: TopBarProps) {
  const firstName = profile?.name ? profile.name.trim().split(/\s+/)[0] : '';

  return (
    <header className="sticky top-0 z-30 bg-[#FAF8F5]/95 border-b border-[#E7E2DB] backdrop-blur-sm">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        <a
          href="/index.html"
          className="focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#B45309] rounded-lg"
          aria-label="Kabab ul Waqar Home"
        >
          <BrandLogo />
        </a>

        <nav
          aria-label="Main navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activePage === item.key;
            return (
              <a
                key={item.key}
                href={item.href}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors duration-150 ${
                  isActive
                    ? 'text-[#1A1715] border-[#B45309]'
                    : 'text-[#574F49] border-transparent hover:text-[#1A1715] hover:border-[#D6CFC5]'
                }`}
              >
                {item.label}
                {item.key === 'order' && orderCount > 0 ? ` (${orderCount})` : ''}
              </a>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          {profile ? (
            <a
              href="/profile.html"
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-[#1A1715] bg-white border border-[#D6CFC5] rounded-lg hover:border-[#B45309] transition-colors whitespace-nowrap shrink-0"
              aria-label={`Login hain: ${profile.name}`}
            >
              {firstName}
            </a>
          ) : onOpenRegister ? (
            <button
              type="button"
              onClick={onOpenRegister}
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#B45309] rounded-lg hover:bg-[#92400E] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Register / Login
            </button>
          ) : (
            <a
              href="/profile.html"
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#B45309] rounded-lg hover:bg-[#92400E] transition-colors whitespace-nowrap shrink-0"
            >
              Register / Login
            </a>
          )}
        </div>
      </div>
    </header>
  );
}
