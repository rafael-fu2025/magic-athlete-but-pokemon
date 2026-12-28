import React, { useMemo, useState } from 'react';
import {
  RACERS,
  TRACKS,
  type ChatMessage,
  type GameAction,
  type PublicGameState,
  type RacerId,
} from '@magic-athlete-pokemon/shared';
import { TabletopCanvas, type CameraPreset } from '../three/TabletopCanvas';
import { RacerCard } from './RacerCard';
import { DraftBoard } from './DraftBoard';
import { ChatPanel } from './ChatPanel';
import { ConfettiOverlay } from './ConfettiOverlay';
import { isSfxMuted, toggleSfxMute } from '../lib/sound';

interface GameTableProps {
  state: PublicGameState;
  myPlayerId: string;
  chat: ChatMessage[];
  error: string | null;
  onAction: (action: GameAction) => void;
  onSendChat: (text: string) => void;
  onLeaveRoom: () => void;
  onOpenRules: () => void;
}

export const GameTable: React.FC<GameTableProps> = ({
  state,
  myPlayerId,
  chat,
  error,
  onAction,
  onSendChat,
  onLeaveRoom,
  onOpenRules,
}) => {
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('table');
  const [inspectedRacer, setInspectedRacer] = useState<RacerId | null>(null);
  const [feedOpen, setFeedOpen] = useState(true);
  const [muted, setMutedState] = useState(() => isSfxMuted());
  const [selectedRacePicks, setSelectedRacePicks] = useState<RacerId[]>([]);

  const track = TRACKS[state.currentTrack];
  const me = state.players.find((p) => p.id === myPlayerId);
  const isHost = state.hostId === myPlayerId;
  const activeTurnPlayerId = state.turnOrder[state.currentTurnPlayerIndex];
  const activeTurnPlayer = state.players.find((p) => p.id === activeTurnPlayerId);

  const isMyPendingChoice = state.pendingChoice?.playerId === myPlayerId;
  const canIRoll =
    state.phase === 'RACING' && !state.pendingChoice && activeTurnPlayerId === myPlayerId;

  const requiredPickCount = useMemo(() => {
    if (state.players.length === 2) return 2;
    if (state.players.length === 3 && state.settings.doubleRacerThreePlayer) return 2;
    return 1;
  }, [state.players.length, state.settings.doubleRacerThreePlayer]);

  const myActiveRacers = state.activeRacers.filter((r) => r.ownerId === myPlayerId && !r.eliminated);
  const sortedStandings = useMemo(
    () => [...state.players].sort((a, b) => b.points - a.points),
    [state.players]
  );

  const toggleRacePick = (rid: RacerId) => {
    setSelectedRacePicks((prev) => {
      if (prev.includes(rid)) return prev.filter((x) => x !== rid);
      if (prev.length >= requiredPickCount) return [...prev.slice(1), rid];
      return [...prev, rid];
    });
  };

  const submitRacePicks = () => {
    if (selectedRacePicks.length !== requiredPickCount) return;
    onAction({ type: 'RACE_PICK_SUBMIT', racerIds: selectedRacePicks });
    setSelectedRacePicks([]);
  };

  const lastResult = state.raceHistory[state.raceHistory.length - 1];

  return (
    <div className="relative h-screen w-screen overflow-hidden">
      {/* FULL-SCREEN INTERACTIVE THREE.JS 3D TABLETOP */}
      <TabletopCanvas
        state={state}
        viewerId={myPlayerId}
        cameraPreset={cameraPreset}
        onInspectRacer={(rid) => setInspectedRacer(rid)}
      />

      <ConfettiOverlay burstKey={state.phase === 'GAME_OVER' ? 2 : state.phase === 'RACE_SUMMARY' ? 1 : 0} grand={state.phase === 'GAME_OVER'} />

      {/* TOP FLOATING HUD BAR */}
      <header className="pointer-events-none fixed top-0 left-0 right-0 z-20 flex flex-wrap items-center justify-between gap-2 p-3">
        {/* Island & Round Pill */}
        <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border-[3px] border-slate-950 bg-white/95 px-3 py-1.5 shadow-[4px_4px_0px_#0f172a] backdrop-blur">
          <span className="text-xl">{track.badge}</span>
          <div>
            <div className="font-display text-sm font-black uppercase leading-tight text-slate-950">
              {track.name}
            </div>
            <div className="text-[11px] font-bold text-slate-600">
              Race {Math.max(1, state.raceNumber)} / 4 • Room{' '}
              <span className="font-mono text-slate-950">{state.roomCode}</span>
            </div>
          </div>
        </div>

        {/* Camera Presets */}
        <div className="pointer-events-auto flex items-center gap-1 rounded-2xl border-[3px] border-slate-950 bg-slate-950/90 p-1 shadow-[4px_4px_0px_#0f172a]">
          {(
            [
              { id: 'table', label: '🏝️ Table' },
              { id: 'board', label: '🎯 Board' },
              { id: 'follow', label: '🏃 Follow' },
              { id: 'seat', label: '🃏 Seats' },
            ] as Array<{ id: CameraPreset; label: string }>
          ).map((cam) => (
            <button
              key={cam.id}
              type="button"
              onClick={() => setCameraPreset(cam.id)}
              className={`rounded-xl px-2.5 py-1 text-xs font-extrabold transition ${
                cameraPreset === cam.id
                  ? 'bg-yellow-300 text-slate-950'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              {cam.label}
            </button>
          ))}
        </div>

        {/* Utility Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMutedState(toggleSfxMute())}
            className="rounded-xl border-2 border-slate-950 bg-white/95 px-2.5 py-1.5 text-xs font-extrabold text-slate-950 shadow-[3px_3px_0px_#0f172a] hover:bg-yellow-100"
            title="Toggle Sound"
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <button
            type="button"
            onClick={() => setFeedOpen((v) => !v)}
            className="rounded-xl border-2 border-slate-950 bg-white/95 px-2.5 py-1.5 text-xs font-extrabold text-slate-950 shadow-[3px_3px_0px_#0f172a] hover:bg-yellow-100"
          >
            💬 {feedOpen ? 'Hide' : 'Feed'}
          </button>
          <button
            type="button"
            onClick={onOpenRules}
            className="rounded-xl border-2 border-slate-950 bg-yellow-300 px-2.5 py-1.5 text-xs font-extrabold text-slate-950 shadow-[3px_3px_0px_#0f172a] hover:bg-yellow-200"
          >
            📖 Pokédex
          </button>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="rounded-xl border-2 border-slate-950 bg-rose-500 px-2.5 py-1.5 text-xs font-extrabold text-white shadow-[3px_3px_0px_#0f172a] hover:bg-rose-400"
          >
            Leave
          </button>
        </div>
      </header>

      {/* FLOATING SCOREBOARD STRIP (TOP-LEFT) */}
      <aside className="pointer-events-auto fixed left-3 top-20 z-20 hidden w-52 flex-col gap-1.5 md:flex">
        {sortedStandings.map((p, idx) => {
          const isTurn = p.id === activeTurnPlayerId && state.phase === 'RACING';
          return (
            <div
              key={p.id}
              className={`flex items-center justify-between rounded-xl border-2 border-slate-950 px-2.5 py-1.5 text-xs font-bold shadow-[3px_3px_0px_#0f172a] backdrop-blur ${
                isTurn ? 'bg-yellow-300 text-slate-950' : 'bg-white/90 text-slate-900'
              }`}
            >
              <div className="flex items-center gap-1.5 truncate">
                <span
                  className="h-3 w-3 shrink-0 rounded-full border border-slate-950"
                  style={{ backgroundColor: p.color }}
                />
                <span className="truncate">
                  {idx + 1}. {p.name}
                </span>
              </div>
              <span className="shrink-0 font-mono font-black">{p.points} pt</span>
            </div>
          );
        })}
      </aside>

      {/* COLLAPSIBLE RIGHT CHAOS FEED & CHAT DRAWER */}
      {feedOpen && (
        <aside className="pointer-events-auto fixed right-3 top-20 bottom-28 z-20 hidden w-72 overflow-hidden rounded-2xl border-[3px] border-slate-950 bg-white/92 shadow-[5px_5px_0px_#0f172a] backdrop-blur lg:flex lg:flex-col">
          <ChatPanel
            log={state.log}
            chat={chat}
            onSendChat={onSendChat}
          />
        </aside>
      )}

      {/* ERROR TOAST */}
      {error && (
        <div className="fixed left-1/2 top-20 z-40 -translate-x-1/2 rounded-xl border-2 border-slate-950 bg-rose-500 px-4 py-2 text-xs font-extrabold text-white shadow-[4px_4px_0px_#0f172a]">
          {error}
        </div>
      )}

      {/* PHASE OVERLAY: DRAFTING */}
      {state.phase === 'DRAFTING' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm">
          <div className="max-h-[88vh] w-full max-w-5xl overflow-y-auto rounded-3xl border-[3px] border-slate-950 bg-[#FFFDF7] p-4 shadow-[8px_8px_0px_#0f172a]">
            <DraftBoard
              state={state}
              myPlayerId={myPlayerId}
              onDraftPick={(racerId) => onAction({ type: 'DRAFT_PICK', racerId })}
            />
          </div>
        </div>
      )}

      {/* PHASE OVERLAY: SECRET RACE PICK */}
      {state.phase === 'RACE_PICK' && me && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-3xl rounded-3xl border-[3px] border-slate-950 bg-[#FFFDF7] p-5 shadow-[8px_8px_0px_#0f172a]">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-black text-slate-950">
                  {track.badge} {track.name} — Secret Pokémon Pick
                </h2>
                <p className="text-xs font-semibold text-slate-600">{track.subtitle}</p>
              </div>
              <span className="rounded-full border-2 border-slate-950 bg-yellow-300 px-3 py-1 text-xs font-black">
                Pick {requiredPickCount}
              </span>
            </div>

            {me.hasPickedForRace ? (
              <div className="rounded-2xl border-2 border-slate-950 bg-emerald-100 p-6 text-center">
                <div className="font-display text-lg font-black text-emerald-950">
                  Locked in! Waiting for other trainers…
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {me.hand.map((rid) => (
                    <RacerCard
                      key={rid}
                      racerId={rid}
                      compact
                      selected={selectedRacePicks.includes(rid)}
                      onClick={() => toggleRacePick(rid)}
                      onInspect={() => setInspectedRacer(rid)}
                    />
                  ))}
                </div>
                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    disabled={selectedRacePicks.length !== requiredPickCount}
                    onClick={submitRacePicks}
                    className="rounded-2xl border-[3px] border-slate-950 bg-emerald-400 px-6 py-2.5 font-display text-sm font-black uppercase text-slate-950 shadow-[4px_4px_0px_#0f172a] disabled:opacity-40"
                  >
                    Send Pokémon to Starting Line!
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* PHASE OVERLAY: RACE SUMMARY */}
      {state.phase === 'RACE_SUMMARY' && lastResult && (
        <div className="fixed inset-x-0 bottom-6 z-30 mx-auto max-w-xl px-4">
          <div className="rounded-3xl border-[3px] border-slate-950 bg-[#FFFDF7]/95 p-5 shadow-[8px_8px_0px_#0f172a] backdrop-blur">
            <h2 className="font-display text-lg font-black text-slate-950">
              🏆 {TRACKS[lastResult.track].name} Complete!
            </h2>
            <p className="mt-1 text-xs font-semibold text-slate-600">{lastResult.reason}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {lastResult.firstPlace && (
                <div className="rounded-xl border-2 border-slate-950 bg-yellow-300 p-2.5">
                  <div className="text-[10px] font-black uppercase">🥇 1st Place (+{lastResult.firstPlace.points} pt)</div>
                  <div className="font-display text-sm font-black">
                    {RACERS[lastResult.firstPlace.racerId].name}
                  </div>
                </div>
              )}
              {lastResult.secondPlace && (
                <div className="rounded-xl border-2 border-slate-950 bg-slate-200 p-2.5">
                  <div className="text-[10px] font-black uppercase">🥈 2nd Place (+{lastResult.secondPlace.points} pt)</div>
                  <div className="font-display text-sm font-black">
                    {RACERS[lastResult.secondPlace.racerId].name}
                  </div>
                </div>
              )}
            </div>
            <div className="mt-4 flex justify-end">
              {isHost ? (
                <button
                  type="button"
                  onClick={() => onAction({ type: 'NEXT_RACE' })}
                  className="rounded-2xl border-[3px] border-slate-950 bg-sky-400 px-5 py-2 font-display text-sm font-black uppercase text-slate-950 shadow-[4px_4px_0px_#0f172a] hover:bg-sky-300"
                >
                  Next Island Race →
                </button>
              ) : (
                <span className="text-xs font-bold text-slate-600">
                  Waiting for host to launch the next island…
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PHASE OVERLAY: GAME OVER */}
      {state.phase === 'GAME_OVER' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border-[3px] border-slate-950 bg-[#FFFDF7] p-6 text-center shadow-[8px_8px_0px_#0f172a]">
            <div className="text-4xl">🏆</div>
            <h2 className="mt-1 font-display text-2xl font-black text-slate-950">
              Alola Grand Champion!
            </h2>
            <div className="mt-4 space-y-2 text-left">
              {sortedStandings.map((p, idx) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between rounded-xl border-2 border-slate-950 px-3 py-2 font-bold ${
                    idx === 0 ? 'bg-yellow-300' : 'bg-white'
                  }`}
                >
                  <span>
                    {idx === 0 ? '👑 ' : `${idx + 1}. `}
                    {p.name}
                  </span>
                  <span className="font-mono font-black">{p.points} pts</span>
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-center gap-3">
              {isHost && (
                <button
                  type="button"
                  onClick={() => onAction({ type: 'PLAY_AGAIN' })}
                  className="rounded-2xl border-[3px] border-slate-950 bg-emerald-400 px-6 py-2.5 font-display text-sm font-black uppercase text-slate-950 shadow-[4px_4px_0px_#0f172a]"
                >
                  Play Again
                </button>
              )}
              <button
                type="button"
                onClick={onLeaveRoom}
                className="rounded-2xl border-[3px] border-slate-950 bg-white px-5 py-2.5 font-display text-sm font-black uppercase text-slate-950 shadow-[4px_4px_0px_#0f172a]"
              >
                Back to Lobby
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM FLOATING ACTION DOCK (PRE_RACE & RACING) */}
      {(state.phase === 'RACING' || state.phase === 'PRE_RACE') && (
        <div className="pointer-events-none fixed inset-x-0 bottom-3 z-20 flex flex-col items-center gap-2 px-3">
          {/* Active Pending Choice Banner (Branching Route, Ability Decision, Roll Decision, etc.) */}
          {isMyPendingChoice && state.pendingChoice && (
            <div className="pointer-events-auto w-full max-w-2xl rounded-2xl border-[3px] border-slate-950 bg-[#FFFDF7]/95 p-3 shadow-[6px_6px_0px_#0f172a] backdrop-blur">
              <div className="mb-2 text-center font-display text-sm font-black text-slate-950">
                {state.pendingChoice.prompt}
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {(state.pendingChoice.options ?? []).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onAction({
                        type: 'RESOLVE_CHOICE',
                        choiceId: state.pendingChoice!.id,
                        optionId: opt.id,
                        targetId: opt.targetInstanceId,
                        dieValue: opt.dieValue,
                        spaceIndex: opt.spaceIndex,
                      })
                    }
                    className="rounded-xl border-2 border-slate-950 bg-yellow-300 px-3.5 py-2 text-left text-xs font-extrabold text-slate-950 shadow-[3px_3px_0px_#0f172a] hover:-translate-y-0.5 hover:bg-yellow-200"
                  >
                    <div>{opt.label}</div>
                    {opt.detail && (
                      <div className="text-[10px] font-semibold text-slate-700">{opt.detail}</div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Main Roll / Status Dock */}
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-3 rounded-2xl border-[3px] border-slate-950 bg-white/95 px-4 py-2 shadow-[6px_6px_0px_#0f172a] backdrop-blur">
            {/* My Active Pokémon Quick-Inspect Pills */}
            {myActiveRacers.map((ar) => (
              <button
                key={ar.instanceId}
                type="button"
                onClick={() => setInspectedRacer(ar.racerId)}
                className="flex items-center gap-2 rounded-xl border-2 border-slate-950 bg-slate-100 px-2.5 py-1.5 text-left hover:bg-yellow-100"
              >
                <span className="text-lg">{RACERS[ar.racerId].badge}</span>
                <div>
                  <div className="text-xs font-black leading-none text-slate-950">
                    {RACERS[ar.racerId].name}
                  </div>
                  <div className="text-[10px] font-bold text-slate-600">
                    Space {ar.position} {ar.tripped ? '• 💫 FAINTED' : ''}
                  </div>
                </div>
              </button>
            ))}

            {canIRoll ? (
              <button
                type="button"
                onClick={() => onAction({ type: 'ROLL_DIE' })}
                className="rounded-2xl border-[3px] border-slate-950 bg-rose-500 px-6 py-2.5 font-display text-base font-black uppercase tracking-wide text-white shadow-[4px_4px_0px_#0f172a] transition hover:-translate-y-0.5 hover:bg-rose-400 active:translate-y-0"
              >
                🎲 ROLL 3D DIE!
              </button>
            ) : (
              <div className="px-3 py-1.5 text-xs font-extrabold text-slate-700">
                {state.pendingChoice
                  ? `Waiting on ${
                      state.players.find((p) => p.id === state.pendingChoice?.playerId)?.name ??
                      'trainer'
                    }…`
                  : `${activeTurnPlayer?.name ?? 'Trainer'}'s turn…`}
              </div>
            )}
          </div>
        </div>
      )}

      {/* POP-ART FULL CARD ZOOM MODAL (Triggered by clicking 3D standees, 3D cards, or HUD) */}
      {inspectedRacer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
          onClick={() => setInspectedRacer(null)}
        >
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <RacerCard racerId={inspectedRacer} />
            <button
              type="button"
              onClick={() => setInspectedRacer(null)}
              className="mt-3 w-full rounded-xl border-2 border-slate-950 bg-white py-2 text-xs font-black uppercase text-slate-950 shadow-[3px_3px_0px_#0f172a]"
            >
              Close Card
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
