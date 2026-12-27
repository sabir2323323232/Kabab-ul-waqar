import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Car, Crown, Flame, Gamepad2 } from 'lucide-react';
import { ArcadeGameId } from '../types/models';
import {
  getOrCreateCustomerId,
  getSavedProfile,
  getSavedTable,
  subscribeCurrentCustomer,
} from '../services/realtimeStore';
import { BumperArenaGame } from '../components/BumperArenaGame';
import { CarromBoardGame } from '../components/CarromBoardGame';
import { HighwayRaceGame } from '../components/HighwayRaceGame';

function getInitialGame(): ArcadeGameId {
  if (typeof window === 'undefined') return 'bumper';
  const g = new URLSearchParams(window.location.search).get('game');
  if (g === 'carrom' || g === 'race' || g === 'bumper') return g;
  return 'bumper';
}

function getAutoStart(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

const ARCADE_GAMES: {
  id: ArcadeGameId;
  title: string;
  shortTitle: string;
  badge: string;
  icon: typeof Flame;
  activeClass: string;
}[] = [
  {
    id: 'bumper',
    title: 'Bumper Arena',
    shortTitle: 'Bumper',
    badge: 'Battle · 4P',
    icon: Flame,
    activeClass: 'from-[#EA580C] to-[#B45309] border-[#FDE68A]/70 text-white shadow-lg shadow-orange-950/60',
  },
  {
    id: 'carrom',
    title: 'Royal Carrom',
    shortTitle: 'Carrom',
    badge: 'Board · 2/4P',
    icon: Crown,
    activeClass: 'from-[#92400E] to-[#78350F] border-[#FCD34D]/80 text-white shadow-lg shadow-amber-950/60',
  },
  {
    id: 'race',
    title: 'Highway Race',
    shortTitle: 'Race',
    badge: 'Sprint · 4P',
    icon: Car,
    activeClass: 'from-[#3F3128] to-[#27201B] border-[#F59E0B]/50 text-white shadow-lg',
  },
];

export function GamePage() {
  const savedProfile = useMemo(() => getSavedProfile(), []);
  const [playerId, setPlayerId] = useState(() => getOrCreateCustomerId());
  const [playerName, setPlayerName] = useState(() => savedProfile?.name || 'Guest Player');
  const [tableName, setTableName] = useState(() => savedProfile?.preferredTable || getSavedTable() || 'Table 1');
  const initialGame = useMemo(() => getInitialGame(), []);
  const [selectedGame, setSelectedGame] = useState<ArcadeGameId>(initialGame);
  const autoStart = useMemo(() => getAutoStart(), []);

  useEffect(() => {
    const unsub = subscribeCurrentCustomer(playerId, (p) => {
      if (p) {
        setPlayerId(p.id);
        if (p.name) setPlayerName(p.name);
        if (p.preferredTable) setTableName(p.preferredTable);
      }
    });
    return () => unsub();
  }, [playerId]);

  const handleIdentity = (name: string, table: string) => {
    setPlayerName(name);
    setTableName(table);
  };

  return (
    <div className="min-h-screen bg-[#120D0B] text-[#FAF8F5] flex flex-col">
      <header className="px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 border-b border-[#2F241D] bg-[#18120F]">
        <a
          href="/index.html"
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#D6CFC5] hover:text-white whitespace-nowrap shrink-0 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Menu</span>
        </a>

        <div className="flex items-center gap-2 text-white font-display font-bold text-base sm:text-lg">
          <Gamepad2 className="w-5 h-5 text-[#F59E0B]" />
          <span>Game Zone</span>
        </div>

        <a
          href="/reward.html"
          className="text-xs font-semibold text-[#FCD34D] hover:underline whitespace-nowrap shrink-0"
        >
          Inamat
        </a>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4">
        {/* Crisp Arcade Game Selector */}
        <nav aria-label="Choose game" className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
          {ARCADE_GAMES.map((g) => {
            const Icon = g.icon;
            const active = selectedGame === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedGame(g.id)}
                className={`rounded-2xl p-2.5 sm:p-3.5 border text-left transition-all duration-200 cursor-pointer flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 ${
                  active
                    ? `bg-gradient-to-br ${g.activeClass} scale-[1.01]`
                    : 'bg-[#1C1613] border-[#332720] text-[#D6CFC5] hover:border-[#684523]'
                }`}
              >
                <div
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    active ? 'bg-black/25' : 'bg-white/5'
                  }`}
                >
                  <Icon className="w-4 h-4 sm:w-5 sm:h-5 text-[#FCD34D]" />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-sm sm:text-base font-bold leading-tight whitespace-nowrap">
                    <span className="sm:hidden">{g.shortTitle}</span>
                    <span className="hidden sm:inline">{g.title}</span>
                  </p>
                  <p className={`text-[10px] sm:text-[11px] font-semibold truncate ${active ? 'text-white/85' : 'text-[#A89F96]'}`}>
                    {g.badge}
                  </p>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Active Game Arena */}
        {selectedGame === 'bumper' && (
          <BumperArenaGame
            key="bumper"
            playerId={playerId}
            playerName={playerName}
            tableName={tableName}
            onChangeIdentity={handleIdentity}
            autoStartPractice={autoStart && initialGame === 'bumper'}
          />
        )}

        {selectedGame === 'carrom' && (
          <CarromBoardGame
            key="carrom"
            playerId={playerId}
            playerName={playerName}
            tableName={tableName}
            onChangeIdentity={handleIdentity}
            autoStartPractice={autoStart && initialGame === 'carrom'}
          />
        )}

        {selectedGame === 'race' && (
          <HighwayRaceGame
            key="race"
            playerId={playerId}
            playerName={playerName}
            tableName={tableName}
            onChangeIdentity={handleIdentity}
            autoStartPractice={autoStart && initialGame === 'race'}
          />
        )}
      </main>
    </div>
  );
}
