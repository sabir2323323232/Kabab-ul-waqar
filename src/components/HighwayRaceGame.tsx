import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Car, Flag, Plus, Trophy, Users, LogOut, Gauge, Zap } from 'lucide-react';
import {
  beginRaceIfReady,
  createRaceRoom,
  finishRacePlayer,
  joinRaceRoom,
  leaveRaceRoom,
  subscribeRaceRooms,
  updateRacerProgress,
} from '../services/realtimeStore';
import { RacePlayer, RaceRoom } from '../types/models';
import {
  CAR_COLORS,
  countRoomPlayers,
  getRoomPlayersSorted,
  isBreakerZone,
  MAX_SPEED,
  RACE_WIN_REWARD_POINTS,
  ROOM_CAPACITY,
  stepCarPhysics,
  TRACK_BREAKERS,
  TRACK_LENGTH_METERS,
} from '../game/raceRules';

type ViewMode = 'lobby' | 'room' | 'practice';

function CarSvg({
  color,
  label,
  boosting,
  braking,
}: {
  color: string;
  label?: string;
  boosting?: boolean;
  braking?: boolean;
}) {
  return (
    <div className="flex flex-col items-center pointer-events-none select-none relative">
      {label && (
        <span className="text-[10px] font-bold text-white bg-black/80 px-1.5 py-0.5 rounded-md mb-0.5 whitespace-nowrap max-w-[92px] truncate shadow-md">
          {label}
        </span>
      )}
      <div className="relative flex items-center">
        {boosting && (
          <svg width="22" height="14" viewBox="0 0 22 14" className="animate-flame -mr-1 shrink-0" aria-hidden="true">
            <path d="M22 2L4 7L22 12L17 7L22 2Z" fill="#F97316" />
            <path d="M22 4.5L10 7L22 9.5L18.5 7L22 4.5Z" fill="#FEF08A" />
          </svg>
        )}

        <svg width="62" height="32" viewBox="0 0 62 32" fill="none" aria-hidden="true" className="drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]">
          <polygon points="56,6 62,2 62,30 56,26" fill="#FEF08A" opacity="0.22" />
          <rect x="10" y="1" width="13" height="5" rx="2.2" fill="#09090B" />
          <rect x="38" y="1" width="13" height="5" rx="2.2" fill="#09090B" />
          <rect x="10" y="26" width="13" height="5" rx="2.2" fill="#09090B" />
          <rect x="38" y="26" width="13" height="5" rx="2.2" fill="#09090B" />
          <rect x="4" y="4.5" width="53" height="23" rx="8" fill={color} stroke="#FFFFFF" strokeWidth="1.5" />
          <rect x="7" y="14.2" width="47" height="3.6" fill="#FFFFFF" opacity="0.62" />
          <rect x="2" y="6" width="3.5" height="20" rx="1.5" fill="#18181B" />
          <path d="M29 8H40L46 12.5V19.5L40 24H29V8Z" fill="#0F172A" opacity="0.92" />
          <path d="M31 10H38L41 13H31V10Z" fill="#93C5FD" opacity="0.35" />
          <rect x="54" y="8" width="3.5" height="4.5" rx="1.5" fill="#FEF08A" />
          <rect x="54" y="19.5" width="3.5" height="4.5" rx="1.5" fill="#FEF08A" />
          <rect x="3.5" y="8" width={braking ? '4.5' : '2.5'} height="5" rx="1.2" fill={braking ? '#FF3B3B' : '#991B1B'} />
          <rect x="3.5" y="19" width={braking ? '4.5' : '2.5'} height="5" rx="1.2" fill={braking ? '#FF3B3B' : '#991B1B'} />
        </svg>
      </div>
    </div>
  );
}

export function HighwayRaceGame({
  playerId,
  playerName,
  tableName,
  onChangeIdentity,
  autoStartPractice = false,
}: {
  playerId: string;
  playerName: string;
  tableName: string;
  onChangeIdentity: (name: string, table: string) => void;
  autoStartPractice?: boolean;
}) {
  const [rooms, setRooms] = useState<RaceRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [view, setView] = useState<ViewMode>('lobby');
  const [newRoomName, setNewRoomName] = useState('');
  const [lobbyError, setLobbyError] = useState<string | null>(null);

  const [myProgress, setMyProgress] = useState(0);
  const [mySpeed, setMySpeed] = useState(0);
  const [bumpWarning, setBumpWarning] = useState(false);
  const [countdownText, setCountdownText] = useState('');
  const [practiceFinished, setPracticeFinished] = useState(false);
  const [wonMessage, setWonMessage] = useState<string | null>(null);

  const accelHeldRef = useRef(false);
  const brakeHeldRef = useRef(false);
  const [accelUI, setAccelUI] = useState(false);
  const [brakeUI, setBrakeUI] = useState(false);

  const progressRef = useRef(0);
  const speedRef = useRef(0);
  const lastSyncRef = useRef(0);
  const finishedRef = useRef(false);

  useEffect(() => subscribeRaceRooms((list) => setRooms(list)), []);

  const activeRoom = useMemo(
    () => (activeRoomId ? rooms.find((r) => r.id === activeRoomId) || null : null),
    [rooms, activeRoomId]
  );

  const resetLocalCar = useCallback(() => {
    progressRef.current = 0;
    speedRef.current = 0;
    finishedRef.current = false;
    accelHeldRef.current = false;
    brakeHeldRef.current = false;
    setAccelUI(false);
    setBrakeUI(false);
    setMyProgress(0);
    setMySpeed(0);
    setBumpWarning(false);
    setPracticeFinished(false);
    setWonMessage(null);
  }, []);

  const startPractice = useCallback(() => {
    resetLocalCar();
    setActiveRoomId(null);
    setView('practice');
  }, [resetLocalCar]);

  useEffect(() => {
    if (autoStartPractice) startPractice();
  }, [autoStartPractice, startPractice]);

  async function handleCreateRoom(e: React.FormEvent) {
    e.preventDefault();
    setLobbyError(null);
    if (playerName.trim().length < 2) {
      setLobbyError('Apna name likhein.');
      return;
    }
    resetLocalCar();
    const room = await createRaceRoom({
      roomName: newRoomName.trim() || `Room ${rooms.length + 1}`,
      playerId,
      playerName: playerName.trim(),
      tableName: tableName.trim() || 'Table 1',
    });
    setNewRoomName('');
    setActiveRoomId(room.id);
    setView('room');
  }

  async function handleJoinRoom(room: RaceRoom) {
    setLobbyError(null);
    if (playerName.trim().length < 2) {
      setLobbyError('Apna name likhein.');
      return;
    }
    const res = await joinRaceRoom({
      room,
      playerId,
      playerName: playerName.trim(),
      tableName: tableName.trim() || 'Table 1',
    });
    if (!res.ok) {
      setLobbyError(res.error || 'Room full hai.');
      return;
    }
    resetLocalCar();
    setActiveRoomId(room.id);
    setView('room');
  }

  async function handleLeaveRoom() {
    if (activeRoomId) await leaveRaceRoom(activeRoomId, playerId);
    setActiveRoomId(null);
    resetLocalCar();
    setView('lobby');
  }

  useEffect(() => {
    if (view !== 'room' || !activeRoom || activeRoom.status !== 'countdown') {
      setCountdownText('');
      return;
    }
    const iv = window.setInterval(() => {
      const leftMs = (activeRoom.countdownEndsAt || Date.now()) - Date.now();
      if (leftMs <= 0) {
        setCountdownText('GO!');
        beginRaceIfReady(activeRoom.id);
      } else {
        setCountdownText(String(Math.ceil(leftMs / 1000)));
      }
    }, 150);
    return () => window.clearInterval(iv);
  }, [view, activeRoom]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w' || e.key.toLowerCase() === 'd') {
        accelHeldRef.current = true;
        setAccelUI(true);
      }
      if (e.key === 'ArrowDown' || e.key.toLowerCase() === 's' || e.key === ' ') {
        e.preventDefault();
        brakeHeldRef.current = true;
        setBrakeUI(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w' || e.key.toLowerCase() === 'd') {
        accelHeldRef.current = false;
        setAccelUI(false);
      }
      if (e.key === 'ArrowDown' || e.key.toLowerCase() === 's' || e.key === ' ') {
        brakeHeldRef.current = false;
        setBrakeUI(false);
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const isDriving =
    (view === 'practice' && !practiceFinished) ||
    (view === 'room' && activeRoom?.status === 'racing' && !finishedRef.current);

  useEffect(() => {
    if (!isDriving) return;
    let raf = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const breaker = isBreakerZone(progressRef.current);
      const step = stepCarPhysics({
        progress: progressRef.current,
        speed: speedRef.current,
        accelerating: accelHeldRef.current,
        braking: brakeHeldRef.current,
        dtSeconds: dt,
        inBreaker: Boolean(breaker),
      });

      progressRef.current = step.progress;
      speedRef.current = step.speed;
      setMyProgress(step.progress);
      setMySpeed(step.speed);
      if (step.hitBreaker) {
        setBumpWarning(true);
        window.setTimeout(() => setBumpWarning(false), 550);
      }

      if (view === 'room' && activeRoomId && now - lastSyncRef.current > 240) {
        lastSyncRef.current = now;
        updateRacerProgress(activeRoomId, playerId, step.progress, step.speed);
      }

      if (step.progress >= TRACK_LENGTH_METERS && !finishedRef.current) {
        finishedRef.current = true;
        if (view === 'practice') {
          setPracticeFinished(true);
        } else if (view === 'room' && activeRoomId) {
          finishRacePlayer({
            roomId: activeRoomId,
            playerId,
            playerName: playerName.trim() || 'Player',
          }).then((res) => {
            setWonMessage(res.won ? `+${RACE_WIN_REWARD_POINTS} Point!` : 'Agli race try karein!');
          });
        }
        return;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isDriving, view, activeRoomId, playerId, playerName]);

  const upcomingBreaker = TRACK_BREAKERS.find(
    (b) => b.atMeter > myProgress - 10 && b.atMeter - myProgress < 110
  );

  const sortedRacers: RacePlayer[] = useMemo(() => {
    if (view === 'practice') {
      return [
        {
          id: playerId,
          name: playerName,
          tableName,
          lane: 0,
          color: CAR_COLORS[0],
          progress: myProgress,
          speed: mySpeed,
          joinedAt: 0,
        },
      ];
    }
    if (!activeRoom) return [];
    const list = getRoomPlayersSorted(activeRoom);
    return list.map((p) =>
      p.id === playerId ? { ...p, progress: Math.max(p.progress, myProgress), speed: mySpeed } : p
    );
  }, [view, activeRoom, playerId, playerName, tableName, myProgress, mySpeed]);

  const kmh = Math.round((mySpeed / MAX_SPEED) * 180);
  const progressPct = Math.min(100, Math.round((myProgress / TRACK_LENGTH_METERS) * 100));

  return (
    <div className="space-y-5">
      {view === 'lobby' && (
        <div className="space-y-5 animate-fade-up">
          <div className="bg-gradient-to-br from-[#231B15] to-[#191410] border border-[#3E3127] rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FCD34D]">
                  <Zap className="w-3.5 h-3.5" />
                  <span>4-Lane Sprint · +1 Point</span>
                </p>
                <h2 className="font-display text-3xl font-bold text-white mt-1 flex items-center gap-2">
                  <Car className="w-7 h-7 text-[#F59E0B]" />
                  <span>Highway Race</span>
                </h2>
              </div>

              <button
                type="button"
                onClick={startPractice}
                className="btn-sheen px-5 py-2.5 rounded-xl bg-[#2E241C] hover:bg-[#3E3026] border border-[#544133] text-xs font-semibold text-[#FDE68A] cursor-pointer"
              >
                Practice Race
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#322923]">
              <input
                type="text"
                value={playerName}
                onChange={(e) => onChangeIdentity(e.target.value, tableName)}
                placeholder="Apna Name"
                className="w-full px-3.5 py-2.5 text-sm bg-[#120F0D] border border-[#3E352E] rounded-xl text-white"
              />
              <input
                type="text"
                value={tableName}
                onChange={(e) => onChangeIdentity(playerName, e.target.value)}
                placeholder="Table"
                className="w-full px-3.5 py-2.5 text-sm bg-[#120F0D] border border-[#3E352E] rounded-xl text-white"
              />
            </div>

            <form onSubmit={handleCreateRoom} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                placeholder="Room Name"
                className="flex-1 px-3.5 py-2.5 text-sm bg-[#120F0D] border border-[#3E352E] rounded-xl text-white"
              />
              <button
                type="submit"
                className="btn-sheen px-5 py-2.5 rounded-xl bg-[#B45309] hover:bg-[#D97706] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Room Banao</span>
              </button>
            </form>

            {lobbyError && <p className="text-xs text-[#FCA5A5] bg-[#3B1818] px-3 py-2 rounded-lg">{lobbyError}</p>}
          </div>

          <div className="space-y-3">
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#F59E0B]" />
              <span>Live Rooms ({rooms.length})</span>
            </h3>
            {rooms.length === 0 ? (
              <div className="bg-[#1B1613] border border-[#302720] rounded-2xl p-6 text-center text-sm text-[#A89F96]">
                Koi room nahi hai — upar se room banao.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {rooms.map((room) => {
                  const count = countRoomPlayers(room);
                  const alreadyIn = Boolean(room.players?.[playerId]);
                  return (
                    <div key={room.id} className="bg-[#1E1915] border border-[#352C25] rounded-2xl p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-display font-bold text-white truncate">{room.name}</p>
                        <p className="text-xs font-mono text-[#FCD34D]">{count}/{ROOM_CAPACITY}</p>
                      </div>
                      <button
                        type="button"
                        disabled={!alreadyIn && (count >= ROOM_CAPACITY || room.status !== 'waiting')}
                        onClick={() => handleJoinRoom(room)}
                        className="px-4 py-2 rounded-xl text-xs font-bold bg-[#B45309] disabled:bg-[#2C241E] disabled:text-[#7A7067] text-white cursor-pointer"
                      >
                        {alreadyIn ? 'Wapas' : room.status !== 'waiting' ? 'Live' : 'Join'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {(view === 'room' || view === 'practice') && (
        <div className="space-y-4 animate-fade-up">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-[#FCD34D]">
                {view === 'practice' ? 'Practice' : `${activeRoom?.name || 'Room'} · ${activeRoom ? countRoomPlayers(activeRoom) : 1}/${ROOM_CAPACITY}`}
              </span>
              <div className="w-28 sm:w-44 h-2 rounded-full bg-[#2C241E] overflow-hidden">
                <div style={{ width: `${progressPct}%` }} className="h-full bg-gradient-to-r from-[#B45309] to-[#FCD34D]" />
              </div>
            </div>
            <button
              type="button"
              onClick={() => (view === 'room' ? handleLeaveRoom() : (resetLocalCar(), setView('lobby')))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#241E1A] text-xs font-semibold text-white cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Lobby</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="bg-[#1D1814] border border-[#352C25] rounded-2xl p-3 text-center">
              <p className="text-[11px] text-[#A89F96] flex items-center justify-center gap-1">
                <Gauge className="w-3.5 h-3.5 text-[#F59E0B]" /> Speed
              </p>
              <p className="font-mono text-2xl font-bold text-[#FCD34D]">{kmh} <span className="text-[11px] font-sans text-[#D6CFC5]">km/h</span></p>
            </div>
            <div className="bg-[#1D1814] border border-[#352C25] rounded-2xl p-3 text-center">
              <p className="text-[11px] text-[#A89F96]">Distance</p>
              <p className="font-mono text-2xl font-bold text-white">{Math.round(myProgress)}<span className="text-[11px] font-sans text-[#D6CFC5]">m</span></p>
            </div>
            <div className={`rounded-2xl p-3 text-center border ${bumpWarning ? 'bg-[#4D1414] border-[#EF4444]' : upcomingBreaker ? 'bg-[#4A310A] border-[#F59E0B]' : 'bg-[#1D1814] border-[#352C25]'}`}>
              <p className="text-[11px] text-[#D6CFC5]">Signal</p>
              <p className="text-base font-bold text-white mt-0.5">{bumpWarning ? 'Bump!' : upcomingBreaker ? 'Brake!' : 'Go'}</p>
            </div>
          </div>

          <div className="relative rounded-3xl overflow-hidden border-2 border-[#3E352E] bg-[#1F1E1D] p-4 sm:p-5 shadow-2xl">
            {TRACK_BREAKERS.map((b) => (
              <div
                key={b.id}
                style={{ left: `${(b.atMeter / TRACK_LENGTH_METERS) * 88 + 5}%` }}
                className="pointer-events-none absolute top-0 bottom-0 w-2.5 bg-[repeating-linear-gradient(180deg,#F59E0B_0_10px,#1A1715_10px_20px)] opacity-80 z-10"
              />
            ))}
            <div
              style={{ right: '4%' }}
              className="pointer-events-none absolute top-0 bottom-0 w-5 bg-[repeating-conic-gradient(#FFFFFF_0%_25%,#141414_0%_50%)] bg-[length:14px_14px] opacity-90 z-10"
            >
              <Flag className="w-5 h-5 text-[#FCD34D] absolute top-1.5 -left-6 animate-float-slow" />
            </div>

            <div className="relative space-y-3">
              {[0, 1, 2, 3].map((laneIdx) => {
                const racer = sortedRacers.find((p) => p.lane === laneIdx);
                const pct = racer ? Math.min(88, (racer.progress / TRACK_LENGTH_METERS) * 88) : 0;
                return (
                  <div key={laneIdx} className="relative h-20 rounded-2xl bg-[#161514]/85 border-y border-[#38332E] flex items-center overflow-hidden">
                    <div aria-hidden="true" className={`absolute left-11 right-8 top-1/2 -translate-y-1/2 h-1 road-lane-stripes ${racer && racer.speed > 5 ? 'road-moving' : ''}`} />
                    <span className="absolute left-2.5 px-1.5 py-0.5 rounded bg-[#0F0C0A]/90 text-[10px] font-mono font-bold text-[#B8AFA4] z-20">L{laneIdx + 1}</span>
                    {racer && (
                      <div style={{ left: `${pct}%` }} className="absolute transition-[left] duration-75 ease-linear z-20">
                        <CarSvg
                          color={racer.color || CAR_COLORS[laneIdx]}
                          label={racer.name}
                          boosting={racer.id === playerId ? accelUI && isDriving : racer.speed > 25}
                          braking={racer.id === playerId ? brakeUI : false}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {view === 'room' && activeRoom?.status === 'countdown' && (
              <div className="absolute inset-0 bg-black/70 flex items-center justify-center z-30">
                <p className="font-display text-8xl font-bold text-[#FCD34D] animate-grill-pop">{countdownText || '3'}</p>
              </div>
            )}

            {(practiceFinished || (view === 'room' && activeRoom?.status === 'finished')) && (
              <div className="absolute inset-0 bg-[#120F0D]/92 flex flex-col items-center justify-center p-6 text-center z-30 animate-grill-pop">
                <Trophy className="w-14 h-14 text-[#FCD34D] mb-2" />
                <h2 className="font-display text-3xl font-bold text-white">{view === 'practice' ? 'Finish!' : `${activeRoom?.winnerName || 'Winner'}!`}</h2>
                {wonMessage && <p className="text-lg font-bold text-[#34D399] mt-2">{wonMessage}</p>}
                <div className="flex gap-3 mt-5">
                  {view === 'practice' && (
                    <button type="button" onClick={startPractice} className="px-5 py-2.5 rounded-xl bg-[#B45309] text-white text-sm font-semibold cursor-pointer">
                      Dobara Khelo
                    </button>
                  )}
                  <button type="button" onClick={() => { setActiveRoomId(null); resetLocalCar(); setView('lobby'); }} className="px-5 py-2.5 rounded-xl bg-white text-[#1A1715] text-sm font-semibold cursor-pointer">
                    Lobby
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4 pt-1">
            <button
              type="button"
              onPointerDown={() => { brakeHeldRef.current = true; setBrakeUI(true); }}
              onPointerUp={() => { brakeHeldRef.current = false; setBrakeUI(false); }}
              onPointerLeave={() => { brakeHeldRef.current = false; setBrakeUI(false); }}
              onPointerCancel={() => { brakeHeldRef.current = false; setBrakeUI(false); }}
              className={`h-24 rounded-2xl border-2 font-display text-2xl font-bold select-none touch-none cursor-pointer ${brakeUI ? 'bg-[#B91C1C] border-[#FCA5A5] text-white' : 'bg-[#321515] border-[#DC2626] text-[#FECACA]'}`}
            >
              BRAKE
            </button>
            <button
              type="button"
              onPointerDown={() => { accelHeldRef.current = true; setAccelUI(true); }}
              onPointerUp={() => { accelHeldRef.current = false; setAccelUI(false); }}
              onPointerLeave={() => { accelHeldRef.current = false; setAccelUI(false); }}
              onPointerCancel={() => { accelHeldRef.current = false; setAccelUI(false); }}
              className={`btn-sheen h-24 rounded-2xl border-2 font-display text-2xl font-bold select-none touch-none cursor-pointer ${accelUI ? 'bg-[#15803D] border-[#86EFAC] text-white' : 'bg-[#123022] border-[#22C55E] text-[#BBF7D0]'}`}
            >
              RACE (GAS)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
