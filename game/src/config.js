// Sunset Strikers — configuration: pitch, teams, formations, tuning.
// One job: every number the rest of the game reads, in one place.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The pitch: a street court under floodlights, HUD strip above it.
export const PITCH = { x: 70, y: 104, w: 1140, h: 500 };
export const GOAL_MOUTH = 150; // goal mouth height in px
export const GOAL_DEPTH = 26; // net depth drawn behind the line
export const MATCH_SECONDS = 90; // a full match lasts 90 real seconds
export const MATCH_MINUTES = 90; // the clock shows 00:00 -> 90:00

// Teams. Original names, kits and towns — nothing borrowed.
export const TEAMS = {
  home: {
    id: 'home',
    name: 'Sunset Strikers',
    short: 'SUN',
    town: 'Amber Quay',
    kit: '#f5a623', // amber shirts
    trim: '#1d2733',
    shorts: '#22303f',
    skinTones: ['#8d5524', '#c68642', '#e0ac69', '#f1c27d', '#ffdbac'],
  },
  away: {
    id: 'away',
    name: 'Harbor Rovers',
    short: 'HAR',
    town: 'North Pier',
    kit: '#1fb6a6', // teal shirts
    trim: '#0f2a2e',
    shorts: '#123a3f',
    skinTones: ['#8d5524', '#c68642', '#e0ac69', '#f1c27d', '#ffdbac'],
  },
};

// 5-a-side formations: [x, y] as fractions of the pitch, home attacks right.
export const FORMATIONS = {
  home: [
    { role: 'GK', x: 0.04, y: 0.5 },
    { role: 'DF', x: 0.24, y: 0.28 },
    { role: 'DF', x: 0.24, y: 0.72 },
    { role: 'MF', x: 0.46, y: 0.5 },
    { role: 'FW', x: 0.62, y: 0.5 },
  ],
  away: [
    { role: 'GK', x: 0.96, y: 0.5 },
    { role: 'DF', x: 0.76, y: 0.28 },
    { role: 'DF', x: 0.76, y: 0.72 },
    { role: 'MF', x: 0.54, y: 0.5 },
    { role: 'FW', x: 0.38, y: 0.5 },
  ],
};

export const PLAYER_NAMES = {
  home: ['Mara Voss', 'Jules Kade', 'Tariq Bell', 'Ivo Marsh', 'Nia Sol'],
  away: ['Rook Hale', 'Petra Lind', 'Omar Fay', 'Sena Wren', 'Kip Darrow'],
};

// Difficulty: three levels, picked on the title screen (keys 1 / 2 / 3).
export const DIFFICULTIES = [
  { id: 'amateur', label: 'Amateur', blurb: 'Slow press, kind keeper', cpuSpeed: 0.82, cpuReact: 0.55, gkReach: 0.85 },
  { id: 'pro', label: 'Pro', blurb: 'Even pace, sharp keeper', cpuSpeed: 1.0, cpuReact: 0.8, gkReach: 1.0 },
  { id: 'legend', label: 'Legend', blurb: 'Relentless press, wall keeper', cpuSpeed: 1.14, cpuReact: 1.0, gkReach: 1.18 },
];

// Physics + feel tuning.
export const TUNE = {
  playerRadius: 15,
  ballRadius: 9,
  walkSpeed: 250,
  sprintSpeed: 335,
  sprintDrain: 34, // stamina per second while sprinting
  staminaRegen: 22, // per second while not sprinting
  staminaMinToSprint: 12,
  accel: 2400,
  ballFriction: 1.35, // exponential damping per second
  ballStopSpeed: 12,
  passSpeed: 560,
  shotMinSpeed: 620,
  shotMaxSpeed: 980,
  shotChargeTime: 0.9, // seconds to full power
  dribbleOffset: 24, // ball sits this far ahead of its carrier
  stealRadius: 30,
  stealCooldown: 0.9,
  tackleLunge: 420,
  goalFreeze: 2.6, // seconds the GOAL banner holds
  kickoffPause: 0.8,
  crowdRows: 2,
};

// Shot types the title screen advertises and the code really uses.
export const SHOT_TYPES = [
  { id: 'driven', label: 'Driven', blurb: 'Flat, fast, low' },
  { id: 'placed', label: 'Placed', blurb: 'Aim a corner with the mouse' },
  { id: 'chip', label: 'Chip', blurb: 'Hold shoot, release early to lift it' },
];

// What the title screen prints as a spec sheet.
export const SPEC_LINES = [
  '5 v 5 street soccer — you + 4 AI mates vs 5 AI Rovers',
  '90-second matches — clock runs 00:00 to 90:00, first whistle to full time',
  '3 shot types: Driven, Placed, Chip — power bar charges while you hold shoot',
  'Passing, pressing, stamina, tackles — sprint drains, rest restores',
  '4 AI roles per side: keeper dives, defenders hold shape, midfield links, striker hunts',
  '3 difficulties: Amateur / Pro / Legend — keeper reach and press speed change',
  'Crowd of 240 that jumps and roars on every goal — synthesized, no audio files',
  'Match stats at full time: shots, passes, tackles, possession, stamina used',
];

// Deterministic RNG (mulberry32) so staged shots replay byte-identical.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}
