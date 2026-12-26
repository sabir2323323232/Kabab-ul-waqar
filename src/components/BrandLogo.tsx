import React from 'react';

interface BrandLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  light?: boolean;
}

export function BrandLogo({ className = '', size = 'md', light = false }: BrandLogoProps) {
  const iconSize = size === 'lg' ? 40 : size === 'sm' ? 28 : 34;
  const textSize =
    size === 'lg'
      ? 'text-2xl sm:text-3xl'
      : size === 'sm'
      ? 'text-base'
      : 'text-lg sm:text-xl';

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="40"
          height="40"
          rx="10"
          fill={light ? '#FAF8F5' : '#1A1715'}
        />
        {/* Rising steam curls */}
        <path
          d="M15 9.5C14.2 10.9 15.8 11.7 15 13.1"
          stroke="#D97706"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M20.5 8C19.6 9.6 21.4 10.7 20.5 12.4"
          stroke="#F59E0B"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <path
          d="M26 9.5C25.2 10.9 26.8 11.7 26 13.1"
          stroke="#D97706"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {/* Skewer rod */}
        <path
          d="M8.5 28.5L31.5 14.5"
          stroke={light ? '#1A1715' : '#E7E2DB'}
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        {/* Grilled kabab pieces */}
        <rect
          x="12"
          y="18.2"
          width="7.4"
          height="5.2"
          rx="2.6"
          transform="rotate(-31 12 18.2)"
          fill="#B45309"
          stroke={light ? '#1A1715' : '#FDE68A'}
          strokeWidth="0.9"
        />
        <rect
          x="18.6"
          y="14.2"
          width="8.2"
          height="5.2"
          rx="2.6"
          transform="rotate(-31 18.6 14.2)"
          fill="#C26B13"
          stroke={light ? '#1A1715' : '#FDE68A'}
          strokeWidth="0.9"
        />
        {/* Charcoal grill arc */}
        <path
          d="M11 30.5H29"
          stroke={light ? '#1A1715' : '#D97706'}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="15.5" cy="33.5" r="1.2" fill="#D97706" />
        <circle cx="20" cy="34.2" r="1.4" fill="#F59E0B" />
        <circle cx="24.5" cy="33.5" r="1.2" fill="#D97706" />
      </svg>
      <span
        className={`font-display font-bold tracking-tight whitespace-nowrap ${textSize} ${
          light ? 'text-white' : 'text-[#1A1715]'
        }`}
      >
        Kabab ul Waqar
      </span>
    </span>
  );
}
