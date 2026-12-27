import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Crown,
  LogOut,
  Play,
  RotateCcw,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TypographicCardArt, TypographicDeckHero } from './TypographicCard';
import {
  KingCard,
  KingCardRole,
  KingPlayer,
  KingRoom,
  SyncState,
} from '../types/models';
import {
  applyClockwisePass,
  chooseSmartBotPass,
  dealBalancedHands,
  getBotClaimDelayMs,
  getBotPassDelayMs,
  getRelativeTableSeat,
  getRoleCounts,
  getWinningRole,
  KING_BOT_PROFILES,
  KING_DIFFICULTY_META,
  KING_ROLE_META,
  KING_ROLES,
  KING_ROOM_CAPACITY,
  KING_WIN_REWARD_POINTS,
  KingBotDifficulty,
  KingBotMemory,
  sortHandByRole,
} from '../game/kingGameRules';
import {
  isSoundEnabled,
  playCardFlip,
  playCardLock,
  playCardSlide,
  playClaimSlam,
  playDefeatSting,
  playSetReadyChime,
  playVictoryFanfare,
  setSoundEnabled,
  unlockAudio,
} from '../game/soundEffects';
import {
  claimKingVictory,
  commitKingRoundAdvance,
  createKingRoom,
  joinKingRoom,
  leaveKingRoom,
  startKingNextMatch,
  startKingRoomNow,
  subscribeKingRooms,
  submitKingBotPasses,
  submitKingPass,
} from '../services/realtimeStore';

interface KingPoliceGameProps {
  playerId: string;
  playerName: string;
  tableName: string;
  onChangeIdentity: (name: string, table: string) => void;
  autoStartPractice?: boolean;
  initialFocusOnline?: boolean;
}

type ViewMode = 'lobby' | 'solo' | 'online';

interface SeatInfo {
  id: string;
  name: string;
  seat: number;
  accent: string;
  isBot: boolean;
  wins: number;
  tableName: string;
  botStyle?: 'strategist' | 'rusher' | 'tracker';
}

interface MatchWinner {
  id: string;
  name: string;
  role: KingCardRole;
  isBot: boolean;
  cards: KingCard[];
  rewardedPoint: boolean;
}

function OrnateCardBack({ size = 'md' }: { size?: 'xs' | 'sm' | 'md' }) {
  const dim =
    size === 'xs'
      ? 'w-7 h-10 sm:w-8 sm:h-12 rounded-md'
      : size === 'sm'
      ? 'w-9 h-13 sm:w-11 sm:h-16 rounded-lg'
      : 'w-12 h-16 sm:w-14 sm:h-20 rounded-lg';

  return (
    <div
      aria-hidden="true"
      className={`${dim} relative shrink-0 border-2 border-[#E5C17B] bg-gradient-to-br from-[#174A37] via-[#0F3325] to-[#0A2218] shadow-md overflow-hidden flex items-center justify-center`}
    >
      <div className="absolute inset-[3px] rounded-[4px] border border-[#E5C17B]/45" />
      <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 rotate-45 border border-[#FCD34D]/75 bg-[#B45309]/35" />
    </div>
  );
}

function PlayingCardFace({
  card,
  selected,
  isNewIncoming,
  locked,
  disabled,
  countInHand,
  size = 'lg',
  onClick,
}: {
  card: KingCard;
  selected?: boolean;
  isNewIncoming?: boolean;
  locked?: boolean;
  disabled?: boolean;
  countInHand?: number;
  size?: 'sm' | 'lg';
  onClick?: () => void;
}) {
  const meta = KING_ROLE_META[card.role];

  if (size === 'sm') {
    return <TypographicCardArt role={card.role} size="sm" />;
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={`${meta.label} card${selected ? ' (selected)' : ''}`}
      aria-pressed={selected}
      className={`group relative w-[76px] min-[400px]:w-[86px] sm:w-[116px] md:w-[130px] aspect-[3/4] rounded-2xl overflow-hidden text-left border-2 ${meta.borderClass} transition-all duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FCD34D] ${
        selected
          ? '-translate-y-4 sm:-translate-y-6 scale-[1.06] ring-4 ring-[#FCD34D] shadow-[0_22px_36px_-10px_rgba(252,211,77,0.55)] z-20'
          : isNewIncoming
          ? 'animate-card-reveal ring-2 ring-[#5EEAD4] shadow-[0_14px_26px_-8px_rgba(45,212,191,0.55)] hover:-translate-y-2'
          : 'shadow-[0_10px_22px_-8px_rgba(0,0,0,0.65)] hover:-translate-y-2 hover:ring-2 hover:ring-[#FCD34D]'
      } ${disabled ? 'cursor-default' : 'cursor-pointer active:scale-[0.98]'} ${
        locked && !selected ? 'opacity-65' : 'opacity-100'
      }`}
    >
      <TypographicCardArt role={card.role} size="lg" />

      {/* Count hint only if matching pair/triple/win */}
      {typeof countInHand === 'number' && countInHand >= 2 && (
        <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-black/75 border border-[#FCD34D]/60 font-mono text-[10px] font-bold text-[#FCD34D] tabular-nums">
          {countInHand}/4
        </span>
      )}

      {/* Newly arrived card label — placed cleanly above center text */}
      {isNewIncoming && !selected && (
        <span className="absolute inset-x-1 top-6 sm:top-7 text-center pointer-events-none">
          <span className="inline-block px-1.5 py-0.5 rounded-md bg-[#0F766E] border border-[#5EEAD4] text-[#CCFBF1] text-[9px] sm:text-[10px] font-bold shadow">
            Mila!
          </span>
        </span>
      )}

      {/* Selected indicator — placed cleanly above center text */}
      {selected && (
        <span className="absolute inset-x-1 top-6 sm:top-7 text-center pointer-events-none">
          <span className="inline-block px-1.5 py-0.5 rounded-md bg-[#FCD34D] text-[#1C140C] text-[9px] sm:text-[10px] font-bold shadow">
            {locked ? 'Locked' : 'Pass →'}
          </span>
        </span>
      )}
    </button>
  );
}

export function KingPoliceGame({
  playerId,
  playerName,
  tableName,
  onChangeIdentity,
  autoStartPractice = false,
  initialFocusOnline = false,
}: KingPoliceGameProps) {
  const [mode, setMode] = useState<ViewMode>('lobby');
  const [botDifficulty, setBotDifficulty] = useState<KingBotDifficulty>('fast');
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [roomNameInput, setRoomNameInput] = useState('');
  const [nameInput, setNameInput] = useState(playerName);
  const [tableInput, setTableInput] = useState(tableName);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [highlightOnline, setHighlightOnline] = useState(false);
  const onlineSectionRef = useRef<HTMLElement | null>(null);

  // Live online rooms from Firebase RTDB (/kingGameRooms)
  const [rooms, setRooms] = useState<KingRoom[]>([]);
  const [syncState, setSyncState] = useState<SyncState>('connecting');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [pendingRoom, setPendingRoom] = useState<KingRoom | null>(null);

  // Solo mode local game state
  const [soloRound, setSoloRound] = useState(1);
  const [soloMatchNum, setSoloMatchNum] = useState(1);
  const [soloHands, setSoloHands] = useState<KingCard[][]>(() => dealBalancedHands());
  const [soloWins, setSoloWins] = useState<number[]>([0, 0, 0, 0]);
  const [soloPasses, setSoloPasses] = useState<Record<number, string>>({});
  const [soloWinner, setSoloWinner] = useState<MatchWinner | null>(null);
  const botMemoryRef = useRef<Record<number, KingBotMemory>>({});
  const botTimersRef = useRef<number[]>([]);
  const passAdvanceTimerRef = useRef<number | null>(null);

  // Shared tactile interaction state
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [myLockedCardId, setMyLockedCardId] = useState<string | null>(null);
  const [passingAnim, setPassingAnim] = useState(false);
  const [lastReceivedCardId, setLastReceivedCardId] = useState<string | null>(null);
  const [lastPassedRole, setLastPassedRole] = useState<KingCardRole | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [botClaimReady, setBotClaimReady] = useState(false);

  const autoStartedRef = useRef(false);
  const focusedOnlineRef = useRef(false);
  const onlineAdvanceLockRef = useRef<number>(-1);
  const onlineBotPassLockRef = useRef<string>('');
  const onlineBotClaimTimerRef = useRef<number | null>(null);
  const onlinePrevRoundRef = useRef<number>(1);
  const onlinePrevHandIdsRef = useRef<string>('');

  // Keep local inputs synced when profile loads asynchronously
  useEffect(() => {
    setNameInput((prev) => (prev === 'Guest Player' && playerName !== 'Guest Player' ? playerName : prev));
  }, [playerName]);

  useEffect(() => {
    setTableInput((prev) => (prev === 'Table 1' && tableName !== 'Table 1' ? tableName : prev));
  }, [tableName]);

  // Subscribe to real-time rooms
  useEffect(() => {
    const unsub = subscribeKingRooms((list, sync) => {
      setRooms(list);
      setSyncState(sync);
    });
    return () => unsub();
  }, []);

  const activeRoom = useMemo(() => {
    if (!activeRoomId) return null;
    return rooms.find((r) => r.id === activeRoomId) || (pendingRoom?.id === activeRoomId ? pendingRoom : null);
  }, [rooms, activeRoomId, pendingRoom]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      botTimersRef.current.forEach((id) => window.clearTimeout(id));
      botTimersRef.current = [];
      if (passAdvanceTimerRef.current) {
        window.clearTimeout(passAdvanceTimerRef.current);
        passAdvanceTimerRef.current = null;
      }
      if (onlineBotClaimTimerRef.current) {
        window.clearTimeout(onlineBotClaimTimerRef.current);
        onlineBotClaimTimerRef.current = null;
      }
    };
  }, []);

  // Derive game phase for body[data-state]
  useEffect(() => {
    if (mode === 'lobby') {
      document.body.dataset.state = 'title';
      return;
    }
    if (mode === 'solo') {
      document.body.dataset.state = soloWinner ? 'gameover' : 'playing';
      return;
    }
    if (activeRoom?.status === 'finished') {
      document.body.dataset.state = 'gameover';
    } else if (activeRoom?.status === 'playing') {
      document.body.dataset.state = 'playing';
    } else {
      document.body.dataset.state = 'title';
    }
  }, [mode, soloWinner, activeRoom?.status]);

  // Helper: clear all scheduled solo bot & pass timers
  const clearBotTimers = () => {
    botTimersRef.current.forEach((id) => window.clearTimeout(id));
    botTimersRef.current = [];
  };

  const clearSoloTimers = () => {
    clearBotTimers();
    if (passAdvanceTimerRef.current) {
      window.clearTimeout(passAdvanceTimerRef.current);
      passAdvanceTimerRef.current = null;
    }
  };

  // Scroll directly to Online Multiplayer panel and highlight briefly
  const scrollToOnlineSection = () => {
    setHighlightOnline(true);
    window.setTimeout(() => {
      onlineSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
    window.setTimeout(() => setHighlightOnline(false), 1800);
  };

  // Start Solo vs 3 Powerful Smart Bots
  const startSoloMatch = (keepScore = false, silentStart = false) => {
    if (!silentStart) unlockAudio();
    clearSoloTimers();
    const hands = dealBalancedHands();
    botMemoryRef.current = {
      1: { receivedCounts: {} },
      2: { receivedCounts: {} },
      3: { receivedCounts: {} },
    };
    setSoloHands(hands);
    setSoloRound(1);
    setSoloMatchNum((n) => (keepScore ? n + 1 : 1));
    if (!keepScore) setSoloWins([0, 0, 0, 0]);
    setSoloPasses({});
    setSoloWinner(null);
    setSelectedCardId(null);
    setMyLockedCardId(null);
    setLastReceivedCardId(null);
    setLastPassedRole(null);
    setPassingAnim(false);
    setBotClaimReady(false);
    setStatusToast('Apna ek unwanted patta chuno aur right seat ko pass karo!');
    setMode('solo');
    if (!silentStart) playCardSlide();
  };

  // Auto-start solo practice when ?autostart=1 (silent so no autoplay AudioContext warnings)
  useEffect(() => {
    if (autoStartPractice && !autoStartedRef.current) {
      autoStartedRef.current = true;
      startSoloMatch(false, true);
    }
  }, [autoStartPractice]);

  // Auto-scroll to Online panel when arriving via ?mode=online
  useEffect(() => {
    if (initialFocusOnline && mode === 'lobby' && !focusedOnlineRef.current) {
      focusedOnlineRef.current = true;
      scrollToOnlineSection();
    }
  }, [initialFocusOnline, mode]);

  // Schedule smart bots to lock their choices during Solo round
  useEffect(() => {
    if (mode !== 'solo' || soloWinner || passingAnim) return;

    // Check if any player currently holds 4 identical cards!
    const winSeats = soloHands
      .map((hand, seat) => ({ seat, role: getWinningRole(hand) }))
      .filter((x): x is { seat: number; role: KingCardRole } => x.role !== null);

    if (winSeats.length > 0) {
      const humanWon = winSeats.find((w) => w.seat === 0);
      if (humanWon) {
        playSetReadyChime();
        setStatusToast(`4 ${KING_ROLE_META[humanWon.role].label} pure! Foran JEET GAYA button dabao!`);
      }
      const botWinner = winSeats.find((w) => w.seat !== 0);
      if (botWinner) {
        setBotClaimReady(true);
        const bot = KING_BOT_PROFILES.find((b) => b.seat === botWinner.seat) || KING_BOT_PROFILES[0];
        const delay = getBotClaimDelayMs(bot.style, Math.random, botDifficulty);
        const t = window.setTimeout(() => {
          setSoloWinner((curr) => {
            if (curr) return curr;
            playDefeatSting();
            setSoloWins((prev) => prev.map((w, idx) => (idx === botWinner.seat ? w + 1 : w)));
            return {
              id: bot.id,
              name: bot.name,
              role: botWinner.role,
              isBot: true,
              cards: soloHands[botWinner.seat],
              rewardedPoint: false,
            };
          });
        }, delay);
        botTimersRef.current.push(t);
      }
      return () => {
        clearBotTimers();
      };
    }

    setBotClaimReady(false);

    // Let smart bots pick their unwanted cards naturally scaled by difficulty
    KING_BOT_PROFILES.forEach((bot, idx) => {
      if (soloPasses[bot.seat]) return;
      const delay = getBotPassDelayMs(idx, botDifficulty);
      const t = window.setTimeout(() => {
        setSoloPasses((prev) => {
          if (prev[bot.seat]) return prev;
          const hand = soloHands[bot.seat];
          const mem = botMemoryRef.current[bot.seat] || {};
          const chosen = chooseSmartBotPass(hand, bot.style, mem);
          const repeat = mem.lastPassedRole === chosen.role ? (mem.repeatPassCount ?? 1) + 1 : 1;
          botMemoryRef.current[bot.seat] = {
            ...mem,
            lastPassedRole: chosen.role,
            repeatPassCount: repeat,
            preferredRole: mem.preferredRole || hand[0]?.role,
          };
          return { ...prev, [bot.seat]: chosen.id };
        });
      }, delay);
      botTimersRef.current.push(t);
    });

    return () => {
      clearBotTimers();
    };
  }, [mode, soloRound, soloWinner, passingAnim, soloHands, botDifficulty]);

  // Execute clockwise card sweep once all 4 solo seats locked in!
  useEffect(() => {
    if (mode !== 'solo' || soloWinner || passingAnim) return;
    if (!soloPasses[0] || !soloPasses[1] || !soloPasses[2] || !soloPasses[3]) return;

    const handsSnapshot = soloHands;
    const picksSnapshot = [soloPasses[0], soloPasses[1], soloPasses[2], soloPasses[3]];
    const humanPassedCard = handsSnapshot[0].find((c) => c.id === picksSnapshot[0]);

    setPassingAnim(true);
    playCardSlide();
    setStatusToast('Sab pate clockwise ghoom rahe hain...');

    if (passAdvanceTimerRef.current) {
      window.clearTimeout(passAdvanceTimerRef.current);
    }

    passAdvanceTimerRef.current = window.setTimeout(() => {
      passAdvanceTimerRef.current = null;
      try {
        const prevHumanIds = new Set(handsSnapshot[0].map((c) => c.id));
        const { nextHands, trace } = applyClockwisePass(handsSnapshot, picksSnapshot);

        // Update bot incoming memory
        trace.forEach((tr) => {
          if (tr.toSeat > 0) {
            const mem = botMemoryRef.current[tr.toSeat] || { receivedCounts: {} };
            const counts = { ...(mem.receivedCounts || {}) };
            counts[tr.card.role] = (counts[tr.card.role] || 0) + 1;
            botMemoryRef.current[tr.toSeat] = { ...mem, receivedCounts: counts };
          }
        });

        const incomingHuman = nextHands[0].find((c) => !prevHumanIds.has(c.id));
        setLastReceivedCardId(incomingHuman?.id || null);
        if (humanPassedCard) setLastPassedRole(humanPassedCard.role);
        setSoloHands(nextHands);
        setSoloPasses({});
        setSelectedCardId(null);
        setMyLockedCardId(null);
        setSoloRound((r) => r + 1);
        setStatusToast(
          incomingHuman
            ? `Naya patta mila: ${KING_ROLE_META[incomingHuman.role].label}!`
            : 'Agla round shuru!'
        );
      } catch {
        setSoloPasses({});
        setMyLockedCardId(null);
      } finally {
        setPassingAnim(false);
      }
    }, 500);
  }, [mode, soloPasses, soloHands, soloWinner, passingAnim]);

  // ========== ONLINE ROOM HOST BOT & ROUND ENGINE ==========
  const onlinePlayersSorted = useMemo<SeatInfo[]>(() => {
    if (!activeRoom) return [];
    return Object.entries(activeRoom.players || {})
      .map(([id, p]) => ({
        id,
        name: p.name,
        seat: p.seat,
        accent: p.accent,
        isBot: Boolean(p.isBot),
        wins: p.wins || 0,
        tableName: p.tableName || 'Table 1',
        botStyle: p.botStyle,
      }))
      .sort((a, b) => a.seat - b.seat);
  }, [activeRoom]);

  const myOnlinePlayer = onlinePlayersSorted.find((p) => p.id === playerId) || null;
  const isOnlineHost = activeRoom ? activeRoom.hostId === playerId : false;

  // Detect new incoming card in Online mode and trigger slide sound/highlight
  useEffect(() => {
    if (mode !== 'online' || !activeRoom || activeRoom.status !== 'playing') return;
    const myHand = activeRoom.hands?.[playerId] || [];
    const currentKey = myHand.map((c) => c.id).sort().join(',');

    if (activeRoom.round !== onlinePrevRoundRef.current) {
      const oldIds = new Set(onlinePrevHandIdsRef.current.split(',').filter(Boolean));
      const incoming = myHand.find((c) => !oldIds.has(c.id));
      setLastReceivedCardId(incoming?.id || null);
      setSelectedCardId(null);
      setMyLockedCardId(null);
      setPassingAnim(true);
      playCardSlide();
      window.setTimeout(() => setPassingAnim(false), 360);
      onlinePrevRoundRef.current = activeRoom.round;
      if (getWinningRole(myHand)) {
        playSetReadyChime();
      } else if (incoming) {
        setStatusToast(`Naya patta mila: ${KING_ROLE_META[incoming.role].label}!`);
      }
    }
    onlinePrevHandIdsRef.current = currentKey;
  }, [mode, activeRoom?.round, activeRoom?.hands, activeRoom?.status, playerId]);

  // Clear local lock if RTDB cleared passes for new round
  useEffect(() => {
    if (mode !== 'online' || !activeRoom) return;
    if (!activeRoom.passes?.[playerId] && myLockedCardId) {
      setMyLockedCardId(null);
    }
  }, [mode, activeRoom?.passes, playerId]);

  // Host plays bot passes + resolves clockwise advance + bot auto-claim in Online rooms
  useEffect(() => {
    if (mode !== 'online' || !activeRoom || !isOnlineHost || activeRoom.status !== 'playing') {
      return;
    }

    const passes = activeRoom.passes || {};
    const handsMap = activeRoom.hands || {};

    // Check if any player currently holds 4 identical cards
    const winnerCandidates = onlinePlayersSorted
      .map((p) => ({ player: p, role: getWinningRole(handsMap[p.id] || []) }))
      .filter((x): x is { player: SeatInfo; role: KingCardRole } => x.role !== null);

    if (winnerCandidates.length > 0) {
      const botWinner = winnerCandidates.find((w) => w.player.isBot);
      if (botWinner && !onlineBotClaimTimerRef.current) {
        onlineBotClaimTimerRef.current = window.setTimeout(() => {
          onlineBotClaimTimerRef.current = null;
          claimKingVictory({
            roomId: activeRoom.id,
            winnerId: botWinner.player.id,
            winnerName: botWinner.player.name,
            winningRole: botWinner.role,
            isBot: true,
          });
        }, getBotClaimDelayMs(botWinner.player.botStyle || 'strategist'));
      }
      return;
    }

    if (onlineBotClaimTimerRef.current) {
      window.clearTimeout(onlineBotClaimTimerRef.current);
      onlineBotClaimTimerRef.current = null;
    }

    // Have host auto-pick passes for all bots that haven't locked yet
    const missingBots = onlinePlayersSorted.filter((p) => p.isBot && !passes[p.id]);
    const botKey = `${activeRoom.id}_${activeRoom.matchNumber}_${activeRoom.round}`;
    if (missingBots.length > 0 && onlineBotPassLockRef.current !== botKey) {
      onlineBotPassLockRef.current = botKey;
      const t = window.setTimeout(() => {
        const botPasses: Record<string, string> = {};
        missingBots.forEach((bot) => {
          const hand = handsMap[bot.id] || [];
          if (hand.length === 4) {
            const pick = chooseSmartBotPass(hand, bot.botStyle || 'strategist');
            botPasses[bot.id] = pick.id;
          }
        });
        submitKingBotPasses(activeRoom.id, botPasses);
      }, 620);
      return () => window.clearTimeout(t);
    }

    // Once all 4 seats submitted a pass -> atomically advance clockwise!
    const allLocked =
      onlinePlayersSorted.length === KING_ROOM_CAPACITY &&
      onlinePlayersSorted.every((p) => Boolean(passes[p.id]));

    if (allLocked && onlineAdvanceLockRef.current !== activeRoom.round) {
      onlineAdvanceLockRef.current = activeRoom.round;
      const t = window.setTimeout(() => {
        try {
          const handsArr = onlinePlayersSorted.map((p) => handsMap[p.id] || []);
          const pickIds = onlinePlayersSorted.map((p) => passes[p.id]);
          const { nextHands, trace } = applyClockwisePass(handsArr, pickIds);
          const nextHandsMap: Record<string, KingCard[]> = {};
          onlinePlayersSorted.forEach((p, idx) => {
            nextHandsMap[p.id] = nextHands[idx];
          });
          commitKingRoundAdvance({
            roomId: activeRoom.id,
            nextRound: (activeRoom.round || 1) + 1,
            nextHands: nextHandsMap,
            lastTrace: trace.map((tr) => ({
              seat: tr.fromSeat,
              toSeat: tr.toSeat,
              cardId: tr.card.id,
              role: tr.card.role,
            })),
          });
        } catch {
          onlineAdvanceLockRef.current = -1;
        }
      }, 420);
      return () => window.clearTimeout(t);
    }
  }, [mode, activeRoom, isOnlineHost, onlinePlayersSorted]);

  // Reset online round lock when round changes
  useEffect(() => {
    if (activeRoom?.round) {
      if (onlineAdvanceLockRef.current !== activeRoom.round) {
        onlineAdvanceLockRef.current = -1;
      }
    }
  }, [activeRoom?.round]);

  // Derive unified table view data for either Solo or Online!
  const isPlayingTable =
    mode === 'solo' || (mode === 'online' && activeRoom && activeRoom.status !== 'waiting');

  const viewerSeat = mode === 'solo' ? 0 : myOnlinePlayer?.seat ?? 0;

  const seatsList: SeatInfo[] = useMemo(() => {
    if (mode === 'solo') {
      return [
        {
          id: playerId,
          name: nameInput.trim() || playerName || 'Aap',
          seat: 0,
          accent: '#F59E0B',
          isBot: false,
          wins: soloWins[0],
          tableName: tableInput || tableName,
        },
        ...KING_BOT_PROFILES.map((b) => ({
          id: b.id,
          name: b.name,
          seat: b.seat,
          accent: b.accent,
          isBot: true,
          wins: soloWins[b.seat],
          tableName: b.tagline,
          botStyle: b.style,
        })),
      ];
    }
    return onlinePlayersSorted;
  }, [mode, playerId, nameInput, playerName, tableInput, tableName, soloWins, onlinePlayersSorted]);

  const rawMyHand: KingCard[] = useMemo(() => {
    if (mode === 'solo') return soloHands[0] || [];
    if (mode === 'online' && activeRoom?.hands) {
      return activeRoom.hands[playerId] || [];
    }
    return [];
  }, [mode, soloHands, activeRoom?.hands, playerId]);

  const sortedMyHand = useMemo(() => sortHandByRole(rawMyHand), [rawMyHand]);
  const myRoleCounts = useMemo(() => getRoleCounts(rawMyHand), [rawMyHand]);
  const myWinningRole = useMemo(() => getWinningRole(rawMyHand), [rawMyHand]);

  const currentRoundNumber = mode === 'solo' ? soloRound : activeRoom?.round || 1;
  const currentMatchNumber = mode === 'solo' ? soloMatchNum : activeRoom?.matchNumber || 1;

  const getSeatLocked = (seatInfo: SeatInfo): boolean => {
    if (mode === 'solo') return Boolean(soloPasses[seatInfo.seat]);
    return Boolean(activeRoom?.passes?.[seatInfo.id]);
  };

  const lockedCount = seatsList.filter((s) => getSeatLocked(s)).length;

  const activeWinner: MatchWinner | null = useMemo(() => {
    if (mode === 'solo') return soloWinner;
    if (mode === 'online' && activeRoom?.status === 'finished' && activeRoom.winnerId) {
      const winnerSeat = onlinePlayersSorted.find((p) => p.id === activeRoom.winnerId);
      const role = activeRoom.winningRole || 'king';
      return {
        id: activeRoom.winnerId,
        name: activeRoom.winnerName || winnerSeat?.name || 'Winner',
        role,
        isBot: Boolean(winnerSeat?.isBot),
        cards:
          activeRoom.hands?.[activeRoom.winnerId] ||
          [0, 1, 2, 3].map((i) => ({ id: `${role}_${i}`, role })),
        rewardedPoint: Boolean(activeRoom.rewardAwarded && !winnerSeat?.isBot),
      };
    }
    return null;
  }, [mode, soloWinner, activeRoom, onlinePlayersSorted]);

  const activeMyLockedId =
    mode === 'solo' ? soloPasses[0] || null : activeRoom?.passes?.[playerId] || myLockedCardId;

  // Handle selecting or double-tapping a card to pass
  const handleSelectCard = (card: KingCard) => {
    unlockAudio();
    if (passingAnim || activeWinner || activeMyLockedId) return;
    if (selectedCardId === card.id) {
      // Double tap locks card straight away for fast smooth play!
      handleLockPass(card.id);
      return;
    }
    setSelectedCardId(card.id);
    playCardFlip();
  };

  const handleLockPass = async (overrideId?: string) => {
    unlockAudio();
    const cardId = overrideId || selectedCardId;
    if (!cardId || activeWinner || passingAnim || activeMyLockedId) return;
    playCardLock();
    setMyLockedCardId(cardId);
    setSelectedCardId(cardId);

    if (mode === 'solo') {
      setSoloPasses((prev) => ({ ...prev, 0: cardId }));
      setStatusToast('Patta lock ho gaya! Baqi seats ready ho rahi hain...');
      return;
    }

    if (mode === 'online' && activeRoom) {
      await submitKingPass({
        roomId: activeRoom.id,
        playerId,
        cardId,
      });
      setStatusToast('Patta lock ho gaya! Sab lock honay par clockwise pass hoga.');
    }
  };

  const handleClaimWin = async () => {
    unlockAudio();
    if (!myWinningRole || activeWinner) return;
    playClaimSlam();

    if (mode === 'solo') {
      clearSoloTimers();
      playVictoryFanfare();
      setSoloWins((prev) => prev.map((w, idx) => (idx === 0 ? w + 1 : w)));
      setSoloWinner({
        id: playerId,
        name: nameInput.trim() || playerName || 'Aap',
        role: myWinningRole,
        isBot: false,
        cards: sortedMyHand,
        rewardedPoint: false,
      });
      return;
    }

    if (mode === 'online' && activeRoom) {
      const won = await claimKingVictory({
        roomId: activeRoom.id,
        winnerId: playerId,
        winnerName: nameInput.trim() || playerName || 'Player',
        winningRole: myWinningRole,
        isBot: false,
      });
      if (won) playVictoryFanfare();
    }
  };

  // Keyboard shortcuts: 1-4 select cards, Enter/Space lock or claim win!
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (mode === 'lobby' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        startSoloMatch(false);
        return;
      }

      if (!isPlayingTable || activeWinner) return;

      if (e.key >= '1' && e.key <= '4') {
        const idx = Number(e.key) - 1;
        const card = sortedMyHand[idx];
        if (card) {
          e.preventDefault();
          handleSelectCard(card);
        }
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (myWinningRole) {
          handleClaimWin();
        } else if (selectedCardId && !activeMyLockedId) {
          handleLockPass(selectedCardId);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, isPlayingTable, activeWinner, sortedMyHand, myWinningRole, selectedCardId, activeMyLockedId]);

  // Online lobby actions
  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudio();
    setLobbyError(null);
    const cleanName = nameInput.trim() || 'Player';
    const cleanTable = tableInput.trim() || 'Table 1';
    onChangeIdentity(cleanName, cleanTable);
    setBusy(true);
    try {
      const created = await createKingRoom({
        roomName: roomNameInput,
        playerId,
        playerName: cleanName,
        tableName: cleanTable,
      });
      setPendingRoom(created);
      setActiveRoomId(created.id);
      setRoomNameInput('');
      setMode('online');
      setStatusToast('Room tayar hai! Doston ka wait karo ya foran bots ke sath start karo.');
    } catch {
      setLobbyError('Room banate waqt masla aaya. Dobara try karein.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (room: KingRoom) => {
    unlockAudio();
    setLobbyError(null);
    const cleanName = nameInput.trim() || 'Player';
    const cleanTable = tableInput.trim() || 'Table 1';
    onChangeIdentity(cleanName, cleanTable);
    setBusy(true);
    try {
      const res = await joinKingRoom({
        room,
        playerId,
        playerName: cleanName,
        tableName: cleanTable,
      });
      if (!res.ok) {
        setLobbyError(res.error || 'Join nahi ho saka.');
        return;
      }
      setPendingRoom(res.room || room);
      setActiveRoomId(room.id);
      setMode('online');
    } finally {
      setBusy(false);
    }
  };

  const handleStartOnlineNow = async () => {
    if (!activeRoom) return;
    unlockAudio();
    setBusy(true);
    try {
      const started = await startKingRoomNow(activeRoom.id, activeRoom, true);
      if (started) {
        setPendingRoom(started);
      }
      playCardSlide();
    } finally {
      setBusy(false);
    }
  };

  const handleExitToLobby = async () => {
    clearSoloTimers();
    if (mode === 'online' && activeRoom) {
      await leaveKingRoom(activeRoom.id, playerId);
    }
    setActiveRoomId(null);
    setPendingRoom(null);
    setSoloWinner(null);
    setSelectedCardId(null);
    setMyLockedCardId(null);
    setPassingAnim(false);
    setMode('lobby');
  };

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    if (next) {
      unlockAudio();
      playCardFlip();
    }
  };

  const seatByPos = useMemo(() => {
    const map: Partial<Record<'bottom' | 'right' | 'top' | 'left', SeatInfo>> = {};
    seatsList.forEach((s) => {
      const pos = getRelativeTableSeat(s.seat, viewerSeat);
      map[pos] = s;
    });
    return map;
  }, [seatsList, viewerSeat]);

  // Short readable summary of player's hand sets
  const myHandSummary = useMemo(() => {
    const triples = KING_ROLES.find((r) => myRoleCounts[r] === 3);
    if (myWinningRole) {
      return `4 ${KING_ROLE_META[myWinningRole].label} pure! Foran Jeet Gya dabao!`;
    }
    if (triples) {
      return `3 ${KING_ROLE_META[triples].label} jama! Sirf 1 aur chahiye!`;
    }
    return KING_ROLES.filter((r) => myRoleCounts[r] > 0)
      .map((r) => `${myRoleCounts[r]} ${KING_ROLE_META[r].label}`)
      .join(' · ');
  }, [myRoleCounts, myWinningRole]);

  // ========== RENDER: LOBBY ==========
  if (mode === 'lobby') {
    const waitingRooms = rooms.filter((r) => r.status === 'waiting' || r.players?.[playerId]);

    return (
      <div className="space-y-6">
        {/* Hero Card Table Stage */}
        <section className="group relative rounded-3xl overflow-hidden border-2 border-[#5B3620] bg-[#0B2D20] shadow-2xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-6 relative bg-[#082117]">
              <TypographicDeckHero compact />
            </div>

            <div className="lg:col-span-6 p-6 sm:p-7 flex flex-col justify-center gap-5 bg-[#0B2D20]">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#FCD34D]">
                <Crown className="w-4 h-4 shrink-0" />
                <span>4 Players · 16 Cards · Classic Desi Game</span>
              </div>

              <div className="space-y-2">
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-white leading-tight [text-wrap:balance]">
                  King Police Chor Gal
                </h1>
                <p className="text-sm text-[#D1E7DC] leading-relaxed">
                  4 King, 4 Police, 4 Chor aur 4 Gal ke pate sab mein 4-4 baantay jate hain. Har round mein 1 bekaar patta aage pass karo — jo pehle ek jaise 4 pate pura kare, wo jeet jata hai!
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5">
                <button
                  type="button"
                  data-start="true"
                  onClick={() => startSoloMatch(false)}
                  className="btn-sheen flex-1 min-w-[180px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-[#D97706] hover:bg-[#F59E0B] text-white font-display text-sm sm:text-[15px] font-bold shadow-lg shadow-amber-950/40 cursor-pointer transition-transform active:scale-[0.98] whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current shrink-0" />
                  <span>Bots ke Sath Khelo</span>
                </button>
                <button
                  type="button"
                  onClick={scrollToOnlineSection}
                  className="flex-1 min-w-[155px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl border border-[#FCD34D]/75 bg-white/5 hover:bg-white/15 text-[#FDE68A] font-display text-sm sm:text-[15px] font-bold cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Users className="w-4 h-4 shrink-0" />
                  <span>Online Khelo</span>
                </button>
              </div>

              {/* Bot Difficulty Selector */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-xs font-medium text-[#A7F3D0] whitespace-nowrap">
                  Bots Level:
                </span>
                <div className="flex items-center gap-1 p-1 rounded-xl bg-black/30 border border-white/10">
                  {(['normal', 'fast', 'pro'] as KingBotDifficulty[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setBotDifficulty(lvl)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                        botDifficulty === lvl
                          ? 'bg-[#D97706] text-white shadow'
                          : 'text-[#D1E7DC] hover:text-white'
                      }`}
                    >
                      {KING_DIFFICULTY_META[lvl].label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Mini 4-Card Showcase */}
        <section aria-label="Char kism ke pate" className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          {KING_ROLES.map((role) => {
            const meta = KING_ROLE_META[role];
            return (
              <div
                key={role}
                className="bg-[#1C1613] border border-[#342821] rounded-2xl p-3 flex items-center gap-3 hover:-translate-y-0.5 transition-transform"
              >
                <TypographicCardArt role={role} size="xs" />
                <div className="min-w-0">
                  <p className="font-display text-base font-bold text-white leading-tight">
                    {meta.label}
                  </p>
                  <p className="text-xs text-[#D6CFC5] mt-0.5">4 pate · {meta.subLabel}</p>
                </div>
              </div>
            );
          })}
        </section>

        {/* Online Multiplayer Setup */}
        <section
          ref={onlineSectionRef}
          id="online-rooms"
          className={`grid grid-cols-1 lg:grid-cols-12 gap-5 rounded-3xl transition-all duration-500 ${
            highlightOnline ? 'ring-2 ring-[#FCD34D] p-2 -m-2 bg-[#1A1510]/60' : ''
          }`}
        >
          {/* Create Room Form */}
          <form
            onSubmit={handleCreateRoom}
            className="lg:col-span-5 bg-[#1B1512] border border-[#342821] rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-[#FCD34D]" />
                <span>Online Room Banao</span>
              </h2>
              <span className="text-[11px] font-medium text-[#A7F3D0]">
                {syncState === 'live' ? 'Live' : syncState === 'connecting' ? 'Connecting...' : 'Offline'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#D6CFC5]">Apka Naam</span>
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  maxLength={24}
                  placeholder="Ali"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#120D0B] border border-[#3D2F27] text-sm text-white placeholder-[#7A7068] focus:outline-none focus:border-[#F59E0B]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#D6CFC5]">Table Number</span>
                <input
                  type="text"
                  value={tableInput}
                  onChange={(e) => setTableInput(e.target.value)}
                  maxLength={18}
                  placeholder="Table 1"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#120D0B] border border-[#3D2F27] text-sm text-white placeholder-[#7A7068] focus:outline-none focus:border-[#F59E0B]"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#D6CFC5]">Room ka Naam (optional)</span>
              <input
                type="text"
                value={roomNameInput}
                onChange={(e) => setRoomNameInput(e.target.value)}
                maxLength={28}
                placeholder="Doston Ki Table"
                className="w-full px-3 py-2.5 rounded-xl bg-[#120D0B] border border-[#3D2F27] text-sm text-white placeholder-[#7A7068] focus:outline-none focus:border-[#F59E0B]"
              />
            </label>

            {lobbyError && (
              <p className="text-xs font-medium text-[#FCA5A5] bg-[#451A1A] border border-[#991B1B] rounded-xl px-3 py-2">
                {lobbyError}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-[#0F5132] hover:bg-[#146C43] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors"
            >
              {busy ? 'Room Ban Raha Hai...' : 'Online Room Create Karo'}
            </button>
            <p className="text-[11px] text-[#A89F96]">
              Online jeetne par +{KING_WIN_REWARD_POINTS} loyalty point apke account mein add hoga.
            </p>
          </form>

          {/* Live Online Rooms List */}
          <div className="lg:col-span-7 bg-[#1B1512] border border-[#342821] rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-white">Live Online Rooms</h2>
              <span className="text-xs font-mono text-[#D6CFC5] tabular-nums">
                {waitingRooms.length} active
              </span>
            </div>

            {waitingRooms.length === 0 ? (
              <div className="flex-1 min-h-[160px] rounded-xl border border-dashed border-[#3D2F27] flex flex-col items-center justify-center text-center p-6 gap-2">
                <Crown className="w-7 h-7 text-[#6A5A4D]" />
                <p className="text-sm font-semibold text-[#D6CFC5]">
                  Abhi koi live room nahi hai
                </p>
                <p className="text-xs text-[#9C9086] max-w-xs">
                  Side se apna Online Room banao ya upar se foran 3 Smart Bots ke sath game shuru karo!
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[280px] overflow-y-auto pr-1">
                {waitingRooms.map((room) => {
                  const pCount = Object.keys(room.players || {}).length;
                  const alreadyIn = Boolean(room.players?.[playerId]);
                  const full = pCount >= KING_ROOM_CAPACITY && !alreadyIn;
                  return (
                    <div
                      key={room.id}
                      className="rounded-xl bg-[#120D0B] border border-[#332720] p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-display text-base font-bold text-white truncate">
                          {room.name}
                        </p>
                        <p className="text-xs text-[#A89F96] truncate">
                          Host: {room.createdBy} ·{' '}
                          <span className="font-mono text-[#FCD34D] tabular-nums">
                            {pCount}/{KING_ROOM_CAPACITY}
                          </span>{' '}
                          · {room.status === 'waiting' ? 'Waiting' : 'Live'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy || full}
                        onClick={() => handleJoinRoom(room)}
                        className="px-4 py-2 rounded-lg bg-[#D97706] hover:bg-[#F59E0B] disabled:opacity-40 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                      >
                        {alreadyIn ? 'Wapas Jao' : full ? 'Full' : 'Join'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    );
  }

  // ========== RENDER: ONLINE WAITING ROOM ==========
  if (mode === 'online' && activeRoom && activeRoom.status === 'waiting') {
    const filledCount = onlinePlayersSorted.length;
    return (
      <section className="rounded-3xl border-2 border-[#5B3620] bg-[#0E2F23] p-6 sm:p-8 space-y-6 shadow-2xl">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="text-xs font-semibold text-[#FCD34D]">Online Waiting Room</p>
            <h1 className="font-display text-3xl font-bold text-white mt-1">{activeRoom.name}</h1>
            <p className="text-sm text-[#D1E7DC] mt-1">
              <span className="font-mono tabular-nums font-semibold text-white">
                {filledCount}/{KING_ROOM_CAPACITY}
              </span>{' '}
              players baithe hain — 4 pure hotay hi game khud start ho jayega!
            </p>
          </div>
          <button
            type="button"
            onClick={handleExitToLobby}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-white/20 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Exit</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          {[0, 1, 2, 3].map((seatIdx) => {
            const p = onlinePlayersSorted.find((x) => x.seat === seatIdx);
            return (
              <div
                key={seatIdx}
                className={`rounded-2xl p-4 border text-center space-y-2 ${
                  p
                    ? 'bg-[#144432] border-[#E5C17B]/65 text-white'
                    : 'bg-black/20 border-dashed border-white/20 text-[#9EC5B2]'
                }`}
              >
                <div className="text-[11px] font-mono tabular-nums text-[#FCD34D]">
                  Seat {seatIdx + 1}
                </div>
                {p ? (
                  <>
                    <div
                      className="w-11 h-11 mx-auto rounded-full flex items-center justify-center font-display font-bold text-lg text-[#140F0C]"
                      style={{ backgroundColor: p.accent }}
                    >
                      {p.name.slice(0, 1).toUpperCase()}
                    </div>
                    <p className="font-display text-sm font-bold truncate">{p.name}</p>
                    <p className="text-[11px] text-[#D1E7DC] truncate">
                      {p.id === playerId ? 'Aap' : p.tableName}
                    </p>
                  </>
                ) : (
                  <>
                    <div className="w-11 h-11 mx-auto rounded-full border border-dashed border-white/25 flex items-center justify-center">
                      <Bot className="w-5 h-5 opacity-55" />
                    </div>
                    <p className="text-xs font-medium">Khali Seat</p>
                    <p className="text-[11px] opacity-75">Bot aa sakta hai</p>
                  </>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <p className="text-xs text-[#D1E7DC]">
            Doston ko is page par la kar room <strong className="text-white">{activeRoom.name}</strong> join karwayein, ya abhi start karein:
          </p>
          {isOnlineHost && (
            <button
              type="button"
              disabled={busy}
              onClick={handleStartOnlineNow}
              className="btn-sheen inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#D97706] hover:bg-[#F59E0B] disabled:opacity-60 text-white text-sm font-bold cursor-pointer shadow-lg transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Now (Baqi Seats Bots)</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  // ========== RENDER: ACTIVE 4-SEAT ROYAL FELT CARD TABLE ==========
  const renderRivalSeat = (seatInfo: SeatInfo | undefined, labelPos: 'top' | 'left' | 'right') => {
    if (!seatInfo) return null;
    const locked = getSeatLocked(seatInfo);
    const isSide = labelPos === 'left' || labelPos === 'right';

    return (
      <div
        className={`flex flex-col items-center gap-1.5 ${
          isSide ? 'max-w-[92px] sm:max-w-[140px]' : ''
        }`}
      >
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs transition-colors ${
            locked
              ? 'bg-[#0C3526] border-[#FCD34D]/80 text-[#FCD34D]'
              : 'bg-black/35 border-white/15 text-white'
          }`}
        >
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: seatInfo.accent }}
          />
          <span className="font-semibold truncate max-w-[130px] sm:max-w-[140px]">
            {seatInfo.name}
          </span>
          <span className="hidden sm:inline font-mono text-[10px] text-[#E5C17B] tabular-nums">
            {seatInfo.wins}W
          </span>
        </div>

        {/* Face-down rival cards */}
        <div
          className={`flex items-center ${
            isSide ? '-space-x-4 sm:-space-x-5' : '-space-x-3 sm:-space-x-4'
          }`}
        >
          {[0, 1, 2, 3].map((i) => (
            <OrnateCardBack key={i} size={isSide ? 'xs' : 'sm'} />
          ))}
        </div>

        <span
          className={`text-[10px] sm:text-[11px] font-medium flex items-center gap-1 ${
            locked ? 'text-[#FCD34D]' : 'text-[#A7F3D0]'
          }`}
        >
          {locked ? (
            <>
              <CheckCircle2 className="w-3 h-3" />
              <span>Ready</span>
            </>
          ) : (
            <span>Soch rahe...</span>
          )}
        </span>
      </div>
    );
  };

  const bottomPlayer = seatByPos.bottom;

  return (
    <div className="space-y-4">
      {/* Compact Single-Row World-Matched Table Header */}
      <div className="flex items-center justify-between gap-2 bg-[#1B1512] border border-[#3B2A1F] rounded-2xl px-3 sm:px-4 py-2.5">
        <div className="flex items-center gap-2 sm:gap-3 text-xs sm:text-sm min-w-0">
          <span className="font-display font-bold text-white truncate max-w-[100px] sm:max-w-none">
            {mode === 'solo'
              ? `Bots · ${KING_DIFFICULTY_META[botDifficulty].label}`
              : activeRoom?.name || 'Online Table'}
          </span>
          <span className="text-[#6A5A4D] shrink-0">·</span>
          <span className="font-mono text-[#FCD34D] tabular-nums whitespace-nowrap shrink-0">
            M#{currentMatchNumber}
          </span>
          <span className="text-[#6A5A4D] shrink-0">·</span>
          <span className="font-mono text-[#D6CFC5] tabular-nums whitespace-nowrap shrink-0">
            Turn {currentRoundNumber}
          </span>
          <span className="hidden sm:inline text-[#6A5A4D]">·</span>
          <span className="hidden sm:inline font-mono text-[#A7F3D0] tabular-nums whitespace-nowrap">
            {lockedCount}/4 Ready
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {mode === 'solo' && (
            <button
              type="button"
              onClick={() => startSoloMatch(true)}
              aria-label="Naya deal karo"
              title="Naya Deal"
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-semibold text-[#FDE68A] cursor-pointer transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Naya Deal</span>
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            onClick={handleToggleSound}
            aria-label={soundOn ? 'Sound band karo' : 'Sound chalao'}
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-[#E5DFD3] cursor-pointer transition-colors"
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={handleExitToLobby}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-semibold text-[#D6CFC5] hover:text-white cursor-pointer transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Lobby</span>
          </button>
        </div>
      </div>

      {/* Main Walnut-Framed Emerald Velvet Felt Card Table */}
      <div className="relative rounded-[28px] p-2 sm:p-3 bg-gradient-to-b from-[#5A341E] via-[#3A2012] to-[#28150B] shadow-[0_26px_60px_-20px_rgba(0,0,0,0.85)] border border-[#7A4B2B]">
        <div
          className="relative rounded-[20px] px-3 py-5 sm:p-6 min-h-[500px] sm:min-h-[570px] flex flex-col justify-between overflow-hidden"
          style={{
            background:
              'radial-gradient(circle at 50% 44%, #176246 0%, #0E412E 52%, #07261B 100%)',
            boxShadow: 'inset 0 0 60px rgba(0,0,0,0.45)',
          }}
        >
          {/* Decorative Brass Table Lines */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-4 rounded-2xl border border-[#E5C17B]/20"
          />

          {/* Top Opponent Seat */}
          <div className="relative z-10 flex justify-center">
            {renderRivalSeat(seatByPos.top, 'top')}
          </div>

          {/* Middle Row: Left Opponent — Center Clockwise Ring — Right Opponent */}
          <div className="relative z-10 grid grid-cols-3 items-center gap-1 sm:gap-4 my-3 sm:my-4">
            <div className="flex justify-start">{renderRivalSeat(seatByPos.left, 'left')}</div>

            {/* Center Brass Compass + 4 Real Flying Card Backs */}
            <div className="flex flex-col items-center justify-center text-center relative">
              {passingAnim && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center z-20"
                >
                  <div className="absolute animate-fly-b-r"><OrnateCardBack size="xs" /></div>
                  <div className="absolute animate-fly-r-t"><OrnateCardBack size="xs" /></div>
                  <div className="absolute animate-fly-t-l"><OrnateCardBack size="xs" /></div>
                  <div className="absolute animate-fly-l-b"><OrnateCardBack size="xs" /></div>
                </div>
              )}

              <div className="relative w-24 h-24 sm:w-32 sm:h-32 rounded-full border-2 border-[#E5C17B]/45 bg-black/25 flex flex-col items-center justify-center shadow-inner">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 120 120"
                  className={`w-full h-full absolute inset-0 transition-transform duration-500 ${
                    passingAnim ? 'rotate-90 scale-105' : 'rotate-0'
                  }`}
                >
                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    fill="none"
                    stroke={passingAnim ? 'rgba(252,211,77,0.9)' : 'rgba(252,211,77,0.35)'}
                    strokeWidth={passingAnim ? '3' : '2'}
                    strokeDasharray="14 8"
                  />
                  <path d="M60 6 L68 13 L60 17 Z" fill="#FCD34D" opacity="0.95" />
                  <path d="M114 60 L107 68 L103 60 Z" fill="#FCD34D" opacity="0.95" />
                  <path d="M60 114 L52 107 L60 103 Z" fill="#FCD34D" opacity="0.95" />
                  <path d="M6 60 L13 52 L17 60 Z" fill="#FCD34D" opacity="0.95" />
                </svg>

                <span className="font-mono text-xs sm:text-sm font-bold text-[#FCD34D] tabular-nums">
                  {passingAnim ? 'PASS!' : `${lockedCount}/4`}
                </span>
                <span className="text-[10px] sm:text-xs font-medium text-[#D1E7DC] leading-tight px-2">
                  {passingAnim ? 'Ghoom Raha' : 'Clockwise'}
                </span>
              </div>
            </div>

            <div className="flex justify-end">{renderRivalSeat(seatByPos.right, 'right')}</div>
          </div>

          {/* Crisp single-line status strip below center ring (never crushes mobile grid!) */}
          {(statusToast || lastPassedRole) && !activeWinner && (
            <div className="relative z-10 flex flex-wrap items-center justify-center gap-2 -mt-1 mb-1">
              {statusToast && (
                <p className="text-[11px] sm:text-xs font-medium text-[#FDE68A] bg-black/40 border border-[#E5C17B]/25 rounded-lg px-3 py-1 text-center max-w-full">
                  {statusToast}
                </p>
              )}
              {lastPassedRole && !passingAnim && (
                <span className="text-[11px] font-medium text-[#A7F3D0]">
                  Pichla pass: {KING_ROLE_META[lastPassedRole].label} →
                </span>
              )}
            </div>
          )}

          {/* Bottom Seat: YOU (Face-up 4 Tactile Custom Cards + Action Bar) */}
          <div className="relative z-10 flex flex-col items-center gap-3 pt-2">
            {/* BIG Glowing JEET GAYA Button + Tension Drain Bar whenever player holds 4 identical cards! */}
            {myWinningRole && !activeWinner && (
              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleClaimWin}
                  className="btn-sheen px-8 py-3.5 rounded-2xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#1A120A] font-display text-xl sm:text-2xl font-bold shadow-[0_0_32px_rgba(245,158,11,0.85)] ring-4 ring-[#FEF3C7] cursor-pointer animate-bounce"
                >
                  JEET GAYA! (4 {KING_ROLE_META[myWinningRole].label}!)
                </button>
                {botClaimReady && (
                  <div className="w-48 h-1.5 rounded-full bg-black/50 overflow-hidden border border-[#FCD34D]/40">
                    <div className="w-full h-full bg-[#F59E0B] animate-claim-drain" />
                  </div>
                )}
              </div>
            )}

            {/* Player progress summary + pass button */}
            {!myWinningRole && !activeWinner && (
              <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-4">
                <div className="text-xs sm:text-sm font-medium text-[#D1E7DC]">
                  <span className="font-semibold text-white">
                    {bottomPlayer?.name || nameInput || 'Aap'}
                  </span>{' '}
                  <span className="text-[#E5C17B] font-mono tabular-nums">
                    ({bottomPlayer?.wins ?? 0}W)
                  </span>{' '}
                  · {myHandSummary}
                </div>

                {selectedCardId && !activeMyLockedId && !passingAnim && (
                  <button
                    type="button"
                    onClick={() => handleLockPass()}
                    className="btn-sheen inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#D97706] hover:bg-[#F59E0B] text-white text-xs sm:text-sm font-bold shadow-lg cursor-pointer transition-transform active:scale-95 whitespace-nowrap"
                  >
                    <span>Pass Karo</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                {activeMyLockedId && !passingAnim && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FCD34D]">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Pass Locked ✓</span>
                  </span>
                )}
              </div>
            )}

            {/* Your 4 Large Interactive Royal Cards */}
            <div
              className={`flex items-end justify-center gap-2 sm:gap-4 pt-3 pb-1 transition-all duration-300 ${
                passingAnim ? 'scale-95 opacity-80' : 'scale-100 opacity-100'
              }`}
            >
              {sortedMyHand.map((card) => (
                <PlayingCardFace
                  key={card.id}
                  card={card}
                  size="lg"
                  selected={selectedCardId === card.id || activeMyLockedId === card.id}
                  isNewIncoming={lastReceivedCardId === card.id}
                  locked={Boolean(activeMyLockedId)}
                  disabled={Boolean(activeMyLockedId || passingAnim || activeWinner)}
                  countInHand={myRoleCounts[card.role]}
                  onClick={() => handleSelectCard(card)}
                />
              ))}
            </div>

            {!activeWinner && (
              <p className="text-[11px] text-[#A7F3D0]/85 text-center">
                Patta tap karke select karo aur dobara tap ya <strong>Pass Karo</strong> dabao · Keys: 1–4 &amp; Enter
              </p>
            )}
          </div>

          {/* Victory / Round Summary Modal Overlay */}
          {activeWinner && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Match result"
              className="absolute inset-0 z-30 bg-[#071D14]/88 flex items-center justify-center p-4"
            >
              <div className="w-full max-w-md rounded-3xl bg-[#1A1410] border-2 border-[#E5C17B] p-6 text-center space-y-5 shadow-2xl">
                <div className="w-14 h-14 mx-auto rounded-full bg-[#D97706]/20 border border-[#FCD34D] flex items-center justify-center">
                  <Trophy className="w-7 h-7 text-[#FCD34D]" />
                </div>

                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#FCD34D]">
                    {activeWinner.id === playerId ? 'Mubarak Ho! Aap Jeet Gaye!' : 'Round Khatam!'}
                  </p>
                  <h2 className="font-display text-3xl font-bold text-white leading-tight">
                    {activeWinner.name} Jeeta!
                  </h2>
                  <p className="text-sm text-[#D6CFC5]">
                    4 <strong className="text-[#FCD34D]">{KING_ROLE_META[activeWinner.role].label}</strong> ka set sab se pehle pura kiya!
                  </p>
                  {activeWinner.rewardedPoint && (
                    <p className="text-xs font-semibold text-[#6EE7B7] pt-1">
                      +{KING_WIN_REWARD_POINTS} Loyalty Point account mein add ho gaya!
                    </p>
                  )}
                </div>

                {/* Winner's 4 Matching Cards Fanned */}
                <div className="flex items-center justify-center -space-x-3 sm:-space-x-2 py-1">
                  {activeWinner.cards.slice(0, 4).map((c, idx) => (
                    <div
                      key={c.id}
                      style={{
                        transform: `rotate(${(idx - 1.5) * 6}deg)`,
                      }}
                    >
                      <PlayingCardFace card={c} size="sm" />
                    </div>
                  ))}
                </div>

                {/* Compact Round Scoreboard */}
                <div className="grid grid-cols-2 gap-2 text-left bg-black/35 rounded-xl p-3 border border-white/10">
                  {seatsList.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 text-xs px-1">
                      <span className="truncate text-[#E5DFD3]">{s.name}</span>
                      <span className="font-mono font-bold text-[#FCD34D] tabular-nums">
                        {s.wins} {s.wins === 1 ? 'win' : 'wins'}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    data-start="true"
                    onClick={() => {
                      if (mode === 'solo') {
                        startSoloMatch(true);
                      } else if (activeRoom && isOnlineHost) {
                        startKingNextMatch(activeRoom.id, activeRoom);
                      }
                    }}
                    disabled={mode === 'online' && !isOnlineHost}
                    className="btn-sheen flex-1 inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#D97706] hover:bg-[#F59E0B] disabled:opacity-50 text-white text-sm font-bold cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>
                      {mode === 'online' && !isOnlineHost ? 'Host Ka Wait' : 'Agla Round Khelo'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExitToLobby}
                    className="px-4 py-3 rounded-xl border border-white/20 text-xs font-semibold text-[#D6CFC5] hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
                  >
                    Lobby
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Warning banner if a bot just completed 4 of a kind */}
      {botClaimReady && !activeWinner && !myWinningRole && (
        <p className="text-center text-xs font-semibold text-[#FDE68A]">
          Kisi rival ke 4 pate pure ho rahe hain — tez khelna!
        </p>
      )}
    </div>
  );
}
