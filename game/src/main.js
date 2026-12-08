// Sunset Strikers — state machine, rules, match loop.
// Phases: title -> play -> goal -> play ... -> fulltime. Pause and restart anytime.

import { W, H, PITCH, GOAL, CENTER, MATCH_SECONDS, GOAL_BANNER_SECONDS, SHOT_TYPES, DIFFICULTY, DIFFICULTY_ORDER, mulberry32, makeCrowd, clockText, dist, clamp } from './config.js';
import { makeBall, stepBall, kickBall, trapBall } from './physics.js';
import { makeSquads, resetPositions, chooseControlled, updatePlayers } from './players.js';
import { drawScene } from './render.js';
import { makeInput } from './input.js';
import { sfx, ensureAudio, setMuted } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '7', 10) || 7;
const shotMode = params.get('shot');
const autoMode = params.get('auto') === '1';

function emptyStats() {
  return {
    home: { shots: 0, onTarget: 0, passes: 0, passDone: 0, tackles: 0, saves: 0, sprint: 0, poss: 0 },
    away: { shots: 0, onTarget: 0, passes: 0, passDone: 0, tackles: 0, saves: 0, sprint: 0, poss: 0 },
    bestMoment: '',
  };
}

function newState() {
  const rng = mulberry32(seed);
  const state = {
    phase: 'title',
    difficulty: 'Pro',
    elapsed: 0,
    score: { home: 0, away: 0 },
    ball: makeBall(),
    players: makeSquads(),
    controlled: 4,
    ballCarrier: null,
    kickoffTeam: 'home',
    charge: { active: false, type: 'driven', power: 0 },
    bannerTimer: 0,
    lastGoal: null,
    confetti: [],
    crowd: makeCrowd(rng),
    crowdCheer: 0,
    stats: emptyStats(),
    possTime: { home: 0, away: 0 },
    rng,
    events: [],
    passFlight: null,
    gkHoldT: 0,
    passProtectT: 0,
    protectedPlayer: null,
    auto: autoMode,
    titleButtons: [],
    t: 0,
  };
  resetPositions(state);
  return state;
}

const state = newState();
const input = makeInput();
input.attachMouse(canvas);

// ---- actions owned by main.js (passed to the AI) ----

function passBall(st, player) {
  if (st.ballCarrier !== player) return;
  // Best teammate: most aligned with where the carrier faces, and forward.
  let best = null, bestScore = -1e9;
  for (const mate of st.players) {
    if (mate.team !== player.team || mate === player) continue;
    const dx = mate.x - player.x, dy = mate.y - player.y;
    const d = Math.hypot(dx, dy) || 1;
    const align = (dx / d) * player.faceX + (dy / d) * player.faceY;
    const forward = player.team === 'home' ? dx / d : -dx / d;
    const score = align * 2 + forward * 1.2 - d / 900;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  if (!best) return;
  const leadX = best.x + (best.vx || 0) * 0.25;
  const leadY = best.y + (best.vy || 0) * 0.25;
  kickBall(st.ball, leadX, leadY, 540, 0, player.team);
  st.ballCarrier = null;
  st.passFlight = { target: best, team: player.team, timer: 1.4 };
  st.stats[player.team].passes += 1;
  sfx.pass();
  if (player.team === 'home') chooseControlled(st);
}

function shoot(st, player, type, power) {
  if (st.ballCarrier !== player) return;
  const def = SHOT_TYPES[type] || SHOT_TYPES.driven;
  const goalX = player.team === 'home' ? PITCH.x1 : PITCH.x0;
  // Aim: up/down keys bend the shot toward a corner; AI picks a corner.
  let aimY = 360;
  const up = input.down('ArrowUp', 'w') && player.team === 'home' ? -1 : 0;
  const down = input.down('ArrowDown', 's') && player.team === 'home' ? 1 : 0;
  if (player.team === 'home' && (up || down)) aimY = 360 + (up ? -62 : 62);
  else if (player.team === 'away' && st.rng() < 0.6) aimY = 360 + (st.rng() < 0.5 ? -62 : 62);
  else aimY = 360 + (st.rng() - 0.5) * def.spread * 2;
  const onTarget = aimY > GOAL.y0 + 6 && aimY < GOAL.y1 - 6;
  const speed = def.speed * (0.55 + 0.45 * power) * def.power + 120;
  kickBall(st.ball, goalX, aimY, speed, def.loft * power, player.team);
  st.ballCarrier = null;
  st.stats[player.team].shots += 1;
  if (onTarget) st.stats[player.team].onTarget += 1;
  sfx.kick(power);
  // The keeper reads the shot: a save parries it away, a dive that misses is a goal.
  // Long shots give the keeper time (easier save); close-range finishes are harder to stop.
  const gk = st.players.find((p) => p.team !== player.team && p.role === 'GK');
  const distToGoal = Math.abs(goalX - player.x);
  const saveChance = DIFFICULTY[st.difficulty].gkSave * (0.65 + distToGoal / 1200) * (type === 'chip' ? 0.7 : 1) * (0.6 + 0.4 * (1 - power));
  // A shot beats the keeper's positioning: he is left a step off the shot's line.
  if (gk) gk.err = (st.rng() - 0.5) * 120;
  if (onTarget && gk && st.rng() < saveChance) {
    gk.dive = 0.55;
    gk.diveX = clamp(goalX + (player.team === 'home' ? -30 : 30), PITCH.x0, PITCH.x1);
    gk.diveY = clamp(aimY, GOAL.y0, GOAL.y1);
    st.ball.vx = -st.ball.vx * 0.35;
    st.ball.vy = (st.rng() - 0.5) * 420;
    st.ball.vz = 60;
    st.stats[gk.team].saves += 1;
    st.events.push({ type: 'save', team: gk.team, text: `${gk.name} parries it away` });
    sfx.save();
  }
  if (player.team === 'home') chooseControlled(st);
}

function tackle(st, tackler, carrier) {
  if (st.ballCarrier !== carrier) return;
  // A player who has just received a pass gets a brief shield from tackles.
  if (st.protectedPlayer === carrier && st.passProtectT > 0) return;
  const chance = 0.55 + (tackler.stamina - carrier.stamina) / 400;
  st.stats[tackler.team].tackles += 1;
  if (st.rng() < chance) {
    st.ballCarrier = tackler;
    st.ball.lastTouch = tackler.team;
    st.ball.loose = false;
    st.ball.vx = 0; st.ball.vy = 0; st.ball.vz = 0; st.ball.z = 0;
    st.passFlight = null;
    sfx.tackle();
    if (tackler.team === 'home') chooseControlled(st);
  } else {
    tackler.stamina = Math.max(0, tackler.stamina - 12);
    sfx.tackle();
  }
}

const api = { passBall, shoot, tackle };

// ---- match flow ----

function startMatch() {
  state.score = { home: 0, away: 0 };
  state.elapsed = 0;
  state.stats = emptyStats();
  state.possTime = { home: 0, away: 0 };
  state.kickoffTeam = 'home';
  state.lastGoal = null;
  state.confetti = [];
  state.crowdCheer = 0;
  state.charge = { active: false, type: 'driven', power: 0 };
  resetPositions(state);
  state.phase = 'play';
  sfx.whistle(1);
}

function kickoff(team) {
  state.kickoffTeam = team;
  state.charge = { active: false, type: 'driven', power: 0 };
  resetPositions(state);
  state.phase = 'play';
}

function onGoal(scoringTeam) {
  const other = scoringTeam === 'home' ? 'away' : 'home';
  state.score[scoringTeam] += 1;
  const scorer = state.players.find((p) => p.team === scoringTeam && p.role === 'ST') || state.ballCarrier;
  const clock = clockText(state.elapsed);
  state.lastGoal = { scorer: scorer ? scorer.name : 'STRIKER', team: scoringTeam, type: 'Driven', clock };
  state.stats.bestMoment = `${clock} — ${state.lastGoal.scorer} scores for ${scoringTeam === 'home' ? 'Sunset Strikers' : 'Dockland Rovers'}`;
  state.phase = 'goal';
  state.bannerTimer = GOAL_BANNER_SECONDS;
  state.crowdCheer = 1;
  state.ballCarrier = null;
  state.ball.loose = true;
  // Confetti burst.
  const colors = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#ff7a1a'];
  for (let i = 0; i < 180; i++) {
    state.confetti.push({
      x: 320 + state.rng() * 640, y: 60 + state.rng() * 200,
      vx: (state.rng() - 0.5) * 60, vy: 30 + state.rng() * 60,
      rot: state.rng() * Math.PI * 2, color: colors[Math.floor(state.rng() * colors.length)],
    });
  }
  sfx.cheer();
  sfx.whistle(1);
  state.events.push({ type: 'goal', team: scoringTeam, text: `GOAL ${state.score.home}-${state.score.away}` });
  state._goalConcededBy = other;
}

function fullTime() {
  state.phase = 'fulltime';
  state.charge = { active: false, type: 'driven', power: 0 };
  sfx.whistle(3);
}

// Loose-ball pickups: the nearest player traps a slow ball; a pass finds its target.
function resolveTouches(st, dt) {
  const ball = st.ball;
  if (st.ballCarrier) return;
  // Pass completion.
  if (st.passFlight) {
    const pf = st.passFlight;
    pf.timer -= dt;
    if (dist(ball.x, ball.y, pf.target.x, pf.target.y) < 30) {
      trapBall(ball, pf.target.x, pf.target.y, pf.team);
      st.ballCarrier = pf.target;
      st.stats[pf.team].passDone += 1;
      st.passFlight = null;
      st.passProtectT = 1.5;
      st.protectedPlayer = pf.target;
      if (pf.team === 'home') chooseControlled(st);
      return;
    }
    if (pf.timer <= 0) st.passFlight = null;
  }
  // Anyone can trap a slow loose ball.
  if (Math.hypot(ball.vx, ball.vy) < 380 && ball.z < 26) {
    let best = null, bd = 1e9;
    for (const p of st.players) {
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bd) { bd = d; best = p; }
    }
    if (best && bd < 24) {
      trapBall(ball, best.x, best.y, best.team);
      st.ballCarrier = best;
      if (best.team === 'home') chooseControlled(st);
      if (best.role === 'GK') st.gkHoldT = 0;
    }
  }
}

function update(dt) {
  state.t += dt;
  state.crowdCheer = Math.max(0, state.crowdCheer - dt * 0.45);
  for (const c of state.confetti) {
    c.x += c.vx * dt; c.y += c.vy * dt; c.rot += dt * 3;
    if (c.y > H) c.y = -6;
  }

  if (state.phase === 'title') {
    if (input.consume('Enter')) { ensureAudio(); sfx.click(); startMatch(); }
    if (input.consume('ArrowLeft', 'a')) {
      const i = DIFFICULTY_ORDER.indexOf(state.difficulty);
      state.difficulty = DIFFICULTY_ORDER[(i + DIFFICULTY_ORDER.length - 1) % 3];
      sfx.click();
    }
    if (input.consume('ArrowRight', 'd')) {
      const i = DIFFICULTY_ORDER.indexOf(state.difficulty);
      state.difficulty = DIFFICULTY_ORDER[(i + 1) % 3];
      sfx.click();
    }
    if (input.mouse.clicked) {
      for (const b of state.titleButtons) {
        if (input.mouse.clickX >= b.x && input.mouse.clickX <= b.x + b.w && input.mouse.clickY >= b.y && input.mouse.clickY <= b.y + b.h) {
          state.difficulty = b.name; sfx.click();
        }
      }
      if (input.mouse.clickY > 630) { ensureAudio(); startMatch(); }
    }
    return;
  }

  if (state.phase === 'paused') {
    if (input.consume('p', 'P')) { state.phase = 'play'; sfx.click(); }
    if (input.consume('r', 'R')) startMatch();
    return;
  }

  if (state.phase === 'fulltime') {
    if (input.consume('r', 'R')) startMatch();
    if (input.consume('Enter')) startMatch();
    return;
  }

  if (state.phase === 'goal') {
    state.bannerTimer -= dt;
    // Ball keeps rolling behind the goal line during the celebration.
    stepBall(state.ball, dt);
    if (state.bannerTimer <= 0) kickoff(state._goalConcededBy || 'away');
    if (input.consume('r', 'R')) startMatch();
    return;
  }

  // phase === 'play'
  if (input.consume('p', 'P')) { state.phase = 'paused'; sfx.click(); return; }
  if (input.consume('r', 'R')) { startMatch(); return; }
  if (input.consume('m', 'M')) { mutedFlag = !mutedFlag; setMuted(mutedFlag); }

  state.elapsed += dt;
  if (state.elapsed >= MATCH_SECONDS) {
    state.elapsed = MATCH_SECONDS;
    fullTime();
    return;
  }

  // Possession clock.
  const possTeam = state.ballCarrier ? state.ballCarrier.team : state.ball.lastTouch;
  state.possTime[possTeam] += dt;
  state.stats[possTeam].poss += dt;
  state.passProtectT = Math.max(0, state.passProtectT - dt);

  // Dribbling: the ball rides at the carrier's feet.
  if (state.ballCarrier) {
    const c = state.ballCarrier;
    state.ball.x = c.x + c.faceX * 17;
    state.ball.y = c.y + c.faceY * 17;
    state.ball.z = 0; state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0;
    state.ball.lastTouch = c.team;
    // A keeper who gathers it distributes quickly.
    if (c.role === 'GK') {
      state.gkHoldT += dt;
      if (state.gkHoldT > 0.8) { state.gkHoldT = 0; passBall(state, c); }
    }
  } else {
    const ev = stepBall(state.ball, dt);
    if (ev === 'goal-home') onGoal('home');
    else if (ev === 'goal-away') onGoal('away');
    else if (ev === 'post') sfx.post();
  }

  updatePlayers(state, dt, input, api);
  resolveTouches(state, dt);

  // Keep the controlled player honest: re-pick after possession changes.
  if (state.ballCarrier && state.ballCarrier.team === 'home' && !state.auto) {
    const ctrl = state.players[state.controlled];
    if (ctrl !== state.ballCarrier && dist(ctrl.x, ctrl.y, state.ball.x, state.ball.y) > 260) chooseControlled(state);
  }
  input.mouse._used = false;
}

let mutedFlag = false;
// ---- render loop ----
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  drawScene(ctx, state, state.t);
  input.endFrame();
  requestAnimationFrame(frame);
}

// Staged screenshot mode: one frozen, deterministic frame.
if (shotMode) {
  applyShot(state, shotMode);
  state.t = 1.234;
  drawScene(ctx, state, state.t);
} else {
  requestAnimationFrame(frame);
}

// Test + debug handle: the playtest reads this, never the DOM.
window.__sunset = {
  get phase() { return state.phase; },
  get score() { return { ...state.score }; },
  get elapsed() { return state.elapsed; },
  get clock() { return clockText(state.elapsed); },
  get stats() { return JSON.parse(JSON.stringify(state.stats)); },
  get difficulty() { return state.difficulty; },
  get ball() { return { x: state.ball.x, y: state.ball.y, z: state.ball.z }; },
  get carrier() { return state.ballCarrier ? `${state.ballCarrier.team}:${state.ballCarrier.role}` : null; },
  get controlled() { const p = state.players[state.controlled]; return p ? `${p.team}:${p.role}:${p.name}` : null; },
  get players() { return state.players.map((p) => ({ team: p.team, role: p.role, x: Math.round(p.x), y: Math.round(p.y), stamina: Math.round(p.stamina) })); },
  get charge() { return { ...state.charge }; },
  get lastGoal() { return state.lastGoal ? { ...state.lastGoal } : null; },
  get events() { return state.events.slice(-8); },
};
window.__sunsetReady = true;
document.getElementById('status').textContent = `Sunset Strikers loaded. Phase: ${state.phase}.`;
