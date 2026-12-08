// Sunset Strikers — deterministic staged scenes for screenshots.
// ?shot=start|play|goal|win&seed=1 renders one frozen frame, byte-identical on re-capture.

import { FORMATION, PITCH, GOAL, clamp } from './config.js';
import { formationSpot } from './players.js';

const CONFETTI_COLORS = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#ff7a1a', '#c77dff'];

// Spread the ten outfielders/keepers across the pitch so every screenshot shows both teams.
function spreadPlayers(state) {
  for (const p of state.players) {
    const spot = formationSpot(p, state.ball, p.team);
    const jitter = (p.num - 3) * 26;
    p.x = clamp(spot.x + jitter * 0.4, PITCH.x0 + 24, PITCH.x1 - 24);
    p.y = clamp(spot.y + (p.num % 2 === 0 ? 34 : -34), PITCH.y0 + 24, PITCH.y1 - 24);
    p.stamina = 62 + p.num * 7;
  }
}

function seedConfetti(state, n = 160) {
  state.confetti = [];
  for (let i = 0; i < n; i++) {
    state.confetti.push({
      x: 320 + state.rng() * 640,
      y: 90 + state.rng() * 320,
      vx: (state.rng() - 0.5) * 30,
      vy: 20 + state.rng() * 40,
      rot: state.rng() * Math.PI * 2,
      color: CONFETTI_COLORS[Math.floor(state.rng() * CONFETTI_COLORS.length)],
    });
  }
}

function fillStats(state, home, away) {
  state.stats.home.shots = home.shots; state.stats.home.onTarget = home.onTarget;
  state.stats.home.passes = home.passes; state.stats.home.passDone = home.passDone;
  state.stats.home.tackles = home.tackles; state.stats.home.saves = home.saves;
  state.stats.home.sprint = home.sprint; state.stats.home.poss = home.poss;
  state.stats.away.shots = away.shots; state.stats.away.onTarget = away.onTarget;
  state.stats.away.passes = away.passes; state.stats.away.passDone = away.passDone;
  state.stats.away.tackles = away.tackles; state.stats.away.saves = away.saves;
  state.stats.away.sprint = away.sprint; state.stats.away.poss = away.poss;
  state.possTime.home = home.poss; state.possTime.away = away.poss;
}

export function applyShot(state, shot) {
  spreadPlayers(state);
  if (shot === 'start') {
    state.phase = 'title';
    state.elapsed = 0;
    return;
  }
  if (shot === 'play') {
    state.phase = 'play';
    state.score = { home: 1, away: 0 };
    state.elapsed = 47;
    state.kickoffTeam = 'home';
    // Home FW charges a driven shot: ball at his feet, power bar visible.
    const fw = state.players.find((p) => p.team === 'home' && p.role === 'FW');
    fw.x = 940; fw.y = 330;
    state.ballCarrier = fw;
    state.ball.x = fw.x + 18; state.ball.y = fw.y + 6; state.ball.z = 0;
    state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0;
    state.ball.lastTouch = 'home'; state.ball.loose = false;
    state.controlled = state.players.indexOf(fw);
    state.charge = { active: true, type: 'driven', power: 0.65 };
    // An away defender closes in, the away keeper sets himself.
    const df = state.players.find((p) => p.team === 'away' && p.role === 'DF');
    df.x = 1004; df.y = 348;
    const gk = state.players.find((p) => p.team === 'away' && p.role === 'GK');
    gk.x = PITCH.x1 - 34; gk.y = 352;
    fillStats(state,
      { shots: 6, onTarget: 4, passes: 18, passDone: 15, tackles: 3, saves: 1, sprint: 420, poss: 27 },
      { shots: 4, onTarget: 2, passes: 14, passDone: 11, tackles: 4, saves: 2, sprint: 380, poss: 20 });
    state.stats.bestMoment = "47' — NICO drives one at the keeper";
    return;
  }
  if (shot === 'goal') {
    state.phase = 'goal';
    state.score = { home: 2, away: 0 };
    state.elapsed = 63;
    state.bannerTimer = 1.4;
    state.crowdCheer = 1;
    state.lastGoal = { scorer: 'NICO', team: 'home', type: 'Driven', clock: "63:00" };
    seedConfetti(state);
    const fw = state.players.find((p) => p.team === 'home' && p.role === 'FW');
    fw.x = 1080; fw.y = 330;
    state.ball.x = PITCH.x1 + 2; state.ball.y = 352; state.ball.z = 0;
    state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0;
    state.ballCarrier = null; state.ball.loose = true;
    const gk = state.players.find((p) => p.team === 'away' && p.role === 'GK');
    gk.x = PITCH.x1 - 34; gk.y = 396; gk.dive = 0.4; gk.diveX = gk.x; gk.diveY = 396;
    fillStats(state,
      { shots: 9, onTarget: 6, passes: 26, passDone: 22, tackles: 5, saves: 1, sprint: 610, poss: 38 },
      { shots: 5, onTarget: 2, passes: 19, passDone: 15, tackles: 6, saves: 3, sprint: 540, poss: 25 });
    state.stats.bestMoment = "63' — NICO doubles the lead";
    return;
  }
  if (shot === 'win' || shot === 'end') {
    state.phase = 'fulltime';
    state.score = { home: 2, away: 1 };
    state.elapsed = 90;
    state.ball.x = 640; state.ball.y = 360;
    state.ballCarrier = null; state.ball.loose = true;
    fillStats(state,
      { shots: 14, onTarget: 8, passes: 41, passDone: 34, tackles: 9, saves: 2, sprint: 980, poss: 52 },
      { shots: 11, onTarget: 6, passes: 35, passDone: 27, tackles: 11, saves: 5, sprint: 910, poss: 38 });
    state.stats.bestMoment = "63' — NICO's driven winner";
    return;
  }
  state.phase = 'title';
}
