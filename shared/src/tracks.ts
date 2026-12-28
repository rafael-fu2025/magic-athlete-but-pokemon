import type { TrackDefinition, TrackSchedulePreset, TrackSide, TrackSpace } from './types.js';

const TILE_CYCLE: Array<'pink' | 'yellow' | 'green' | 'blue' | 'red'> = [
  'pink',
  'yellow',
  'green',
  'blue',
  'red',
];

function tileColor(i: number): 'pink' | 'yellow' | 'green' | 'blue' | 'red' {
  return TILE_CYCLE[(i - 1 + TILE_CYCLE.length * 10) % TILE_CYCLE.length];
}

/**
 * 1. MELEMELE MILE — Plain 31-space starter track shaped like Melemele Island.
 * Starts on the right, sweeps clockwise along the bottom, left, top, and curls inside to Finish.
 */
function buildMelemeleMile(): TrackDefinition {
  // Hand-crafted island loop coordinates in normalized [-0.85..0.85] x [-0.72..0.72]
  const coords: Array<[number, number]> = [
    [0.72, 0.22],  // 0 START (right-bottom)
    [0.72, 0.44],  // 1
    [0.54, 0.60],  // 2
    [0.32, 0.62],  // 3
    [0.10, 0.62],  // 4
    [-0.12, 0.62], // 5
    [-0.34, 0.62], // 6
    [-0.56, 0.54], // 7
    [-0.74, 0.36], // 8
    [-0.78, 0.14], // 9
    [-0.78, -0.08],// 10
    [-0.78, -0.30],// 11
    [-0.66, -0.50],// 12 corner 1
    [-0.46, -0.62],// 13
    [-0.24, -0.64],// 14
    [-0.02, -0.64],// 15 corner 2
    [0.20, -0.64], // 16
    [0.42, -0.62], // 17
    [0.62, -0.50], // 18
    [0.74, -0.32], // 19
    [0.74, -0.10], // 20
    [0.56, -0.15], // 21 inner curl
    [0.35, -0.15], // 22
    [0.14, -0.15], // 23
    [-0.07, -0.15],// 24
    [-0.28, -0.15],// 25
    [-0.46, -0.02],// 26
    [-0.46, 0.20], // 27
    [-0.26, 0.30], // 28
    [-0.04, 0.30], // 29
    [0.18, 0.30],  // 30 FINISH
  ];

  const spaces: TrackSpace[] = coords.map(([x, z], i) => {
    if (i === 0) {
      return { index: 0, type: 'start', color: 'start', x, z, progress: 0, label: 'START' };
    }
    if (i === 30) {
      return { index: 30, type: 'finish', color: 'finish', x, z, progress: 30, label: 'FINISH' };
    }
    return {
      index: i,
      type: 'normal',
      color: tileColor(i),
      x,
      z,
      progress: i,
      milestone: i % 5 === 0 ? i : undefined,
    };
  });

  return {
    id: 'melemele',
    name: 'Melemele Mile',
    islandName: 'Melemele Island',
    subtitle: 'Pure Pokémon ability chaos — sunny beach sprint with no track hazards',
    badge: '🏝️',
    themeColor: '#F7C927',
    length: 30,
    corner1Index: 12,
    corner2Index: 15,
    spaces,
  };
}

/**
 * 2. AKALA ADVENTURE — 31-space special track shaped like Akala Island.
 * Features Forward/Backward Arrows, FAINT! spaces, and Z-Crystal (+1) spaces.
 */
function buildAkalaAdventure(): TrackDefinition {
  const coords: Array<[number, number]> = [
    [-0.64, 0.56], // 0 START (bottom-left)
    [-0.42, 0.68], // 1
    [-0.18, 0.70], // 2
    [0.06, 0.70],  // 3 Z-Crystal
    [0.30, 0.62],  // 4
    [0.44, 0.44],  // 5 +3 arrow
    [0.44, 0.22],  // 6
    [0.54, 0.02],  // 7 FAINT!
    [0.68, -0.14], // 8
    [0.72, -0.34], // 9
    [0.66, -0.54], // 10 Z-Crystal
    [0.48, -0.68], // 11
    [0.26, -0.70], // 12 +2 arrow
    [0.04, -0.70], // 13
    [-0.18, -0.70],// 14 -2 arrow
    [-0.40, -0.68],// 15
    [-0.58, -0.54],// 16 FAINT!
    [-0.62, -0.34],// 17
    [-0.56, -0.14],// 18 Z-Crystal
    [-0.48, 0.06], // 19
    [-0.48, 0.26], // 20 +3 arrow
    [-0.30, 0.36], // 21
    [-0.08, 0.36], // 22 -3 arrow
    [0.14, 0.30],  // 23
    [0.24, 0.12],  // 24 Z-Crystal
    [0.24, -0.08], // 25
    [0.20, -0.28], // 26 FAINT!
    [0.02, -0.38], // 27
    [-0.18, -0.36],// 28 -2 arrow
    [-0.28, -0.18],// 29
    [-0.16, 0.02], // 30 FINISH (volcano summit)
  ];

  const specials: Record<number, Pick<TrackSpace, 'type' | 'arrowDelta' | 'label'>> = {
    3: { type: 'z_crystal', label: 'Z +1' },
    5: { type: 'arrow', arrowDelta: 3, label: '+3' },
    7: { type: 'faint', label: 'FAINT!' },
    10: { type: 'z_crystal', label: 'Z +1' },
    12: { type: 'arrow', arrowDelta: 2, label: '+2' },
    14: { type: 'arrow', arrowDelta: -2, label: '-2' },
    16: { type: 'faint', label: 'FAINT!' },
    18: { type: 'z_crystal', label: 'Z +1' },
    20: { type: 'arrow', arrowDelta: 3, label: '+3' },
    22: { type: 'arrow', arrowDelta: -3, label: '-3' },
    24: { type: 'z_crystal', label: 'Z +1' },
    26: { type: 'faint', label: 'FAINT!' },
    28: { type: 'arrow', arrowDelta: -2, label: '-2' },
  };

  const spaces: TrackSpace[] = coords.map(([x, z], i) => {
    if (i === 0) {
      return { index: 0, type: 'start', color: 'start', x, z, progress: 0, label: 'START' };
    }
    if (i === 30) {
      return { index: 30, type: 'finish', color: 'finish', x, z, progress: 30, label: 'FINISH' };
    }
    const spec = specials[i];
    return {
      index: i,
      type: spec?.type ?? 'normal',
      color: tileColor(i),
      x,
      z,
      progress: i,
      milestone: i % 5 === 0 ? i : undefined,
      arrowDelta: spec?.arrowDelta,
      label: spec?.label,
    };
  });

  return {
    id: 'akala',
    name: 'Akala Adventure',
    islandName: 'Akala Island',
    subtitle: 'Volcano boost arrows, knockbacks, FAINT! hazards & Z-Crystal bonuses',
    badge: '🌋',
    themeColor: '#EE3377',
    length: 30,
    corner1Index: 12,
    corner2Index: 15,
    spaces,
  };
}

/**
 * 3. ULA'ULA UPROAR — Branching track right out of Start!
 * Space 2 is a split junction:
 *  - Mountain Shortcut (3 -> 4 -> 5 [6+ TO PASS Mountain] -> 6 -> 7 -> merges to 16): super short, but requires rolling 6+ to clear space 5!
 *  - Z-Crystal Trail (8 -> 9 [Z+1] -> 10 [+3] -> 11 -> 12 [FAINT!] -> 13 [Z+1] -> 14 -> 15 -> 16): scenic loop with Z-Crystals.
 * Then 16..30 climbs to Mount Lanakila Finish!
 */
function buildUlaUlaUproar(): TrackDefinition {
  const spaces: TrackSpace[] = [
    // Opening stretch (0..2)
    { index: 0, type: 'start', color: 'start', x: 0.24, z: -0.66, progress: 0, label: 'START' },
    { index: 1, type: 'normal', color: 'yellow', x: 0.04, z: -0.62, progress: 1 },
    {
      index: 2,
      type: 'branch',
      color: 'pink',
      x: -0.14,
      z: -0.52,
      progress: 2,
      label: 'SPLIT',
      branchOptions: [
        {
          id: 'mountain_shortcut',
          label: '⛰️ Mountain Shortcut',
          detail: 'Short 5-space path, but blocked by a 6+ TO PASS Mountain!',
          nextSpace: 3,
        },
        {
          id: 'z_crystal_trail',
          label: '💎 Z-Crystal Trail',
          detail: 'Longer scenic island loop with 2 Z-Crystal (+1) spaces & a +3 boost!',
          nextSpace: 8,
        },
      ],
    },

    // Branch A: Mountain Shortcut (3..7 -> merges to 16)
    { index: 3, type: 'arrow', color: 'green', x: -0.32, z: -0.44, progress: 5, arrowDelta: 2, label: '+2', prevIndex: 2 },
    { index: 4, type: 'normal', color: 'blue', x: -0.46, z: -0.30, progress: 8, prevIndex: 3 },
    {
      index: 5,
      type: 'mountain',
      color: 'red',
      x: -0.44,
      z: -0.08,
      progress: 11,
      mountainMinRoll: 6,
      label: '6+ TO PASS',
      prevIndex: 4,
    },
    { index: 6, type: 'normal', color: 'yellow', x: -0.44, z: 0.14, progress: 13, prevIndex: 5 },
    { index: 7, type: 'arrow', color: 'pink', x: -0.34, z: 0.34, progress: 15, arrowDelta: 2, label: '+2', nextIndex: 16, prevIndex: 6 },

    // Branch B: Z-Crystal Scenic Loop (8..15 -> 16)
    { index: 8, type: 'arrow', color: 'green', x: 0.14, z: -0.42, progress: 4, arrowDelta: 3, label: '+3', prevIndex: 2 },
    { index: 9, type: 'z_crystal', color: 'blue', x: 0.38, z: -0.38, progress: 6, label: 'Z +1', prevIndex: 8 },
    { index: 10, type: 'normal', color: 'red', x: 0.58, z: -0.22, progress: 7, milestone: 10, prevIndex: 9 },
    { index: 11, type: 'normal', color: 'yellow', x: 0.64, z: 0.02, progress: 9, prevIndex: 10 },
    { index: 12, type: 'faint', color: 'pink', x: 0.56, z: 0.24, progress: 10, label: 'FAINT!', prevIndex: 11 },
    { index: 13, type: 'z_crystal', color: 'green', x: 0.38, z: 0.44, progress: 12, label: 'Z +1', prevIndex: 12 },
    { index: 14, type: 'normal', color: 'blue', x: 0.16, z: 0.54, progress: 13, prevIndex: 13 },
    { index: 15, type: 'normal', color: 'red', x: -0.06, z: 0.52, progress: 15, milestone: 15, nextIndex: 16, prevIndex: 14 },

    // Merged Main Stretch (16..30)
    { index: 16, type: 'normal', color: 'yellow', x: -0.26, z: 0.54, progress: 16, prevIndex: 15 },
    { index: 17, type: 'arrow', color: 'pink', x: -0.48, z: 0.54, progress: 17, arrowDelta: 2, label: '+2' },
    { index: 18, type: 'normal', color: 'green', x: -0.66, z: 0.42, progress: 18 },
    { index: 19, type: 'faint', color: 'blue', x: -0.74, z: 0.22, progress: 19, label: 'FAINT!' },
    { index: 20, type: 'normal', color: 'red', x: -0.76, z: 0.00, progress: 20, milestone: 20 },
    { index: 21, type: 'z_crystal', color: 'yellow', x: -0.74, z: -0.22, progress: 21, label: 'Z +1' },
    { index: 22, type: 'arrow', color: 'pink', x: -0.68, z: -0.42, progress: 22, arrowDelta: -2, label: '-2' },
    { index: 23, type: 'normal', color: 'green', x: -0.58, z: -0.58, progress: 23 },
    { index: 24, type: 'normal', color: 'blue', x: -0.42, z: -0.68, progress: 24 },
    { index: 25, type: 'arrow', color: 'red', x: -0.22, z: -0.72, progress: 25, milestone: 25, arrowDelta: 2, label: '+2' },
    { index: 26, type: 'faint', color: 'yellow', x: -0.02, z: -0.76, progress: 26, label: 'FAINT!' },
    { index: 27, type: 'normal', color: 'pink', x: -0.20, z: -0.34, progress: 27 },
    { index: 28, type: 'normal', color: 'green', x: -0.22, z: -0.14, progress: 28 },
    { index: 29, type: 'z_crystal', color: 'blue', x: -0.18, z: 0.08, progress: 29, label: 'Z +1' },
    { index: 30, type: 'finish', color: 'finish', x: -0.04, z: 0.24, progress: 30, label: 'FINISH' },
  ];

  return {
    id: 'ula_ula',
    name: "Ula'ula Uproar",
    islandName: "Ula'ula Island",
    subtitle: 'Branching routes — gamble on the 6+ TO PASS Mountain shortcut or harvest Z-Crystals',
    badge: '🏔️',
    themeColor: '#E23B2B',
    length: 30,
    corner1Index: 12,
    corner2Index: 16,
    spaces,
  };
}

/**
 * 4. PONI PASS — Split pathways: Arrow Ridge vs. Faint Canyon!
 * Space 5 is a split junction:
 *  - Arrow Ridge (6..12 -> merges to 20): chaotic forward/backward arrows.
 *  - Faint Canyon (13..19 -> merges to 20): packed with FAINT! spaces & Z-Crystal reward.
 */
function buildPoniPass(): TrackDefinition {
  const spaces: TrackSpace[] = [
    // Opening stretch (0..5)
    { index: 0, type: 'start', color: 'start', x: -0.66, z: 0.64, progress: 0, label: 'START' },
    { index: 1, type: 'normal', color: 'pink', x: -0.46, z: 0.68, progress: 1 },
    { index: 2, type: 'normal', color: 'yellow', x: -0.24, z: 0.66, progress: 2 },
    { index: 3, type: 'arrow', color: 'green', x: -0.04, z: 0.62, progress: 3, arrowDelta: 2, label: '+2' },
    { index: 4, type: 'normal', color: 'blue', x: 0.16, z: 0.56, progress: 4 },
    {
      index: 5,
      type: 'branch',
      color: 'red',
      x: 0.34,
      z: 0.44,
      progress: 5,
      milestone: 5,
      label: 'SPLIT',
      branchOptions: [
        {
          id: 'arrow_ridge',
          label: '⚡ Arrow Ridge',
          detail: 'Outer canyon loaded with +3, +2, and -2 speed arrows!',
          nextSpace: 6,
        },
        {
          id: 'faint_canyon',
          label: '💫 Faint Canyon',
          detail: 'Inner trail packed with FAINT! hazards and 2 Z-Crystal (+1) bonuses!',
          nextSpace: 13,
        },
      ],
    },

    // Branch A: Arrow Ridge (6..12 -> merges to 20)
    { index: 6, type: 'arrow', color: 'pink', x: 0.54, z: 0.34, progress: 7, arrowDelta: 2, label: '+2', prevIndex: 5 },
    { index: 7, type: 'normal', color: 'yellow', x: 0.68, z: 0.16, progress: 9, prevIndex: 6 },
    { index: 8, type: 'arrow', color: 'green', x: 0.72, z: -0.06, progress: 11, arrowDelta: 3, label: '+3', prevIndex: 7 },
    { index: 9, type: 'arrow', color: 'blue', x: 0.68, z: -0.28, progress: 13, arrowDelta: -2, label: '-2', prevIndex: 8 },
    { index: 10, type: 'normal', color: 'red', x: 0.54, z: -0.48, progress: 15, prevIndex: 9 },
    { index: 11, type: 'arrow', color: 'pink', x: 0.34, z: -0.58, progress: 17, arrowDelta: 2, label: '+2', prevIndex: 10 },
    { index: 12, type: 'arrow', color: 'yellow', x: 0.12, z: -0.60, progress: 19, arrowDelta: -3, label: '-3', nextIndex: 20, prevIndex: 11 },

    // Branch B: Faint Canyon (13..19 -> merges to 20)
    { index: 13, type: 'faint', color: 'green', x: 0.18, z: 0.24, progress: 7, label: 'FAINT!', prevIndex: 5 },
    { index: 14, type: 'z_crystal', color: 'blue', x: 0.22, z: 0.04, progress: 9, label: 'Z +1', prevIndex: 13 },
    { index: 15, type: 'faint', color: 'red', x: 0.18, z: -0.16, progress: 11, label: 'FAINT!', prevIndex: 14 },
    { index: 16, type: 'normal', color: 'pink', x: 0.04, z: -0.32, progress: 13, prevIndex: 15 },
    { index: 17, type: 'faint', color: 'yellow', x: -0.14, z: -0.38, progress: 15, label: 'FAINT!', prevIndex: 16 },
    { index: 18, type: 'z_crystal', color: 'green', x: -0.24, z: -0.54, progress: 17, label: 'Z +1', prevIndex: 17 },
    { index: 19, type: 'normal', color: 'blue', x: -0.08, z: -0.64, progress: 19, nextIndex: 20, prevIndex: 18 },

    // Merged Final Climb (20..30)
    { index: 20, type: 'normal', color: 'red', x: -0.10, z: -0.72, progress: 20, milestone: 20, prevIndex: 12 },
    { index: 21, type: 'normal', color: 'pink', x: -0.32, z: -0.70, progress: 21 },
    { index: 22, type: 'arrow', color: 'yellow', x: -0.52, z: -0.58, progress: 22, arrowDelta: 2, label: '+2' },
    { index: 23, type: 'faint', color: 'green', x: -0.66, z: -0.40, progress: 23, label: 'FAINT!' },
    { index: 24, type: 'normal', color: 'blue', x: -0.72, z: -0.18, progress: 24 },
    { index: 25, type: 'z_crystal', color: 'red', x: -0.70, z: 0.04, progress: 25, milestone: 25, label: 'Z +1' },
    { index: 26, type: 'arrow', color: 'pink', x: -0.62, z: 0.24, progress: 26, arrowDelta: -2, label: '-2' },
    { index: 27, type: 'normal', color: 'yellow', x: -0.46, z: 0.36, progress: 27 },
    { index: 28, type: 'arrow', color: 'green', x: -0.32, z: 0.18, progress: 28, arrowDelta: 2, label: '+2' },
    { index: 29, type: 'normal', color: 'blue', x: -0.34, z: -0.04, progress: 29 },
    { index: 30, type: 'finish', color: 'finish', x: -0.26, z: -0.22, progress: 30, label: 'FINISH' },
  ];

  return {
    id: 'poni',
    name: 'Poni Pass',
    islandName: 'Poni Island',
    subtitle: 'Split canyon showdown — Arrow Ridge speed gauntlet vs. Faint Canyon',
    badge: '⛩️',
    themeColor: '#9366CC',
    length: 30,
    corner1Index: 12,
    corner2Index: 20,
    spaces,
  };
}

export const TRACKS: Record<TrackSide, TrackDefinition> = {
  melemele: buildMelemeleMile(),
  akala: buildAkalaAdventure(),
  ula_ula: buildUlaUlaUproar(),
  poni: buildPoniPass(),
};

export const ALL_TRACK_SIDES: TrackSide[] = ['melemele', 'akala', 'ula_ula', 'poni'];

export function getTrackOrder(preset: TrackSchedulePreset): TrackSide[] {
  switch (preset) {
    case 'melemele_only':
      return ['melemele', 'melemele', 'melemele', 'melemele'];
    case 'akala_only':
      return ['akala', 'akala', 'akala', 'akala'];
    case 'ula_ula_only':
      return ['ula_ula', 'ula_ula', 'ula_ula', 'ula_ula'];
    case 'poni_only':
      return ['poni', 'poni', 'poni', 'poni'];
    case 'chaos_islands':
      return ['akala', 'ula_ula', 'poni', 'ula_ula'];
    case 'alola_tour':
    default:
      return ['melemele', 'akala', 'ula_ula', 'poni'];
  }
}

export function getSpaceProgress(trackSide: TrackSide, spaceIndex: number): number {
  const track = TRACKS[trackSide];
  const sp = track.spaces[spaceIndex];
  return sp ? sp.progress : spaceIndex;
}

export const DEFAULT_GOLD_STACK = [3, 4, 4, 5];
export const DEFAULT_SILVER_STACK = [1, 2, 2, 3];
