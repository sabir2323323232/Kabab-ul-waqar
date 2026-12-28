import React, { useEffect, useMemo, useState } from 'react';
import {
  getOrCreateCustomerId,
  getSavedProfile,
  getSavedTable,
  subscribeCurrentCustomer,
} from '../services/realtimeStore';
import { PoolGameHub } from '../components/pool/PoolGameHub';
import { PoolMode } from '../types/models';

function getParams() {
  if (typeof window === 'undefined') {
    return {
      autoStart: false,
      tab: 'play' as 'play' | 'online' | 'shop' | 'stats',
      mode: '1v1' as PoolMode,
    };
  }
  const sp = new URLSearchParams(window.location.search);
  const tabParam = sp.get('tab');
  const modeParam = sp.get('mode');
  return {
    autoStart: sp.get('autostart') === '1',
    tab:
      tabParam === 'online' || tabParam === 'shop' || tabParam === 'stats'
        ? tabParam
        : ('play' as 'play' | 'online' | 'shop' | 'stats'),
    mode:
      modeParam === '2v2' || modeParam === '4p'
        ? (modeParam as PoolMode)
        : ('1v1' as PoolMode),
  };
}

export function GamePage() {
  const savedProfile = useMemo(() => getSavedProfile(), []);
  const [playerId, setPlayerId] = useState(() => getOrCreateCustomerId());
  const [playerName, setPlayerName] = useState(() => savedProfile?.name || 'Guest Player');
  const [tableName, setTableName] = useState(
    () => savedProfile?.preferredTable || getSavedTable() || 'Table 1'
  );
  const params = useMemo(() => getParams(), []);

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

  return (
    <div className="min-h-[100dvh] bg-[radial-gradient(circle_at_top,#103828_0%,#0B1411_48%,#070B09_100%)] text-[#FAF8F5] flex flex-col overflow-x-hidden">
      <main className="flex-1 w-full max-w-5xl mx-auto px-2 sm:px-5 py-2 sm:py-3 flex flex-col">
        <PoolGameHub
          playerId={playerId}
          playerName={playerName}
          tableName={tableName}
          initialTab={params.tab}
          initialMode={params.mode}
          autoStartOffline={params.autoStart}
        />
      </main>
    </div>
  );
}
