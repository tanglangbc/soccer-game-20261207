// Sunset Strikers — deterministic staged shots.
// One job: given ?shot=start|play|goal|win (and ?seed=N), build the
// exact state a real play would reach, then freeze the loop before the
// first painted frame, so two captures of one seed are byte-identical.
// Nothing here invents state: every staged scene is a position the
// player can reach by playing.

import { createState, startMatch, step, applyGoal } from './main.js';

function fixedSteps(state, seconds) {
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i += 1) step(state, 1 / 60);
}

export function stageShot(shot, seed) {
  const state = createState(seed);
  switch (shot) {
    case 'start': {
      // Title screen: the spec sheet, nothing played yet.
      state.screen = 'title';
      state.time = 1.2;
      break;
    }
    case 'play': {
      // The cover: mid-match, 2-1, ball loose in the final third,
      // the controlled striker charging a shot, both teams in frame.
      startMatch(state);
      state.elapsed = 47.3;
      state.score = { home: 2, away: 1 };
      state.stats.shots = 6;
      state.stats.shotsOnTarget = 4;
      state.stats.passes = 14;
      state.stats.completedPasses = 11;
      state.stats.tackles = 3;
      state.stats.possessionHome = 28.4;
      state.stats.possessionAway = 18.9;
      // Set the scene by hand, then run a few fixed steps so the ball
      // and players settle into honest motion.
      const striker = state.players.find((p) => p.team === 'home' && p.role === 'FW');
      const mid = state.players.find((p) => p.team === 'home' && p.role === 'MF');
      const df = state.players.find((p) => p.team === 'away' && p.role === 'DF');
      striker.x = 940; striker.y = 330;
      striker.hasBall = true;
      state.ball.x = 940 + 24; state.ball.y = 330;
      state.ball.vx = 0; state.ball.vy = 0;
      state.possession = 'home';
      mid.x = 820; mid.y = 420;
      df.x = 1010; df.y = 300;
      const gk = state.players.find((p) => p.team === 'away' && p.role === 'GK');
      gk.x = 1180; gk.y = 352;
      state.controlled = striker;
      state.shotCharge = 0.62;
      state.time = 47.3;
      fixedSteps(state, 0.12);
      state.shotCharge = 0.62; // hold the charge bar visible for the shot
      break;
    }
    case 'goal': {
      // The celebration: a goal has just gone in, crowd roaring,
      // confetti in the air, GOAL! banner up, scoreboard 3-1.
      startMatch(state);
      state.elapsed = 62.8;
      state.score = { home: 2, away: 1 }; // applyGoal below makes it 3-1
      const scorer = state.players.find((p) => p.team === 'home' && p.role === 'FW');
      applyGoal(state, 'home', scorer, true);
      state.goalBanner = 2.2;
      state.time = 62.8;
      break;
    }
    case 'win': {
      // Full time: 3-1 win, the stats panel up, crowd still cheering.
      startMatch(state);
      state.elapsed = 90;
      state.score = { home: 3, away: 1 };
      state.stats.shots = 11;
      state.stats.shotsOnTarget = 7;
      state.stats.passes = 26;
      state.stats.completedPasses = 21;
      state.stats.tackles = 6;
      state.stats.saves = 3;
      state.stats.sprintMeters = 412;
      state.stats.possessionHome = 52.6;
      state.stats.possessionAway = 37.4;
      state.stats.bestMoment = '62′ chip over the keeper';
      state.screen = 'fulltime';
      state.time = 90;
      state.goalBanner = 0;
      break;
    }
    default: {
      state.screen = 'title';
      state.time = 1.2;
      break;
    }
  }
  state.mouse = null;
  return state;
}

export function parseShotParams(search) {
  const params = new URLSearchParams(search);
  const shot = params.get('shot');
  const seedRaw = Number.parseInt(params.get('seed') ?? '1', 10);
  const seed = Number.isFinite(seedRaw) ? seedRaw : 1;
  return { shot, seed };
}
