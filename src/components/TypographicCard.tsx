import React from 'react';
import { KingCardRole } from '../types/models';
import { KING_ROLE_META, KING_ROLES } from '../game/kingGameRules';

interface CardTheme {
  bg: string;
  innerBorder: string;
  outerBorder: string;
  titleColor: string;
  cornerColor: string;
  divider: string;
  labelUpper: string;
}

const CARD_THEMES: Record<KingCardRole, CardTheme> = {
  king: {
    bg: 'bg-gradient-to-br from-[#7A1B27] via-[#5A141E] to-[#390B12]',
    innerBorder: 'border-[#F5C56B]/50',
    outerBorder: 'border-[#F59E0B]',
    titleColor: 'text-[#FEF3C7]',
    cornerColor: 'text-[#FCD34D]',
    divider: 'bg-[#F59E0B]/70',
    labelUpper: 'KING',
  },
  police: {
    bg: 'bg-gradient-to-br from-[#1C3A72] via-[#12264D] to-[#0B1833]',
    innerBorder: 'border-[#93C5FD]/50',
    outerBorder: 'border-[#93C5FD]',
    titleColor: 'text-[#EFF6FF]',
    cornerColor: 'text-[#BFDBFE]',
    divider: 'bg-[#60A5FA]/75',
    labelUpper: 'POLICE',
  },
  chor: {
    bg: 'bg-gradient-to-br from-[#3C285A] via-[#261A38] to-[#170F24]',
    innerBorder: 'border-[#C4B5FD]/50',
    outerBorder: 'border-[#C4B5FD]',
    titleColor: 'text-[#F5F3FF]',
    cornerColor: 'text-[#DDD6FE]',
    divider: 'bg-[#A78BFA]/75',
    labelUpper: 'CHOR',
  },
  gal: {
    bg: 'bg-gradient-to-br from-[#12544F] via-[#0C3B38] to-[#062422]',
    innerBorder: 'border-[#5EEAD4]/50',
    outerBorder: 'border-[#5EEAD4]',
    titleColor: 'text-[#F0FDFA]',
    cornerColor: 'text-[#99F6E4]',
    divider: 'bg-[#2DD4BF]/75',
    labelUpper: 'GAL',
  },
};

/**
 * Pure text-only luxury playing card face — zero pictures, figures, or emblems.
 * Displays bold uppercase KING / POLICE / CHOR / GAL lettering with classic corner indices.
 */
export function TypographicCardArt({
  role,
  size = 'lg',
  className = '',
}: {
  role: KingCardRole;
  size?: 'xs' | 'sm' | 'hero' | 'lg';
  className?: string;
}) {
  const theme = CARD_THEMES[role];
  const meta = KING_ROLE_META[role];

  if (size === 'xs') {
    return (
      <div
        className={`relative w-12 h-16 rounded-lg border-2 ${theme.outerBorder} ${theme.bg} shadow-md flex items-center justify-center shrink-0 select-none ${className}`}
      >
        <div className={`absolute inset-[3px] rounded-[5px] border ${theme.innerBorder}`} />
        <span
          className={`relative font-display font-bold tracking-wider ${theme.titleColor} ${
            role === 'police' ? 'text-[9px]' : 'text-[11px]'
          }`}
        >
          {theme.labelUpper}
        </span>
      </div>
    );
  }

  if (size === 'sm') {
    return (
      <div
        className={`relative w-[72px] sm:w-[86px] aspect-[3/4] rounded-xl border-2 ${theme.outerBorder} ${theme.bg} shadow-xl flex flex-col items-center justify-center select-none ${className}`}
      >
        <div className={`absolute inset-1 rounded-lg border ${theme.innerBorder}`} />
        <span
          className={`absolute top-1.5 left-2 font-display text-[11px] font-bold leading-none ${theme.cornerColor}`}
        >
          {meta.shortLabel}
        </span>
        <span
          className={`absolute bottom-1.5 right-2 rotate-180 font-display text-[11px] font-bold leading-none ${theme.cornerColor}`}
        >
          {meta.shortLabel}
        </span>
        <div className="relative flex flex-col items-center gap-1 px-1">
          <span className={`w-6 h-[1.5px] rounded-full ${theme.divider}`} />
          <span
            className={`font-display font-bold tracking-[0.06em] leading-none ${theme.titleColor} ${
              role === 'police' ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'
            }`}
          >
            {theme.labelUpper}
          </span>
          <span className={`w-6 h-[1.5px] rounded-full ${theme.divider}`} />
        </div>
      </div>
    );
  }

  if (size === 'hero') {
    return (
      <div
        className={`relative w-[72px] sm:w-[94px] md:w-[104px] aspect-[3/4] rounded-xl sm:rounded-2xl border-2 ${theme.outerBorder} ${theme.bg} shadow-[0_16px_30px_-10px_rgba(0,0,0,0.75)] flex flex-col items-center justify-center select-none ${className}`}
      >
        <div className={`absolute inset-[4px] sm:inset-[5px] rounded-lg sm:rounded-xl border ${theme.innerBorder}`} />
        <span
          className={`absolute top-2 left-2 sm:top-2.5 sm:left-2.5 font-display text-xs sm:text-sm font-bold leading-none ${theme.cornerColor}`}
        >
          {meta.shortLabel}
        </span>
        <span
          className={`absolute bottom-2 right-2 sm:bottom-2.5 sm:right-2.5 rotate-180 font-display text-xs sm:text-sm font-bold leading-none ${theme.cornerColor}`}
        >
          {meta.shortLabel}
        </span>
        <div className="relative flex flex-col items-center gap-1 sm:gap-1.5 px-1">
          <span className={`w-6 sm:w-8 h-[1.5px] sm:h-[2px] rounded-full ${theme.divider}`} />
          <span
            className={`font-display font-bold leading-none ${theme.titleColor} ${
              role === 'police'
                ? 'text-[13px] sm:text-[17px] md:text-[19px] tracking-[0.03em]'
                : 'text-sm sm:text-xl md:text-[22px] tracking-[0.06em]'
            }`}
          >
            {theme.labelUpper}
          </span>
          <span className={`w-6 sm:w-8 h-[1.5px] sm:h-[2px] rounded-full ${theme.divider}`} />
          <span className={`text-[8px] sm:text-[9px] font-medium tracking-[0.12em] uppercase ${theme.cornerColor}/90 pt-0.5`}>
            {meta.subLabel}
          </span>
        </div>
      </div>
    );
  }

  // 'lg' — in-game playable hand card face content
  return (
    <div
      className={`absolute inset-0 ${theme.bg} flex flex-col items-center justify-center select-none pointer-events-none`}
    >
      <div className={`absolute inset-[5px] sm:inset-[7px] rounded-xl border ${theme.innerBorder}`} />
      <span
        className={`absolute top-2 left-2.5 sm:top-2.5 sm:left-3 font-display text-xs sm:text-base font-bold leading-none ${theme.cornerColor}`}
      >
        {meta.shortLabel}
      </span>
      <span
        className={`absolute bottom-2 right-2.5 sm:bottom-2.5 sm:right-3 rotate-180 font-display text-xs sm:text-base font-bold leading-none ${theme.cornerColor}`}
      >
        {meta.shortLabel}
      </span>

      <div className="relative flex flex-col items-center gap-1.5 sm:gap-2 px-1.5">
        <span className={`w-7 sm:w-11 h-[1.5px] sm:h-[2px] rounded-full ${theme.divider}`} />
        <span
          className={`font-display font-bold leading-none ${theme.titleColor} ${
            role === 'police'
              ? 'text-[12px] min-[400px]:text-[14px] sm:text-xl md:text-2xl tracking-[0.03em]'
              : 'text-[15px] min-[400px]:text-[17px] sm:text-2xl md:text-[28px] tracking-[0.07em]'
          }`}
        >
          {theme.labelUpper}
        </span>
        <span className={`w-7 sm:w-11 h-[1.5px] sm:h-[2px] rounded-full ${theme.divider}`} />
        <span className={`hidden sm:block text-[10px] font-medium tracking-[0.14em] uppercase ${theme.cornerColor}/90 pt-0.5`}>
          {meta.subLabel}
        </span>
      </div>
    </div>
  );
}

/**
 * Hero emerald felt card table displaying the 4 pure-text cards fanned out:
 * KING, POLICE, CHOR, GAL — zero illustrations, figures, or images.
 */
export function TypographicDeckHero({ compact = false }: { compact?: boolean }) {
  const layout = [
    { role: KING_ROLES[0], baseTransform: '-rotate-[8deg] translate-y-2', hoverTransform: 'group-hover:-rotate-[11deg] group-hover:-translate-y-0.5', z: 'z-10' },
    { role: KING_ROLES[1], baseTransform: '-rotate-[3deg] -translate-y-1.5', hoverTransform: 'group-hover:-rotate-[4deg] group-hover:-translate-y-3.5', z: 'z-20' },
    { role: KING_ROLES[2], baseTransform: 'rotate-[3deg] -translate-y-1.5', hoverTransform: 'group-hover:rotate-[4deg] group-hover:-translate-y-3.5', z: 'z-30' },
    { role: KING_ROLES[3], baseTransform: 'rotate-[8deg] translate-y-2', hoverTransform: 'group-hover:rotate-[11deg] group-hover:-translate-y-0.5', z: 'z-40' },
  ];

  return (
    <div
      className={`relative w-full h-full flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#0F4330] via-[#0B3224] to-[#061E15] ${
        compact ? 'min-h-[220px] sm:min-h-[280px] p-4 sm:p-5' : 'min-h-[220px] sm:min-h-[280px] p-5 sm:p-7'
      }`}
    >
      {/* Subtle walnut inner felt frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-3 sm:inset-4 rounded-2xl border border-[#E5C17B]/25 shadow-inner"
      />
      {/* Warm spotlight halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-[360px] h-[220px] rounded-full bg-[#34D399]/10 blur-3xl"
      />

      {/* Fanned 4 Pure-Text Cards — zero overlap so every word is 100% readable */}
      <div className="relative flex items-center justify-center gap-1.5 sm:gap-2.5 py-4">
        {layout.map((item) => (
          <div
            key={item.role}
            className={`${item.z} transition-transform duration-500 ease-out ${item.baseTransform} ${item.hoverTransform}`}
          >
            <TypographicCardArt role={item.role} size="hero" />
          </div>
        ))}
      </div>

      {/* Subtle clean text caption below the fan */}
      <p className="relative mt-2 text-[11px] sm:text-xs font-semibold tracking-[0.2em] uppercase text-[#FDE68A]/85 text-center">
        King · Police · Chor · Gal
      </p>
    </div>
  );
}
