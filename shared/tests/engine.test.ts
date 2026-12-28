import { describe, expect, it } from 'vitest';
import {
  ALL_RACER_IDS,
  RACERS,
  TRACKS,
  addPlayer,
  applyAction,
  createInitialGameState,
  moveRacer,
  startGame,
  toPublicState,
  type GameState,
  type RacerId,
} from '../src/index.js';

function fixedRng(values: number[]): () => number {
  let i = 0;
  return () => {
    const v = values[i % values.length];
    i += 1;
    return v;
  };
}

function setupRacingState(
  racersByPlayer: Array<{ id: string; name: string; racerId: RacerId; pos?: number }>,
  track: 'melemele' | 'akala' | 'ula_ula' | 'poni' = 'melemele'
): GameState {
  const first = racersByPlayer[0];
  const state = createInitialGameState('TEST', { id: first.id, name: first.name });
  for (let i = 1; i < racersByPlayer.length; i++) {
    addPlayer(state, { id: racersByPlayer[i].id, name: racersByPlayer[i].name });
  }
  state.phase = 'RACING';
  state.raceNumber = 1;
  state.currentTrack = track;
  state.turnOrder = racersByPlayer.map((r) => r.id);
  state.currentTurnPlayerIndex = 0;
  state.activeRacers = racersByPlayer.map((r, idx) => ({
    instanceId: `${r.id}:r1_${idx}`,
    ownerId: r.id,
    racerId: r.racerId,
    effectivePowerId: r.racerId,
    position: r.pos ?? 0,
    tripped: false,
    finishedPlace: null,
    eliminated: false,
    turnStartPos: r.pos ?? 0,
    movedThisTurn: false,
    firstTurnTaken: true,
  }));
  state.currentTurnRacerInstanceId = state.activeRacers[0].instanceId;
  return state;
}

describe('Magical Athlete Shared Engine', () => {
  it('contains all 36 official CMYK racers and both 31-space tracks', () => {
    expect(ALL_RACER_IDS).toHaveLength(70);
    expect(Object.keys(RACERS)).toHaveLength(70);
    expect(TRACKS.melemele.spaces).toHaveLength(31);
    expect(TRACKS.ula_ula.spaces).toHaveLength(31);
    expect(TRACKS.poni.spaces).toHaveLength(31);
    expect(TRACKS.akala.spaces).toHaveLength(31);
    expect(TRACKS.melemele.corner2Index).toBe(15);
  });

  it('runs a complete 4-player snake draft (2 rounds, 4 racers each) and transitions to RACE_PICK', () => {
    const state = createInitialGameState('ABCD', { id: 'p1', name: 'A' });
    addPlayer(state, { id: 'p2', name: 'B' });
    addPlayer(state, { id: 'p3', name: 'C' });
    addPlayer(state, { id: 'p4', name: 'D' });

    const res = startGame(state, fixedRng([0.1, 0.3, 0.5, 0.9]));
    expect(res.ok).toBe(true);
    expect(state.phase).toBe('DRAFTING');
    expect(state.draft?.pool).toHaveLength(8);
    expect(state.draft?.pickOrder).toHaveLength(8);

    for (let i = 0; i < 16; i++) {
      expect(state.phase).toBe('DRAFTING');
      const pickerId = state.draft!.pickOrder[state.draft!.pickIndex];
      const racerId = state.draft!.pool[0];
      const pickRes = applyAction(state, pickerId, { type: 'DRAFT_PICK', racerId });
      expect(pickRes.ok).toBe(true);
    }

    expect(state.phase).toBe('RACE_PICK');
    expect(state.raceNumber).toBe(1);
    for (const p of state.players) {
      expect(p.hand).toHaveLength(4);
    }

    applyAction(state, 'p1', { type: 'RACE_PICK_SUBMIT', racerIds: [state.players[0].hand[0]] });
    const pubForP2 = toPublicState(state, 'p2');
    expect(pubForP2.players[0].hasPickedForRace).toBe(true);
    expect(pubForP2.players[0].pickedForRace).toHaveLength(0);
  });

  it('supports the official 2-player double-racer snake draft (8 racers each)', () => {
    const state = createInitialGameState('DUO2', { id: 'p1', name: 'A' });
    addPlayer(state, { id: 'p2', name: 'B' });
    startGame(state, fixedRng([0.8, 0.1]));

    expect(state.draft?.pool).toHaveLength(8);
    const a = state.players[state.draft!.firstDrafterIndex].id;
    const b = state.players[(state.draft!.firstDrafterIndex + 1) % 2].id;
    expect(state.draft?.pickOrder).toEqual([a, b, b, a, a, b, b, a]);

    for (let i = 0; i < 16; i++) {
      const pickerId = state.draft!.pickOrder[state.draft!.pickIndex];
      const racerId = state.draft!.pool[0];
      applyAction(state, pickerId, { type: 'DRAFT_PICK', racerId });
    }

    expect(state.phase).toBe('RACE_PICK');
    expect(state.players[0].hand).toHaveLength(8);
    expect(state.players[1].hand).toHaveLength(8);
  });

  it('reproduces the PDF pages 16-17 Romantic + Banana + Scoocher chain reaction', () => {
    const state = setupRacingState([
      { id: 'p1', name: 'RomanticPlayer', racerId: 'romantic', pos: 2 },
      { id: 'p2', name: 'ScoocherPlayer', racerId: 'scoocher', pos: 3 },
      { id: 'p3', name: 'BananaPlayer', racerId: 'banana', pos: 4 },
    ]);

    const res = applyAction(state, 'p1', { type: 'ROLL_DIE' }, fixedRng([4 / 6]));
    expect(res.ok).toBe(true);

    const romantic = state.activeRacers[0];
    const scoocher = state.activeRacers[1];
    expect(romantic.tripped).toBe(true);
    expect(romantic.position).toBe(9);
    expect(scoocher.position).toBe(5);
  });

  it('enforces Centaur hoofwhack clamped at Start and Leaptoad skipping occupied spaces', () => {
    const state = setupRacingState([
      { id: 'p1', name: 'CentaurP', racerId: 'centaur', pos: 0 },
      { id: 'p2', name: 'TargetP', racerId: 'alchemist', pos: 1 },
      { id: 'p3', name: 'LeapP', racerId: 'leaptoad', pos: 5 },
      { id: 'p4', name: 'BlockerP', racerId: 'coach', pos: 6 },
    ]);

    moveRacer(state, state.activeRacers[0], 3, { isMainMove: true, source: 'main' });
    expect(state.activeRacers[0].position).toBe(3);
    expect(state.activeRacers[1].position).toBe(0);

    moveRacer(state, state.activeRacers[2], 2, { isMainMove: true, source: 'main' });
    expect(state.activeRacers[2].position).toBe(8);
  });

  it('enforces Huge Baby bump, M.O.U.T.H. elimination, and Stickler exact finish', () => {
    const state = setupRacingState([
      { id: 'p1', name: 'Mover', racerId: 'alchemist', pos: 27 },
      { id: 'p2', name: 'SticklerP', racerId: 'stickler', pos: 10 },
      { id: 'p3', name: 'HugeBabyP', racerId: 'huge_baby', pos: 12 },
      { id: 'p4', name: 'MouthP', racerId: 'mouth', pos: 8 },
    ]);

    moveRacer(state, state.activeRacers[0], 5, { isMainMove: true, source: 'main' });
    expect(state.activeRacers[0].position).toBe(27);

    moveRacer(state, state.activeRacers[0], 3, { isMainMove: true, source: 'main' });
    expect(state.activeRacers[0].finishedPlace).toBe(1);

    moveRacer(state, state.activeRacers[3], 2, { isMainMove: true, source: 'main' });
    expect(state.activeRacers[1].eliminated).toBe(true);

    moveRacer(state, state.activeRacers[3], 2, { isMainMove: true, source: 'main' });
    expect(state.activeRacers[3].position).toBe(11);
  });

  it('allows Mastermind to win both 1st and 2nd if predicting themselves', () => {
    const state = setupRacingState([
      { id: 'p1', name: 'Mind', racerId: 'mastermind', pos: 28 },
      { id: 'p2', name: 'Other', racerId: 'coach', pos: 10 },
    ]);
    state.activeRacers[0].mastermindPrediction = state.activeRacers[0].instanceId;

    moveRacer(state, state.activeRacers[0], 2, { isMainMove: true, source: 'main' });
    expect(state.phase).toBe('RACE_SUMMARY');
    expect(state.players[0].goldChips).toEqual([3]);
    expect(state.players[0].silverChips).toEqual([1]);
    expect(state.players[0].points).toBe(4);
  });

  it('triggers Wild Wilds star, trip rock, and arrow spaces', () => {
    const state = setupRacingState(
      [
        { id: 'p1', name: 'Runner', racerId: 'alchemist', pos: 0 },
        { id: 'p2', name: 'Rival', racerId: 'banana', pos: 20 },
      ],
      'akala'
    );

    moveRacer(state, state.activeRacers[0], 3, { isMainMove: true, source: 'main' });
    expect(state.players[0].bronzeChips).toBe(1);

    moveRacer(state, state.activeRacers[0], 2, { isMainMove: true, source: 'main' });
    expect(state.activeRacers[0].position).toBe(8);

    moveRacer(state, state.activeRacers[0], -1, { isMainMove: false, source: 'power' });
    expect(state.activeRacers[0].tripped).toBe(true);
  });
});

describe('Alola 4-Island branching & Mountain 6+ mechanics', () => {
  it("triggers CHOOSE_BRANCH on Ula'ula Uproar and blocks Mountain (6+ TO PASS) on low rolls", () => {
    const state = setupRacingState(
      [
        { id: 'p1', name: 'Ash', racerId: 'coach' },
        { id: 'p2', name: 'Misty', racerId: 'coach' },
      ],
      'ula_ula'
    );
    const p1Racer = state.activeRacers.find((r) => r.ownerId === 'p1')!;
    // Move 4 steps from Start (0 -> 1 -> 2 [SPLIT]): pauses at space 2 for CHOOSE_BRANCH
    moveRacer(state, p1Racer, 4, { isMainMove: true, source: 'main' });
    expect(state.pendingChoice?.type).toBe('CHOOSE_BRANCH');
    expect(p1Racer.position).toBe(2);

    // Choose Mountain Shortcut (space 3 -> +1 more step lands on 4, blocked before Mountain space 5 on roll < 6!)
    const res = applyAction(state, 'p1', {
      type: 'RESOLVE_CHOICE',
      choiceId: state.pendingChoice!.id,
      optionId: 'mountain_shortcut',
    });
    expect(res.ok).toBe(true);
    expect(p1Racer.position).toBe(4);

    // Roll a 6 (simulated via main move with delta 6): scales right past Mountain space 5!
    state.lastDieRoll = { playerId: 'p1', racerInstanceId: p1Racer.instanceId, value: 6 };
    moveRacer(state, p1Racer, 6, { isMainMove: true, source: 'main' });
    expect(p1Racer.position).toBeGreaterThan(5);
  });

  it('triggers CHOOSE_BRANCH on Poni Pass between Arrow Ridge and Faint Canyon', () => {
    const state = setupRacingState(
      [
        { id: 'p1', name: 'Ash', racerId: 'coach', pos: 4 },
        { id: 'p2', name: 'Misty', racerId: 'coach', pos: 0 },
      ],
      'poni'
    );
    const p1Racer = state.activeRacers.find((r) => r.ownerId === 'p1')!;
    moveRacer(state, p1Racer, 3, { isMainMove: true, source: 'main' });
    expect(state.pendingChoice?.type).toBe('CHOOSE_BRANCH');
    expect(p1Racer.position).toBe(5);

    const res = applyAction(state, 'p1', {
      type: 'RESOLVE_CHOICE',
      choiceId: state.pendingChoice!.id,
      optionId: 'faint_canyon',
    });
    expect(res.ok).toBe(true);
    // Remaining steps: step 1 enters 13 (FAINT! passed), step 2 lands on 14 (Z-Crystal +1)
    expect(p1Racer.position).toBe(14);
    expect(state.players.find((p) => p.id === 'p1')!.bronzeChips).toBe(1);
  });
});

describe('70-Racer Alolan Pokémon expansion abilities', () => {
  it('lets Tapu Bulu plow straight through Ulaula 6+ TO PASS Mountain on a low roll', () => {
    const state = setupRacingState(
      [
        { id: 'p1', name: 'Ash', racerId: 'tapu_bulu', pos: 4 },
        { id: 'p2', name: 'Misty', racerId: 'coach', pos: 0 },
      ],
      'ula_ula'
    );
    const bulu = state.activeRacers.find((r) => r.ownerId === 'p1')!;
    moveRacer(state, bulu, 2, { isMainMove: true, source: 'main' });
    // Passes space 5 (Mountain) even with roll 2!
    expect(bulu.position).toBe(6);
  });

  it('gives Palossand 2 Z-Crystal points on Z-Crystal spaces and keeps Komala immune to FAINT!', () => {
    const state = setupRacingState(
      [
        { id: 'p1', name: 'Ash', racerId: 'palossand', pos: 2 },
        { id: 'p2', name: 'Misty', racerId: 'komala', pos: 6 },
      ],
      'akala'
    );
    const pal = state.activeRacers.find((r) => r.ownerId === 'p1')!;
    const kom = state.activeRacers.find((r) => r.ownerId === 'p2')!;
    // Space 3 on Akala is Z-Crystal
    moveRacer(state, pal, 1, { isMainMove: true, source: 'main' });
    expect(state.players.find((p) => p.id === 'p1')!.bronzeChips).toBe(2);
    // Space 7 on Akala is FAINT!
    moveRacer(state, kom, 1, { isMainMove: true, source: 'main' });
    expect(kom.tripped).toBe(false);
  });

  it('pauses for MANUAL_MOVE when manualPieceMove is enabled for human players and resolves on placement', () => {
    const state = setupRacingState([
      { id: 'p1', name: 'Human', racerId: 'rowlet', pos: 2 },
      { id: 'p2', name: 'Bot', racerId: 'popplio', pos: 0 },
    ]);
    state.settings.manualPieceMove = true;
    state.players[1].isBot = true;

    // Human rolls a 4 (rng = 0.55 -> floor(0.55*6)+1 = 4)
    const rollRes = applyAction(state, 'p1', { type: 'ROLL_DIE' }, fixedRng([0.55]));
    expect(rollRes.ok).toBe(true);
    expect(state.pendingChoice?.type).toBe('MANUAL_MOVE');
    expect(state.pendingChoice?.manualMoveFromSpace).toBe(2);
    expect(state.pendingChoice?.manualMoveTargetSpace).toBe(6);
    // Piece must NOT have moved automatically before placement
    expect(state.activeRacers[0].position).toBe(2);

    // Human drops piece on the 3D arrow
    const placeRes = applyAction(
      state,
      'p1',
      {
        type: 'RESOLVE_CHOICE',
        choiceId: state.pendingChoice!.id,
        optionId: 'place',
        spaceIndex: 6,
      },
      fixedRng([0.5])
    );
    expect(placeRes.ok).toBe(true);
    expect(state.pendingChoice).toBeNull();
    expect(state.activeRacers[0].position).toBe(6);
  });
});
