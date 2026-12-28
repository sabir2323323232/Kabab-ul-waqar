import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Bot,
  Coins,
  Crown,
  Gift,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  ShoppingBag,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  PoolBall,
  PoolBallGroup,
  PoolMode,
  PoolPlayer,
  PoolProfile,
  PoolRoom,
  PoolTeamId,
  SyncState,
} from '../../types/models';
import {
  applyMatchOutcome,
  computeLevelFromTotalXp,
  getEffectiveCueStats,
  getModeCapacity,
  getPoolChalk,
  getPoolCue,
  getPoolTable,
  getTeamForPoolSeat,
  getTurnDurationSec,
  POOL_BOT_NAMES,
  POOL_CITIES,
  POOL_SEAT_ACCENTS,
} from '../../game/poolCatalog';
import {
  BALL_COLORS,
  createStandardRack,
  ShotResolution,
} from '../../game/poolPhysics';
import { poolAudio } from '../../game/poolAudio';
import {
  awardPoolMatchWinLoyalty,
  broadcastPoolShot,
  claimDailyPoolBonus,
  commitPoolTurnState,
  createPoolRoom,
  getSavedPoolProfile,
  getTodayKey,
  joinPoolRoom,
  leavePoolRoom,
  savePoolProfile,
  startPoolRoomNow,
  subscribePoolProfile,
  subscribePoolRooms,
} from '../../services/realtimeStore';
import { PoolCanvas } from './PoolCanvas';
import { PoolShopView } from './PoolShopView';

type HubTab = 'play' | 'online' | 'shop' | 'stats';

interface PoolGameHubProps {
  playerId: string;
  playerName: string;
  tableName: string;
  initialTab?: HubTab;
  initialMode?: PoolMode;
  autoStartOffline?: boolean;
}

interface MatchSummary {
  won: boolean;
  title: string;
  subtitle: string;
  coinsDelta: number;
  xpGained: number;
  ballsPotted: number;
  leveledUp: boolean;
  newLevel: number;
  levelUpBonusCoins: number;
  loyaltyBonus: boolean;
}

export function PoolGameHub({
  playerId,
  playerName,
  tableName,
  initialTab = 'play',
  initialMode = '1v1',
  autoStartOffline = false,
}: PoolGameHubProps) {
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [profile, setProfile] = useState<PoolProfile>(() => getSavedPoolProfile(playerId));
  const [selectedMode, setSelectedMode] = useState<PoolMode>(initialMode);
  const [selectedCityId, setSelectedCityId] = useState<string>('friendly');
  const [botDifficulty, setBotDifficulty] = useState<'easy' | 'medium' | 'pro'>('medium');
  const [displayName, setDisplayName] = useState<string>(playerName || 'Guest Player');
  const [roomNameInput, setRoomNameInput] = useState<string>('');
  const [rooms, setRooms] = useState<PoolRoom[]>([]);
  const [syncState, setSyncState] = useState<SyncState>('connecting');
  const [activeRoom, setActiveRoom] = useState<PoolRoom | null>(null);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  // Match State (shared between offline & online)
  const [inMatch, setInMatch] = useState<boolean>(false);
  const [isOfflineMatch, setIsOfflineMatch] = useState<boolean>(true);
  const [matchMode, setMatchMode] = useState<PoolMode>('1v1');
  const [matchCityId, setMatchCityId] = useState<string>('friendly');
  const [balls, setBalls] = useState<PoolBall[]>(() => createStandardRack());
  const [ballsSyncKey, setBallsSyncKey] = useState<string>('init_0');
  const [players, setPlayers] = useState<Record<string, Omit<PoolPlayer, 'id'>>>({});
  const [turnSeat, setTurnSeat] = useState<number>(0);
  const [ballInHand, setBallInHand] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('Break Shot lagao!');
  const [timeLeft, setTimeLeft] = useState<number>(30);
  const [spinX, setSpinX] = useState<number>(0);
  const [spinY, setSpinY] = useState<number>(0);
  const [muted, setMuted] = useState<boolean>(false);
  const [paused, setPaused] = useState<boolean>(false);
  const [matchSummary, setMatchSummary] = useState<MatchSummary | null>(null);
  const [myPottedCount, setMyPottedCount] = useState<number>(0);
  const [mobilePower, setMobilePower] = useState<number>(0.78);
  const [currentPower, setCurrentPower] = useState<number>(0);

  const shotSeqRef = useRef<number>(0);
  const powerTriggerRef = useRef<((power01: number) => void) | null>(null);
  const autoStartedRef = useRef<boolean>(false);
  const rewardHandledRoomRef = useRef<string | null>(null);

  const lvInfo = useMemo(() => computeLevelFromTotalXp(profile.xp), [profile.xp]);
  const equippedCue = useMemo(() => getPoolCue(profile.equippedCueId), [profile.equippedCueId]);
  const equippedTable = useMemo(() => getPoolTable(profile.equippedTableId), [profile.equippedTableId]);
  const equippedChalk = useMemo(() => getPoolChalk(profile.equippedChalkId), [profile.equippedChalkId]);
  const effectiveStats = useMemo(
    () => getEffectiveCueStats(profile.equippedCueId, profile.equippedChalkId),
    [profile.equippedCueId, profile.equippedChalkId]
  );

  // Sync display name once customer profile resolves
  useEffect(() => {
    if (playerName && displayName === 'Guest Player') {
      setDisplayName(playerName);
    }
  }, [playerName, displayName]);

  // Subscribe to Pool profile & live rooms
  useEffect(() => {
    const unsubProfile = subscribePoolProfile(playerId, (p) => setProfile(p));
    const unsubRooms = subscribePoolRooms((list, sync) => {
      setRooms(list);
      setSyncState(sync);
    });
    return () => {
      unsubProfile();
      unsubRooms();
    };
  }, [playerId]);

  // Keep active online room synced with Firebase RTDB snapshots
  useEffect(() => {
    if (!activeRoom || isOfflineMatch) return;
    const live = rooms.find((r) => r.id === activeRoom.id);
    if (!live) return;
    setActiveRoom(live);

    if (live.status === 'playing' && !inMatch) {
      setInMatch(true);
      setMatchMode(live.mode);
      setPlayers(live.players || {});
      setBalls(live.balls || createStandardRack());
      setTurnSeat(live.turnSeat ?? 0);
      setBallInHand(Boolean(live.ballInHand));
      setStatusMessage(live.lastMessage || 'Break Shot lagao!');
      setBallsSyncKey(`rtdb_${live.shotSeq}_${live.turnSeat}_${live.turnStartedAt}`);
      setMatchSummary(null);
      setMyPottedCount(0);
      setPaused(false);
    } else if (live.status === 'playing' && inMatch) {
      setPlayers(live.players || {});
      setTurnSeat(live.turnSeat ?? 0);
      setBallInHand(Boolean(live.ballInHand));
      if (live.lastMessage) setStatusMessage(live.lastMessage);
      // Only snap balls if it's a fresh turn update or no shot just started locally
      if (live.balls) {
        setBalls(live.balls);
        setBallsSyncKey(`rtdb_${live.shotSeq}_${live.turnSeat}_${live.turnStartedAt}`);
      }
    } else if (live.status === 'finished' && inMatch && rewardHandledRoomRef.current !== live.id) {
      rewardHandledRoomRef.current = live.id;
      const myPlayer = live.players?.[playerId];
      const won =
        live.mode === '2v2'
          ? Boolean(myPlayer && myPlayer.team === live.winnerTeam)
          : live.winnerId === playerId;
      finishMatchLocally({
        won,
        winnerLabel: live.winnerName || (won ? displayName : 'Opponent'),
        isOnline: true,
        entryCoins: live.entryCoins || 0,
        potCoins: live.potCoins || 0,
      });
    }
  }, [rooms, activeRoom, inMatch, isOfflineMatch, playerId, displayName]);

  // Body data-state for clean testability
  useEffect(() => {
    document.body.dataset.state = matchSummary
      ? 'gameover'
      : paused
      ? 'paused'
      : inMatch
      ? 'playing'
      : 'lobby';
  }, [inMatch, paused, matchSummary]);

  // Auto-start offline match if ?autostart=1
  useEffect(() => {
    if (autoStartOffline && !autoStartedRef.current && !inMatch) {
      autoStartedRef.current = true;
      startOfflineMatch(initialMode, 'friendly');
    }
  }, [autoStartOffline, inMatch, initialMode]);

  // Turn countdown timer
  const turnDur = getTurnDurationSec(effectiveStats);
  useEffect(() => {
    if (!inMatch || paused || matchSummary) return;
    setTimeLeft(turnDur);
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [inMatch, turnSeat, ballsSyncKey, paused, matchSummary, turnDur]);

  function updateProfile(next: PoolProfile) {
    setProfile(next);
    savePoolProfile(next).catch(() => {});
  }

  function showToast(msg: string) {
    setBannerMsg(msg);
    window.setTimeout(() => setBannerMsg((m) => (m === msg ? null : m)), 3200);
  }

  function startOfflineMatch(mode: PoolMode, cityId: string) {
    const city = POOL_CITIES.find((c) => c.id === cityId) || POOL_CITIES[0];
    if (profile.coins < city.entryCoins) {
      poolAudio.foulTone();
      showToast(`${city.entryCoins - profile.coins} aur coins chahiye is table ke liye!`);
      return;
    }

    const capacity = getModeCapacity(mode);
    const roster: Record<string, Omit<PoolPlayer, 'id'>> = {
      [playerId]: {
        name: displayName.trim() || 'You',
        tableName: tableName || 'Table 1',
        seat: 0,
        ...(mode === '2v2' ? { team: getTeamForPoolSeat(0) } : {}),
        group: 'any',
        score: 0,
        accent: POOL_SEAT_ACCENTS[0],
        level: lvInfo.level,
        cueId: profile.equippedCueId,
        joinedAt: Date.now(),
      },
    };

    for (let s = 1; s < capacity; s++) {
      roster[`bot_seat_${s}`] = {
        name: POOL_BOT_NAMES[(s - 1) % POOL_BOT_NAMES.length],
        tableName: 'Bot',
        seat: s,
        ...(mode === '2v2' ? { team: getTeamForPoolSeat(s) } : {}),
        group: 'any',
        score: 0,
        accent: POOL_SEAT_ACCENTS[s % POOL_SEAT_ACCENTS.length],
        level: Math.max(1, lvInfo.level + (s % 2 === 0 ? 1 : 0)),
        cueId: s === 1 ? 'cue_amber' : s === 2 ? 'cue_emerald' : 'cue_sapphire',
        isBot: true,
        joinedAt: Date.now(),
      };
    }

    if (city.entryCoins > 0) {
      updateProfile({ ...profile, coins: profile.coins - city.entryCoins });
    }

    setIsOfflineMatch(true);
    setActiveRoom(null);
    setMatchMode(mode);
    setMatchCityId(city.id);
    setPlayers(roster);
    const rack = createStandardRack();
    setBalls(rack);
    setBallsSyncKey(`off_${Date.now()}`);
    setTurnSeat(0);
    setBallInHand(false);
    setMyPottedCount(0);
    setSpinX(0);
    setSpinY(0);
    setPaused(false);
    setMatchSummary(null);
    setStatusMessage('Aapki Break Shot hai! Aim lagao aur power bar khencho.');
    setInMatch(true);
  }

  async function finishMatchLocally(input: {
    won: boolean;
    winnerLabel: string;
    isOnline: boolean;
    entryCoins: number;
    potCoins: number;
  }) {
    const city = POOL_CITIES.find((c) => c.id === matchCityId) || POOL_CITIES[0];
    const coinsReward = input.won
      ? input.isOnline
        ? Math.max(city.winBonus, input.potCoins || 260)
        : city.winBonus
      : 25;
    const xpGained = input.won ? city.xpWin + myPottedCount * 10 : city.xpLoss + myPottedCount * 5;

    const out = applyMatchOutcome(profile, {
      won: input.won,
      ballsPotted: myPottedCount,
      coinsDelta: coinsReward,
      xpGained,
    });
    updateProfile(out.profile);

    let loyaltyBonus = false;
    if (input.won && input.isOnline) {
      loyaltyBonus = await awardPoolMatchWinLoyalty(playerId);
    }

    if (input.won) poolAudio.victoryFanfare();
    else poolAudio.foulTone();

    setMatchSummary({
      won: input.won,
      title: input.won ? 'Shabash! Match Jeet Gaye!' : `${input.winnerLabel} Jeet Gaya`,
      subtitle: input.won
        ? input.isOnline
          ? 'Zabardast online khel! Points aur Coins jama ho gaye.'
          : 'Kamaal shot! Level aur Coins barh gaye.'
        : 'Agli baar aur mazboot shot lagao — coins mile hain!',
      coinsDelta: coinsReward,
      xpGained,
      ballsPotted: myPottedCount,
      leveledUp: out.leveledUp,
      newLevel: out.newLevel,
      levelUpBonusCoins: out.levelUpBonusCoins,
      loyaltyBonus,
    });
  }

  // Ordered players array sorted by seat
  const orderedPlayers = useMemo(
    () =>
      Object.entries(players)
        .map(([id, data]) => ({ ...data, id }))
        .sort((a, b) => a.seat - b.seat),
    [players]
  );

  const activePlayer = orderedPlayers.find((p) => p.seat === turnSeat) || orderedPlayers[0];
  const isMyTurn = Boolean(inMatch && !matchSummary && activePlayer?.id === playerId);
  const isBotTurn = Boolean(
    inMatch &&
      !matchSummary &&
      activePlayer?.isBot &&
      (isOfflineMatch || activeRoom?.hostId === playerId)
  );
  const groupsAssigned = useMemo(
    () => orderedPlayers.some((p) => p.group === 'solids' || p.group === 'stripes'),
    [orderedPlayers]
  );

  function handleShotStart(shot: {
    angle: number;
    power: number;
    spinX: number;
    spinY: number;
    cueX: number;
    cueY: number;
  }) {
    if (!isOfflineMatch && activeRoom) {
      shotSeqRef.current += 1;
      broadcastPoolShot(activeRoom.id, {
        ...shot,
        seq: shotSeqRef.current,
        shooterId: playerId,
        ts: Date.now(),
      }).catch(() => {});
    }
  }

  function handleShotSettled(result: {
    balls: PoolBall[];
    resolution: ShotResolution;
    pottedIds: number[];
    wasBot: boolean;
  }) {
    const { balls: settledBalls, resolution, pottedIds } = result;
    const objPots = pottedIds.filter((id) => id !== 0).length;
    if (activePlayer?.id === playerId && objPots > 0) {
      setMyPottedCount((c) => c + objPots);
    }

    const updatedPlayers: Record<string, Omit<PoolPlayer, 'id'>> = {};
    orderedPlayers.forEach((p) => {
      const { id, ...rest } = p;
      updatedPlayers[id] = { ...rest };
    });

    if (activePlayer) {
      updatedPlayers[activePlayer.id].score = Math.max(
        0,
        (updatedPlayers[activePlayer.id].score || 0) + resolution.shooterScoreDelta
      );
    }

    // Assign solids/stripes groups to players / teams
    if (resolution.assignShooterGroup && resolution.assignOpponentGroup && activePlayer) {
      if (matchMode === '2v2') {
        const myTeam = activePlayer.team || getTeamForPoolSeat(activePlayer.seat);
        Object.keys(updatedPlayers).forEach((pid) => {
          const pTeam = updatedPlayers[pid].team || getTeamForPoolSeat(updatedPlayers[pid].seat);
          updatedPlayers[pid].group =
            pTeam === myTeam ? resolution.assignShooterGroup! : resolution.assignOpponentGroup!;
        });
      } else {
        Object.keys(updatedPlayers).forEach((pid) => {
          updatedPlayers[pid].group =
            pid === activePlayer.id ? resolution.assignShooterGroup! : resolution.assignOpponentGroup!;
        });
      }
    }

    const capacity = orderedPlayers.length || getModeCapacity(matchMode);
    const nextTurnSeat = resolution.keepTurn ? turnSeat : (turnSeat + 1) % capacity;

    // Determine win condition
    let finished = false;
    let winnerId: string | undefined;
    let winnerName: string | undefined;
    let winnerTeam: PoolTeamId | undefined;

    if (resolution.winner !== 'none' && activePlayer) {
      finished = true;
      if (matchMode === '4p') {
        const best = Object.entries(updatedPlayers).sort((a, b) => b[1].score - a[1].score)[0];
        winnerId = best[0];
        winnerName = best[1].name;
      } else if (matchMode === '2v2') {
        const myTeam = activePlayer.team || getTeamForPoolSeat(activePlayer.seat);
        const oppTeam: PoolTeamId = myTeam === 'gold' ? 'mint' : 'gold';
        winnerTeam = resolution.winner === 'shooter' ? myTeam : oppTeam;
        winnerName = winnerTeam === 'gold' ? 'Team Gold' : 'Team Mint';
      } else {
        if (resolution.winner === 'shooter') {
          winnerId = activePlayer.id;
          winnerName = activePlayer.name;
        } else {
          const opp = orderedPlayers.find((p) => p.id !== activePlayer.id);
          winnerId = opp?.id;
          winnerName = opp?.name || 'Opponent';
        }
      }
    }

    setPlayers(updatedPlayers);
    setBalls(settledBalls);
    setTurnSeat(nextTurnSeat);
    setBallInHand(resolution.ballInHand);
    setStatusMessage(resolution.message);
    setBallsSyncKey(`settle_${Date.now()}_${nextTurnSeat}`);

    if (!isOfflineMatch && activeRoom) {
      commitPoolTurnState(activeRoom.id, {
        balls: settledBalls,
        turnSeat: nextTurnSeat,
        ballInHand: resolution.ballInHand,
        players: updatedPlayers,
        lastMessage: resolution.message,
        finished,
        winnerId,
        winnerName,
        winnerTeam,
      }).catch(() => {});
    }

    if (finished) {
      const me = updatedPlayers[playerId];
      const won =
        matchMode === '2v2'
          ? Boolean(me && me.team === winnerTeam)
          : winnerId === playerId;
      window.setTimeout(() => {
        finishMatchLocally({
          won,
          winnerLabel: winnerName || 'Opponent',
          isOnline: !isOfflineMatch,
          entryCoins: activeRoom?.entryCoins || 0,
          potCoins: activeRoom?.potCoins || 0,
        });
      }, 480);
    }
  }

  async function handleCreateOnlineRoom() {
    setLobbyError(null);
    const city = POOL_CITIES.find((c) => c.id === selectedCityId) || POOL_CITIES[0];
    if (profile.coins < city.entryCoins) {
      setLobbyError(`${city.entryCoins - profile.coins} aur coins chahiye is stake ke liye!`);
      return;
    }
    const res = await createPoolRoom({
      roomName: roomNameInput.trim() || `${displayName.trim() || 'Pro'} Room`,
      mode: selectedMode,
      tableThemeId: profile.equippedTableId,
      entryCoins: city.entryCoins,
      hostId: playerId,
      hostName: displayName.trim() || 'Player',
      tableName: tableName || 'Table 1',
      hostLevel: lvInfo.level,
      hostCueId: profile.equippedCueId,
      hostChalkId: profile.equippedChalkId,
    });
    if (!res.room) {
      setLobbyError(res.error || 'Room nahi ban saka.');
      return;
    }
    setIsOfflineMatch(false);
    setActiveRoom(res.room);
    setMatchCityId(city.id);
    setRoomNameInput('');
    rewardHandledRoomRef.current = null;
  }

  async function handleJoinRoom(room: PoolRoom) {
    setLobbyError(null);
    const res = await joinPoolRoom({
      room,
      playerId,
      playerName: displayName.trim() || 'Player',
      tableName: tableName || 'Table 1',
      level: lvInfo.level,
      cueId: profile.equippedCueId,
    });
    if (!res.ok || !res.room) {
      setLobbyError(res.error || 'Join nahi ho saka.');
      return;
    }
    setIsOfflineMatch(false);
    setActiveRoom(res.room);
    rewardHandledRoomRef.current = null;
  }

  async function handleStartRoomNow() {
    if (!activeRoom) return;
    await startPoolRoomNow(activeRoom, true);
  }

  async function handleLeaveMatch() {
    if (!isOfflineMatch && activeRoom) {
      await leavePoolRoom(activeRoom.id, playerId);
    }
    setInMatch(false);
    setActiveRoom(null);
    setMatchSummary(null);
    setPaused(false);
  }

  async function handleClaimDaily() {
    const res = await claimDailyPoolBonus(profile);
    if (res.claimed) {
      poolAudio.coinBuy();
      setProfile(res.profile);
      showToast('+350 Daily Coins mil gaye! Shop mein kharch karo.');
    } else {
      showToast('Aaj ka daily bonus pehle hi le liya hai. Kal wapas aana!');
    }
  }

  function renderBallGroupPips(group: PoolBallGroup, isMine: boolean) {
    if (group === 'any') {
      return (
        <span className="text-[9px] sm:text-[10px] font-semibold text-[#94A3B8] block mt-0.5">
          Khuli Table
        </span>
      );
    }
    const nums = group === 'solids' ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
    const leftCount = nums.filter((id) => !balls.find((x) => x.id === id)?.potted).length;
    return (
      <div className="mt-0.5">
        <div
          className={`text-[8.5px] sm:text-[10px] font-extrabold uppercase tracking-wide flex items-center gap-1 ${
            isMine ? 'text-[#6EE7B7]' : 'text-[#FCA5A5]'
          }`}
        >
          <span>{isMine ? 'TUMHARI' : 'USKI'}:</span>
          <span className="text-white">{group === 'solids' ? 'Solid' : 'Stripe'}</span>
          <span className="font-mono text-[#FDE68A]">({leftCount})</span>
        </div>
        <div className="flex items-center gap-0.5 sm:gap-1 mt-0.5 flex-wrap">
          {nums.map((id) => {
            const b = balls.find((x) => x.id === id);
            const col = BALL_COLORS[id]?.color || '#FFF';
            const potted = b?.potted;
            return (
              <span
                key={id}
                title={`Ball ${id}`}
                style={{ backgroundColor: potted ? 'rgba(255,255,255,0.1)' : col }}
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full text-[7.5px] sm:text-[9px] font-black flex items-center justify-center border ${
                  potted
                    ? 'border-white/10 text-white/25 line-through'
                    : isMine
                    ? 'border-[#34D399] text-[#0B0F17] shadow-sm'
                    : 'border-[#F87171]/80 text-[#0B0F17] opacity-85'
                }`}
              >
                {id}
              </span>
            );
          })}
        </div>
      </div>
    );
  }

  // ==================== ACTIVE MATCH SCREEN ====================
  if (inMatch) {
    const activeTableTheme = isOfflineMatch
      ? equippedTable
      : getPoolTable(activeRoom?.tableThemeId || profile.equippedTableId);

    const myPlayer = orderedPlayers.find((p) => p.id === playerId);
    const opponentPlayers = orderedPlayers.filter((p) => p.id !== playerId);
    const primaryOpp = opponentPlayers[0];

    return (
      <div className="h-[calc(100dvh-10px)] sm:h-[calc(100dvh-20px)] max-h-[960px] flex flex-col gap-1 sm:gap-1.5 overflow-hidden">
        {/* Top VS Scoreboard Bar — Always shows YOU & OPPONENT clearly (Online & Offline) */}
        <div className="shrink-0 rounded-2xl bg-[#0D1613] border border-[#C89246]/35 px-2 sm:px-3 py-1.5 shadow-lg space-y-1">
          {matchMode === '1v1' && myPlayer && primaryOpp ? (
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:gap-3">
              {/* YOU */}
              <div
                className={`rounded-xl px-2 py-1 border min-w-0 transition-all ${
                  myPlayer.seat === turnSeat && !matchSummary
                    ? 'bg-[#123A2B] border-[#34D399] shadow-[0_0_12px_rgba(52,211,153,0.28)]'
                    : 'bg-[#141F1B] border-white/10'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    style={{ backgroundColor: myPlayer.accent }}
                    className="w-5 h-5 sm:w-6 sm:h-6 rounded-full text-[9px] sm:text-[10px] font-black text-[#111827] flex items-center justify-center shrink-0 border border-white/40"
                  >
                    {myPlayer.level}
                  </span>
                  <span className="text-[11px] sm:text-xs font-extrabold text-white truncate">
                    {myPlayer.name} <span className="text-[#6EE7B7]">(Aap)</span>
                  </span>
                </div>
                {renderBallGroupPips(myPlayer.group, true)}
              </div>

              {/* Center VS + Timer + Actions */}
              <div className="flex flex-col items-center gap-0.5 shrink-0">
                <div className="px-2 py-0.5 rounded-lg bg-[#1A2622] border border-[#FBBF24]/45 font-mono text-[11px] sm:text-xs font-black text-[#FDE68A] tabular-nums">
                  {timeLeft}s
                </div>
                <span className="text-[8px] font-bold uppercase tracking-wider text-[#94A3B8]">
                  {isOfflineMatch ? 'VS BOT' : 'ONLINE'}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={muted ? 'Sound On' : 'Mute'}
                    onClick={() => {
                      const next = !muted;
                      poolAudio.muted = next;
                      setMuted(next);
                    }}
                    className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                  >
                    {muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                  </button>
                  {isOfflineMatch && (
                    <button
                      type="button"
                      aria-label="Pause"
                      onClick={() => setPaused((p) => !p)}
                      className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                    >
                      <Pause className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Exit Match"
                    onClick={handleLeaveMatch}
                    className="w-6 h-6 rounded-lg bg-[#7F1D1D]/85 hover:bg-[#991B1B] text-white flex items-center justify-center cursor-pointer"
                  >
                    <LogOut className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* OPPONENT (Bot or Online Friend) */}
              <div
                className={`rounded-xl px-2 py-1 border min-w-0 transition-all ${
                  primaryOpp.seat === turnSeat && !matchSummary
                    ? 'bg-[#3A1919] border-[#F87171] shadow-[0_0_12px_rgba(248,113,113,0.28)]'
                    : 'bg-[#141F1B] border-white/10'
                }`}
              >
                <div className="flex items-center justify-end gap-1.5 min-w-0">
                  <span className="text-[11px] sm:text-xs font-extrabold text-white truncate text-right">
                    {primaryOpp.name}{' '}
                    <span className="text-[#FCA5A5] font-bold">
                      ({primaryOpp.isBot ? 'Bot' : 'Online'})
                    </span>
                  </span>
                  <span
                    style={{ backgroundColor: primaryOpp.accent }}
                    className="w-5 h-5 sm:w-6 sm:h-6 rounded-full text-[9px] sm:text-[10px] font-black text-[#111827] flex items-center justify-center shrink-0 border border-white/40"
                  >
                    {primaryOpp.level}
                  </span>
                </div>
                <div className="flex justify-end">
                  {renderBallGroupPips(primaryOpp.group, false)}
                </div>
              </div>
            </div>
          ) : (
            /* 2v2 / 4-Player Compact Grid so ALL players are clearly visible */
            <div className="flex items-center justify-between gap-2">
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1 flex-1 min-w-0">
                {orderedPlayers.map((p) => {
                  const isTurn = p.seat === turnSeat && !matchSummary;
                  const isMe = p.id === playerId;
                  return (
                    <div
                      key={p.id}
                      className={`px-2 py-1 rounded-xl border min-w-0 ${
                        isTurn
                          ? isMe
                            ? 'bg-[#123A2B] border-[#34D399]'
                            : 'bg-[#3A1919] border-[#F87171]'
                          : 'bg-[#16211D] border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-1 min-w-0">
                        <span
                          style={{ backgroundColor: p.accent }}
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                        />
                        <span className="text-[10px] sm:text-xs font-bold text-white truncate">
                          {p.name} {isMe ? '(Aap)' : p.isBot ? '(Bot)' : ''}
                        </span>
                        {matchMode === '4p' && (
                          <span className="font-mono text-[10px] font-bold text-[#34D399] tabular-nums ml-auto">
                            {p.score}pt
                          </span>
                        )}
                      </div>
                      {matchMode !== '4p' && renderBallGroupPips(p.group, isMe || p.team === myPlayer?.team)}
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <div className="px-2 py-1 rounded-lg bg-[#16211D] border border-white/10 text-[11px] font-mono font-bold text-[#FDE68A] tabular-nums">
                  {timeLeft}s
                </div>
                <button
                  type="button"
                  aria-label="Exit Match"
                  onClick={handleLeaveMatch}
                  className="w-8 h-8 rounded-lg bg-[#7F1D1D]/85 hover:bg-[#991B1B] text-white flex items-center justify-center cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Turn / Rule Feedback + Clear Ownership / Handle Aim Hint */}
        <div
          className={`shrink-0 px-2.5 py-1 rounded-xl border flex items-center justify-between gap-2 text-[10.5px] sm:text-xs ${
            isMyTurn
              ? 'bg-[#0F2F23] border-[#34D399]/50'
              : 'bg-[#2C1414] border-[#F87171]/40'
          }`}
        >
          <span className="font-bold text-[#FDE68A] truncate">
            {isMyTurn ? '🟢 AAPKI BARI' : `🔴 ${activePlayer?.name || 'Opponent'} KI BARI`} ·{' '}
            <span className="text-white/90 font-semibold">
              {groupsAssigned && matchMode !== '4p'
                ? 'Glow = Tumhari · Dim = Uski'
                : statusMessage}
            </span>
          </span>
          <span className="text-[#A7F3D0] font-bold shrink-0">
            {isMyTurn
              ? currentPower > 0.05
                ? `${Math.round(currentPower * 100)}% Chor do!`
                : '⇄ Danda pakro · ↓ Khencho'
              : ''}
          </span>
        </div>

        {/* Live 8 Ball Pool Table Canvas + Side Pull-Back Cue Stick */}
        <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden">
          <PoolCanvas
            mode={matchMode}
            tableTheme={activeTableTheme}
            cueDef={equippedCue}
            cueStats={effectiveStats}
            initialBalls={balls}
            ballsSyncKey={ballsSyncKey}
            isMyTurn={isMyTurn}
            isBotTurn={isBotTurn}
            activeBotDifficulty={botDifficulty}
            activeShooterGroup={activePlayer?.group || 'any'}
            myGroup={myPlayer?.group || 'any'}
            groupsAssigned={groupsAssigned}
            ballInHand={ballInHand}
            spinX={spinX}
            spinY={spinY}
            paused={paused}
            remoteShot={isOfflineMatch ? null : activeRoom?.lastShot}
            onShotStart={handleShotStart}
            onShotSettled={handleShotSettled}
            onPowerChange={setCurrentPower}
            powerTriggerRef={powerTriggerRef}
          />
        </div>

        {/* Compact Bottom Control Strip: Cue Spin + Live Speed Hint */}
        <div className="shrink-0 rounded-2xl bg-[#101815] border border-white/10 px-3 py-2 flex items-center justify-between gap-2">
          {/* Spin Selector */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex flex-col items-center gap-0.5 shrink-0">
              <div
                title="Cue Ball Spin (Top/Back/Left/Right)"
                className="relative w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-[#FAF8F2] border-2 border-[#C89246] overflow-hidden shadow-inner"
              >
                <button
                  type="button"
                  aria-label="Top spin"
                  onClick={() => setSpinY((y) => Math.max(-1, y - 0.5))}
                  className="absolute top-0 left-2.5 right-2.5 h-3 hover:bg-black/10 cursor-pointer"
                />
                <button
                  type="button"
                  aria-label="Back spin"
                  onClick={() => setSpinY((y) => Math.min(1, y + 0.5))}
                  className="absolute bottom-0 left-2.5 right-2.5 h-3 hover:bg-black/10 cursor-pointer"
                />
                <button
                  type="button"
                  aria-label="Left spin"
                  onClick={() => setSpinX((x) => Math.max(-1, x - 0.5))}
                  className="absolute left-0 top-2.5 bottom-2.5 w-3 hover:bg-black/10 cursor-pointer"
                />
                <button
                  type="button"
                  aria-label="Right spin"
                  onClick={() => setSpinX((x) => Math.min(1, x + 0.5))}
                  className="absolute right-0 top-2.5 bottom-2.5 w-3 hover:bg-black/10 cursor-pointer"
                />
                <span
                  style={{
                    left: `${50 + spinX * 30}%`,
                    top: `${50 + spinY * 30}%`,
                  }}
                  className="absolute w-2.5 h-2.5 sm:w-3 sm:h-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#DC2626] pointer-events-none"
                />
              </div>
              <span className="text-[9px] font-semibold text-[#FDE68A] leading-none">Spin</span>
            </div>
            <div className="text-xs min-w-0">
              <p className="font-bold text-white flex items-center gap-2">
                <span className="truncate max-w-[125px] sm:max-w-none">{equippedCue.name}</span>
                {(spinX !== 0 || spinY !== 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSpinX(0);
                      setSpinY(0);
                    }}
                    className="text-[10px] text-[#FDE68A] underline cursor-pointer shrink-0"
                  >
                    Reset
                  </button>
                )}
              </p>
              <p className="hidden sm:block text-[#94A3B8] mt-0.5">
                Force {effectiveStats.force} · Aim {effectiveStats.aim} · Spin {effectiveStats.spin} · Chalk: {equippedChalk.name}
              </p>
              <p className="sm:hidden text-[10px] text-[#94A3B8] mt-0.5 truncate">
                {currentPower > 0.05 ? `${Math.round(currentPower * 100)}% — Chor do!` : 'Danda khencho →'}
              </p>
            </div>
          </div>

          {/* Mobile & Quick Power Shoot Action */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <input
              type="range"
              aria-label="Shot power slider"
              min={15}
              max={100}
              value={Math.round((currentPower || mobilePower) * 100)}
              onChange={(e) => setMobilePower(Number(e.target.value) / 100)}
              className="hidden sm:block w-28 accent-[#F59E0B]"
            />
            <button
              type="button"
              disabled={!isMyTurn || paused}
              onClick={() => powerTriggerRef.current?.(mobilePower)}
              className="h-9 sm:h-10 px-3 sm:px-4 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] disabled:bg-white/10 disabled:text-[#94A3B8] text-[#111827] text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Shoot {Math.round((currentPower || mobilePower) * 100)}%</span>
            </button>
          </div>
        </div>

        {/* Pause Modal */}
        {paused && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-3xl bg-[#141D1A] border border-[#C89246]/50 p-6 text-center space-y-4">
              <h3 className="font-display text-2xl font-bold text-white">Game Paused</h3>
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => setPaused(false)}
                  className="h-11 rounded-xl bg-[#F59E0B] text-[#111827] font-bold text-sm cursor-pointer"
                >
                  Resume Match
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPaused(false);
                    startOfflineMatch(matchMode, matchCityId);
                  }}
                  className="h-11 rounded-xl bg-white/10 text-white font-bold text-sm cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Restart Rack</span>
                </button>
                <button
                  type="button"
                  onClick={handleLeaveMatch}
                  className="h-11 rounded-xl border border-white/20 text-[#CBD5E1] font-bold text-sm cursor-pointer"
                >
                  Lobby Par Wapis
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Match End / Level Up Modal */}
        {matchSummary && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-3xl bg-[#141D1A] border-2 border-[#F59E0B] p-6 text-center space-y-5 shadow-2xl">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-[#F59E0B]/20 border border-[#F59E0B] flex items-center justify-center">
                {matchSummary.won ? (
                  <Trophy className="w-8 h-8 text-[#FBBF24]" />
                ) : (
                  <Award className="w-8 h-8 text-[#CBD5E1]" />
                )}
              </div>
              <div>
                <h3 className="font-display text-3xl font-bold text-white">{matchSummary.title}</h3>
                <p className="text-sm text-[#CBD5E1] mt-1">{matchSummary.subtitle}</p>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-xl bg-[#0D1411] p-3 border border-white/10">
                  <p className="text-[10px] uppercase text-[#94A3B8]">Coins</p>
                  <p className="font-mono text-lg font-bold text-[#FBBF24] tabular-nums">
                    +{matchSummary.coinsDelta}
                  </p>
                </div>
                <div className="rounded-xl bg-[#0D1411] p-3 border border-white/10">
                  <p className="text-[10px] uppercase text-[#94A3B8]">XP</p>
                  <p className="font-mono text-lg font-bold text-[#34D399] tabular-nums">
                    +{matchSummary.xpGained}
                  </p>
                </div>
                <div className="rounded-xl bg-[#0D1411] p-3 border border-white/10">
                  <p className="text-[10px] uppercase text-[#94A3B8]">Potted</p>
                  <p className="font-mono text-lg font-bold text-white tabular-nums">
                    {matchSummary.ballsPotted}
                  </p>
                </div>
              </div>

              {matchSummary.leveledUp && (
                <div className="rounded-xl bg-[#064E3B] border border-[#10B981] px-4 py-2.5 text-sm font-bold text-[#D1FAE5]">
                  LEVEL UP! Ab Level {matchSummary.newLevel} (+{matchSummary.levelUpBonusCoins} Bonus Coins)
                </div>
              )}

              {matchSummary.loyaltyBonus && (
                <div className="rounded-xl bg-[#422006] border border-[#F59E0B] px-4 py-2 text-xs font-bold text-[#FDE68A]">
                  Kabab ul Waqar +2 Loyalty Points mil gaye!
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (isOfflineMatch) startOfflineMatch(matchMode, matchCityId);
                    else handleLeaveMatch();
                  }}
                  className="flex-1 h-11 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#111827] font-bold text-sm cursor-pointer"
                >
                  {isOfflineMatch ? 'Dobara Khelo' : 'Naya Online Room'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleLeaveMatch();
                    setTab('shop');
                  }}
                  className="flex-1 h-11 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Shop Dekho</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== WAITING ROOM (ONLINE 1v1 / 2v2 / 4P) ====================
  if (activeRoom && activeRoom.status === 'waiting') {
    const cap = getModeCapacity(activeRoom.mode);
    const seated = Object.entries(activeRoom.players || {})
      .map(([id, p]) => ({ ...p, id }))
      .sort((a, b) => a.seat - b.seat);
    const isHost = activeRoom.hostId === playerId;

    return (
      <div className="max-w-3xl mx-auto rounded-3xl bg-[#141D1A] border border-[#C89246]/40 p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#FDE68A]">
              Online Waiting Room · {activeRoom.mode === '4p' ? '4 Dost Free-For-All' : activeRoom.mode === '2v2' ? '2 vs 2 Team Pool' : '1 vs 1 Match'}
            </p>
            <h2 className="font-display text-3xl font-bold text-white mt-1">{activeRoom.name}</h2>
          </div>
          <span className="font-mono text-sm font-bold text-[#34D399] tabular-nums">
            {seated.length}/{cap} Players
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {Array.from({ length: cap }).map((_, seatIdx) => {
            const p = seated.find((x) => x.seat === seatIdx);
            return (
              <div
                key={seatIdx}
                className={`rounded-2xl p-4 border flex items-center justify-between ${
                  p
                    ? 'bg-[#1B2B25] border-[#10B981]/60'
                    : 'bg-[#0E1512] border-dashed border-white/15'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    style={{ backgroundColor: p ? p.accent : '#334155' }}
                    className="w-10 h-10 rounded-full text-sm font-bold text-[#111827] flex items-center justify-center"
                  >
                    {seatIdx + 1}
                  </span>
                  <div>
                    <p className="text-sm font-bold text-white">
                      {p ? p.name : 'Khali Seat — Dost ka intezar'}
                    </p>
                    <p className="text-xs text-[#94A3B8]">
                      {p
                        ? `Level ${p.level}${activeRoom.mode === '2v2' ? ` · ${p.team === 'gold' ? 'Team Gold' : 'Team Mint'}` : ''}`
                        : 'Online link share karo'}
                    </p>
                  </div>
                </div>
                {p?.id === activeRoom.hostId && <Crown className="w-4 h-4 text-[#FBBF24]" />}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          {isHost && (
            <button
              type="button"
              onClick={handleStartRoomNow}
              className="flex-1 sm:flex-none h-11 px-6 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#111827] font-bold text-sm cursor-pointer whitespace-nowrap"
            >
              Start Now (Baqi Seats Bots)
            </button>
          )}
          <button
            type="button"
            onClick={handleLeaveMatch}
            className="h-11 px-5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm cursor-pointer"
          >
            Room Chhoro
          </button>
        </div>
      </div>
    );
  }

  // ==================== MAIN PLAY-STORE STYLE LOBBY ====================
  const dailyAvailable = profile.dailyClaimedDate !== getTodayKey();
  const winRate =
    profile.matchesPlayed > 0
      ? Math.round((profile.wins / profile.matchesPlayed) * 100)
      : 0;

  return (
    <div className="space-y-4 pb-24">
      {/* Real Mobile-App Style Top Game Bar (Back · Level/Avatar · Coins · Daily Gift) */}
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#0C1814]/95 border border-[#C89246]/35 px-3 py-2 shadow-xl">
        <div className="flex items-center gap-2.5 min-w-0">
          <a
            href="/index.html"
            aria-label="Back to Menu"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 text-sm font-bold"
          >
            ←
          </a>
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#B45309] text-[#111827] font-mono font-bold text-sm flex items-center justify-center shrink-0 shadow">
            {lvInfo.level}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate max-w-[115px] sm:max-w-[180px]">
              {displayName}
            </p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <div className="w-16 sm:w-24 h-1.5 rounded-full bg-black/50 overflow-hidden">
                <div
                  style={{ width: `${lvInfo.progressPct}%` }}
                  className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#FBBF24]"
                />
              </div>
              <span className="text-[10px] font-mono text-[#A7F3D0] tabular-nums">
                {lvInfo.rankTitle}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="h-9 px-3 rounded-xl bg-black/45 border border-[#F59E0B]/45 flex items-center gap-1.5">
            <Coins className="w-4 h-4 text-[#FBBF24]" />
            <span className="font-mono text-xs sm:text-sm font-bold text-[#FDE68A] tabular-nums">
              {profile.coins.toLocaleString()}
            </span>
          </div>
          <button
            type="button"
            onClick={handleClaimDaily}
            aria-label="Daily Coin Bonus"
            className={`h-9 px-2.5 sm:px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
              dailyAvailable
                ? 'bg-[#F59E0B] hover:bg-[#D97706] text-[#111827]'
                : 'bg-white/10 text-[#94A3B8]'
            }`}
          >
            <Gift className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{dailyAvailable ? '+350' : 'Done'}</span>
          </button>
        </div>
      </div>

      {/* Quick Mobile-App Central Game Launcher Card (Play Tab) */}
      {tab === 'play' && (
        <section className="rounded-3xl bg-gradient-to-b from-[#114231] via-[#0F2C22] to-[#0B1713] border-2 border-[#C89246]/40 p-4 sm:p-5 text-white shadow-2xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#3F2314] border-2 border-[#D4A545] p-1.5 flex items-center justify-center shrink-0 shadow-lg">
              <div className="w-full h-full rounded-lg bg-[#117347] flex items-center justify-center">
                <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-[#111827] flex items-center justify-center shadow ring-2 ring-white/25">
                  <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-white text-[#111827] font-mono text-xs sm:text-sm font-bold flex items-center justify-center">
                    8
                  </span>
                </div>
              </div>
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-2xl sm:text-3xl font-bold leading-none text-white">
                8 Ball Pool
              </h1>
              <p className="text-[11px] sm:text-xs text-[#FDE68A] font-semibold mt-1">
                {equippedCue.name} · {equippedTable.name}
              </p>
              <p className="text-[10px] sm:text-[11px] text-[#A7F3D0] mt-0.5">
                Offline Bots · Online 1v1, 2v2 &amp; 4 Dost
              </p>
            </div>
          </div>

          <button
            type="button"
            data-start="true"
            onClick={() => startOfflineMatch(selectedMode, selectedCityId)}
            className="h-12 px-5 sm:px-7 rounded-2xl bg-gradient-to-b from-[#FBBF24] to-[#D97706] hover:brightness-110 text-[#111827] font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 shadow-lg shadow-amber-950/50 cursor-pointer whitespace-nowrap shrink-0 active:scale-95 transition-transform"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>PLAY</span>
          </button>
        </section>
      )}

      {/* Fixed Bottom Mobile Game App Dock */}
      <nav
        aria-label="Game Navigation"
        className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.25rem)] max-w-md rounded-2xl bg-[#0B1612]/95 border border-[#C89246]/45 shadow-2xl px-1.5 py-1.5 grid grid-cols-4 gap-1"
      >
        {([
          ['play', 'Play', Bot],
          ['online', 'Online 4P', Users],
          ['shop', 'Shop', ShoppingBag],
          ['stats', 'Rank', Trophy],
        ] as const).map(([key, label, Icon]) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`h-12 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer transition-all ${
                active
                  ? 'bg-gradient-to-b from-[#FBBF24] to-[#D97706] text-[#111827] shadow'
                  : 'text-[#CBD5E1] hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="leading-none whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </nav>

      {bannerMsg && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl bg-[#064E3B] border border-[#10B981]/50 text-[#D1FAE5] text-sm font-semibold"
        >
          {bannerMsg}
        </div>
      )}

      {/* ==================== TAB 1: OFFLINE PLAY ==================== */}
      {tab === 'play' && (
        <div className="space-y-6">
          {/* Mode Selector (1v1 / 2v2 / 4 Players) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#141D1A] border border-white/10 rounded-2xl p-4">
            <div>
              <p className="text-xs font-bold text-[#FDE68A]">Match Mode &amp; Bot Level</p>
              <p className="text-xs text-[#CBD5E1] mt-0.5">
                Offline mein 1v1, 2v2 team, ya 4-player pool bots ke sath practice karo!
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {([
                ['1v1', '1 vs 1'],
                ['2v2', '2 vs 2'],
                ['4p', '4 Players'],
              ] as const).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSelectedMode(m)}
                  className={`h-10 px-4 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap ${
                    selectedMode === m
                      ? 'bg-[#10B981] text-[#052E16]'
                      : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  {label}
                </button>
              ))}
              <select
                aria-label="Bot difficulty"
                value={botDifficulty}
                onChange={(e) => setBotDifficulty(e.target.value as 'easy' | 'medium' | 'pro')}
                className="h-10 px-3 rounded-xl bg-[#0D1411] border border-white/20 text-white text-xs font-semibold"
              >
                <option value="easy">Easy Bot</option>
                <option value="medium">Medium Bot</option>
                <option value="pro">Pro Bot</option>
              </select>
            </div>
          </div>

          {/* 4 Club Tables / Arenas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {POOL_CITIES.map((city) => (
              <article
                key={city.id}
                className="rounded-2xl bg-[#141D1A] border border-white/10 hover:border-[#F59E0B]/60 p-5 flex flex-col justify-between gap-4 transition-colors"
              >
                <div className="space-y-2">
                  <p className="text-[11px] font-bold text-[#FDE68A]">
                    {city.entryCoins === 0 ? 'Free Entry' : `Entry: ${city.entryCoins} Coins`}
                  </p>
                  <h3 className="font-display text-xl font-bold text-white">{city.name}</h3>
                  <p className="text-xs text-[#CBD5E1] leading-snug">{city.desc}</p>
                  <p className="font-mono text-xs text-[#34D399] font-bold pt-1 tabular-nums">
                    Win: +{city.winBonus} Coins · +{city.xpWin} XP
                  </p>
                </div>
                <button
                  type="button"
                  data-start={city.id === 'friendly' ? 'true' : undefined}
                  onClick={() => startOfflineMatch(selectedMode, city.id)}
                  className="h-11 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#111827] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Offline Khelo</span>
                </button>
              </article>
            ))}
          </div>

          {/* Equipped Gear Summary Strip */}
          <div className="rounded-2xl bg-[#101815] border border-white/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs sm:text-sm space-y-1">
              <p className="font-bold text-white">
                Active Gear: {equippedCue.name} · {equippedTable.name} · {equippedChalk.name}
              </p>
              <p className="text-[#94A3B8]">
                Force {effectiveStats.force}/10 · Aim {effectiveStats.aim}/10 · Spin {effectiveStats.spin}/10 · Timer {turnDur}s
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTab('shop')}
              className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Upgrade in Shop</span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: ONLINE (4 FRIENDS) ==================== */}
      {tab === 'online' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Create Room Form */}
          <div className="lg:col-span-5 rounded-3xl bg-[#141D1A] border border-white/10 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-white">Online Room Banao</h2>
              <span className="text-[11px] font-semibold text-[#34D399]">
                {syncState === 'live' ? 'Live' : 'Connecting...'}
              </span>
            </div>

            {lobbyError && (
              <div className="p-3 rounded-xl bg-[#7F1D1D] text-[#FEE2E2] text-xs font-semibold">
                {lobbyError}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[#CBD5E1] mb-1">Aapka Naam</label>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#0D1411] border border-white/15 text-white font-semibold"
                />
              </div>
              <div>
                <label className="block text-[#CBD5E1] mb-1">Room Ka Naam</label>
                <input
                  value={roomNameInput}
                  onChange={(e) => setRoomNameInput(e.target.value)}
                  placeholder="Doston Ki Baazi"
                  className="w-full h-11 px-3 rounded-xl bg-[#0D1411] border border-white/15 text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#CBD5E1] mb-1">Players Mode</label>
                  <select
                    value={selectedMode}
                    onChange={(e) => setSelectedMode(e.target.value as PoolMode)}
                    className="w-full h-11 px-3 rounded-xl bg-[#0D1411] border border-white/15 text-white font-semibold"
                  >
                    <option value="1v1">1 vs 1 (2 Dost)</option>
                    <option value="2v2">2 vs 2 (4 Dost Teams)</option>
                    <option value="4p">4 Dost (Free-For-All)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[#CBD5E1] mb-1">Stake Table</label>
                  <select
                    value={selectedCityId}
                    onChange={(e) => setSelectedCityId(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#0D1411] border border-white/15 text-white font-semibold"
                  >
                    {POOL_CITIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.entryCoins})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCreateOnlineRoom}
              className="w-full h-12 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#111827] font-bold text-sm cursor-pointer"
            >
              Room Banao ({selectedMode === '1v1' ? '2 Players' : '4 Dost'})
            </button>
            <p className="text-[11px] text-[#94A3B8] leading-relaxed">
              Online jeetne par coins + XP ke sath <strong>Kabab ul Waqar +2 Loyalty Points</strong> bhi milte hain!
            </p>
          </div>

          {/* Live Rooms List */}
          <div className="lg:col-span-7 rounded-3xl bg-[#141D1A] border border-white/10 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-white">Live Online Rooms</h2>
              <span className="text-xs font-mono text-[#CBD5E1] tabular-nums">
                {rooms.length} active
              </span>
            </div>

            {rooms.length === 0 ? (
              <div className="rounded-2xl bg-[#0D1411] border border-dashed border-white/15 py-12 px-4 text-center space-y-2">
                <Users className="w-8 h-8 text-[#94A3B8] mx-auto" />
                <p className="text-sm font-semibold text-white">Abhi koi room open nahi hai</p>
                <p className="text-xs text-[#94A3B8]">
                  Left side se <strong>1v1</strong>, <strong>2v2</strong>, ya <strong>4 Dost</strong> room banao aur doston ko bulao!
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {rooms.map((r) => {
                  const cap = getModeCapacity(r.mode);
                  const count = Object.keys(r.players || {}).length;
                  const full = count >= cap || r.status !== 'waiting';
                  return (
                    <div
                      key={r.id}
                      className="rounded-2xl bg-[#0D1411] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-xs font-semibold text-[#FDE68A]">
                          {r.mode === '4p' ? '4 Dost FFA' : r.mode === '2v2' ? '2 vs 2 Team' : '1 vs 1'} · {r.entryCoins === 0 ? 'Free' : `${r.entryCoins} Coins`}
                        </p>
                        <h3 className="font-display text-lg font-bold text-white">{r.name}</h3>
                        <p className="text-xs text-[#94A3B8]">
                          Players: {count}/{cap} · Status: {r.status === 'waiting' ? 'Waiting' : r.status}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={full}
                        onClick={() => handleJoinRoom(r)}
                        className="h-10 px-5 rounded-xl bg-[#10B981] hover:bg-[#059669] disabled:bg-white/10 disabled:text-[#94A3B8] text-[#052E16] text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        {r.status !== 'waiting' ? 'Playing' : full ? 'Full' : 'Join Room'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 3: SHOP ==================== */}
      {tab === 'shop' && (
        <PoolShopView profile={profile} onUpdateProfile={updateProfile} />
      )}

      {/* ==================== TAB 4: LEVEL & STATS ==================== */}
      {tab === 'stats' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: 'Level', value: String(lvInfo.level), sub: lvInfo.rankTitle },
              { label: 'Matches Won', value: String(profile.wins), sub: `${winRate}% Win Rate` },
              { label: 'Balls Potted', value: String(profile.ballsPotted), sub: `${profile.matchesPlayed} Matches` },
              { label: 'Best Streak', value: String(profile.bestStreak), sub: `Active: ${profile.winStreak}` },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-2xl bg-[#141D1A] border border-white/10 p-5 text-center space-y-1"
              >
                <p className="text-[11px] uppercase tracking-wider text-[#94A3B8]">{s.label}</p>
                <p className="font-mono text-3xl font-bold text-[#FDE68A] tabular-nums">{s.value}</p>
                <p className="text-xs text-[#CBD5E1]">{s.sub}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-[#141D1A] border border-white/10 p-5 space-y-3">
            <h3 className="font-display text-xl font-bold text-white">Level Unlock Roadmap</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              {[
                { lv: 1, unlock: 'Classic & Amber Gear + Friendly / Lahore' },
                { lv: 2, unlock: 'Emerald Viper Cue & Velvet Crimson Table' },
                { lv: 3, unlock: 'Sapphire Wave Cue & Obsidian Night Table' },
                { lv: 4, unlock: 'Crimson King Cue & Royal Gold Table' },
                { lv: 5, unlock: 'Golden Sovereign Legend Cue (Max Stats!)' },
              ].map((item) => {
                const reached = lvInfo.level >= item.lv;
                return (
                  <div
                    key={item.lv}
                    className={`rounded-xl p-3.5 border ${
                      reached
                        ? 'bg-[#123528] border-[#10B981]/60 text-[#D1FAE5]'
                        : 'bg-[#0D1411] border-white/10 text-[#94A3B8]'
                    }`}
                  >
                    <p className="font-bold text-white">Level {item.lv}</p>
                    <p className="mt-1 leading-snug">{item.unlock}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
