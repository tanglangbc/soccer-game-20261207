// Sunset Strikers — pitch, teams, tuning and the seeded RNG.
// 5-a-side street soccer on a 1280x720 canvas. All original code.

export const W = 1280;
export const H = 720;

// Playable pitch rectangle. Goals sit on the left (away) and right (home attacks right).
export const PITCH = { x0: 64, y0: 100, x1: 1216, y1: 620 };
export const GOAL = { y0: 306, y1: 414, depth: 30 }; // goal-mouth vertical span
export const CENTER = { x: 640, y: 360 };

// A real-time match: 90 seconds of play, shown as a 90:00 clock (1s = 1 game minute).
export const MATCH_SECONDS = 90;
export const GOAL_BANNER_SECONDS = 2.6;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
export function lerp(a, b, t) { return a + (b - a) * t; }

// Clock: elapsed real seconds -> "MM:00" style game clock, 00:00 -> 90:00.
export function clockText(elapsed) {
  const m = Math.min(90, Math.floor(elapsed));
  return String(m).padStart(2, '0') + ':00';
}

export const TEAMS = {
  home: {
    name: 'SUNSET STRIKERS', short: 'SUN', kit: '#ff7a1a', kitTrim: '#1c1c22',
    shorts: '#1c1c22', skin: ['#f2c89b', '#c98d5f', '#8a5a3b', '#f2c89b', '#c98d5f'],
  },
  away: {
    name: 'DOCKLAND ROVERS', short: 'DCK', kit: '#2f7fe0', kitTrim: '#f4f6f8',
    shorts: '#f4f6f8', skin: ['#c98d5f', '#f2c89b', '#8a5a3b', '#c98d5f', '#f2c89b'],
  },
};

// Base formation spots as fractions across the pitch (x: 0 = own goal, 1 = enemy goal).
// Roles: 0 GK, 1 DF, 2 MF, 3 FW, 4 ST. Home attacks right; away spots mirror.
export const ROLES = ['GK', 'DF', 'MF', 'FW', 'ST'];
export const FORMATION = [
  { x: 0.06, y: 0.50 },
  { x: 0.28, y: 0.50 },
  { x: 0.48, y: 0.30 },
  { x: 0.62, y: 0.68 },
  { x: 0.74, y: 0.50 },
];

export const DIFFICULTY = {
  Amateur: { label: 'AMATEUR', aiSpeed: 0.82, aiReact: 0.55, gkSave: 0.22, aiShoot: 0.25, aiPass: 0.35, desc: 'Relaxed pace. Forgiving keepers.' },
  Pro:     { label: 'PRO',     aiSpeed: 1.0,  aiReact: 0.8,  gkSave: 0.38, aiShoot: 0.45, aiPass: 0.55, desc: 'The street standard. Sharp keepers.' },
  Legend:  { label: 'LEGEND',  aiSpeed: 1.14, aiReact: 1.0, gkSave: 0.55, aiShoot: 0.65, aiPass: 0.75, desc: 'Every touch punished. Bring your best.' },
};
export const DIFFICULTY_ORDER = ['Amateur', 'Pro', 'Legend'];

export const SHOT_TYPES = {
  driven: { key: 'J / 1', name: 'DRIVEN', blurb: 'Low, hard, straight at the keeper. Beats a slow dive.', speed: 820, loft: 0,   spread: 26, power: 1.0 },
  placed: { key: 'K / 2', name: 'PLACED', blurb: 'Curled into the corner. Slower, but hard to reach.', speed: 620, loft: 0,   spread: 8,  power: 0.8 },
  chip:   { key: 'L / 3', name: 'CHIP',   blurb: 'Lofted over a diving keeper. Drops under the bar.', speed: 520, loft: 190, spread: 18, power: 0.7 },
};

// Crowd: ~240 spectators in two stands, seeded so staged shots are identical.
export function makeCrowd(rng) {
  const crowd = [];
  const palette = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#f4f6f8', '#ff9f1c', '#c77dff', '#90be6d'];
  for (let i = 0; i < 240; i++) {
    const top = i % 2 === 0;
    crowd.push({
      x: 70 + rng() * 1140,
      y: top ? 14 + rng() * 62 : 648 + rng() * 58,
      c: palette[Math.floor(rng() * palette.length)],
      phase: rng() * Math.PI * 2,
      amp: 1 + rng() * 2.4,
      top,
    });
  }
  return crowd;
}
