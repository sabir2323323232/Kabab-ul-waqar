import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Crown } from 'lucide-react';
import {
  getOrCreateCustomerId,
  getSavedProfile,
  getSavedTable,
  subscribeCurrentCustomer,
} from '../services/realtimeStore';
import { KingPoliceGame } from '../components/KingPoliceGame';

function getAutoStart(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

function getInitialFocusOnline(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('mode') === 'online';
}

export function GamePage() {
  const savedProfile = useMemo(() => getSavedProfile(), []);
  const [playerId, setPlayerId] = useState(() => getOrCreateCustomerId());
  const [playerName, setPlayerName] = useState(() => savedProfile?.name || 'Guest Player');
  const [tableName, setTableName] = useState(
    () => savedProfile?.preferredTable || getSavedTable() || 'Table 1'
  );
  const autoStart = useMemo(() => getAutoStart(), []);
  const initialFocusOnline = useMemo(() => getInitialFocusOnline(), []);

  useEffect(() => {
    const unsub = subscribeCurrentCustomer(playerId, (p) => {
      if (p) {
        if (p.id && p.id !== playerId && !savedProfile) {
          setPlayerId(p.id);
        }
        if (p.name) setPlayerName((curr) => (curr === 'Guest Player' ? p.name : curr));
        if (p.preferredTable) {
          setTableName((curr) => (curr === 'Table 1' ? p.preferredTable || curr : curr));
        }
      }
    });
    return () => unsub();
  }, [playerId, savedProfile]);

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

        <div className="flex items-center gap-2 text-white font-display font-bold text-base sm:text-lg whitespace-nowrap">
          <Crown className="w-5 h-5 text-[#F59E0B]" />
          <span>King Police Chor Gal</span>
        </div>

        <a
          href="/reward.html"
          className="text-xs font-semibold text-[#FCD34D] hover:underline whitespace-nowrap shrink-0"
        >
          Inamat
        </a>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-6">
        <KingPoliceGame
          playerId={playerId}
          playerName={playerName}
          tableName={tableName}
          onChangeIdentity={handleIdentity}
          autoStartPractice={autoStart}
          initialFocusOnline={initialFocusOnline}
        />
      </main>
    </div>
  );
}
