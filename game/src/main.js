// Sunset Strikers — game state, loop and rules.
// One job: own the match (title -> kickoff -> play -> goal -> full time),
// wire input to actions, and expose the debug hook the playtest uses.

import {
  VIEW_W, VIEW_H, PITCH, GOAL_MOUTH, MATCH_SECONDS, TEAMS, TUNE,
  DIFFICULTIES, mulberry32, clamp, lerp,
} from './config.js';
import { stepBall, separatePlayers, dist, vecNorm } from './physics.js';
import {
  createPlayers, resetPositions, pickControlled, moveToward, integratePlayer,
  aiUpdate, updateStamina, nearestOutfield,
} from './players.js';
import { render, createCrowd, formatClock } from './render.js';
import { createInput, attachInput, consumeEdges, moveVector } from './input.js';
import { sfx, ensureAudio, toggleMute, isMuted, crowdAmbient } from './audio.js';
import { stageShot, parseShotParams } from './shots.js';

export function createState(seed = 1) {
  const rng = mulberry32(seed);
  const players = createPlayers(rng);
  const state = {
    seed,
    rng,
    screen: 'title', // title | play | fulltime
    phase: 'title', // title | play | goal
    time: 0,
    elapsed: 0, // match seconds played (0..90)
    score: { home: 0, away: 0 },
    players,
    ball: { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2, vx: 0, vy: 0, spin: 0, lift: 0 },
    crowd: createCrowd(rng),
    particles: [],
    possession: null, // 'home' | 'away' | null (loose ball)
    controlled: null,
    difficulty: DIFFICULTIES[1], // Pro by default
    difficultyIndex: 1,
    shotCharge: 0,
    shooting: false,
    goalBanner: 0,
    lastGoalTeam: null,
    lastScorer: null,
    paused: false,
    frozen: false,
    muted: false,
    events: [],
    stats: freshStats(),
  };
  state.controlled = players.find((p) => p.team === 'home' && p.role === 'FW');
  // AI action hooks: players.js calls these when an AI player decides
  // to shoot, pass or tackle. Wired here so staged shots (which run
  // step() before the bootstrap) can use them too.
  state.aiShoot = (p) => {
    if (!p.hasBall) return;
    applyShot(state, p, 0.45 + state.rng() * 0.5);
  };
  state.aiPass = (p) => {
    if (!p.hasBall) return;
    applyPass(state, p);
  };
  state.aiTackle = (p, carrier) => {
    applyTackle(state, p, carrier);
  };
  return state;
}

function freshStats() {
  return {
    shots: 0,
    shotsOnTarget: 0,
    passes: 0,
    completedPasses: 0,
    tackles: 0,
    saves: 0,
    sprintMeters: 0,
    possessionHome: 0,
    possessionAway: 0,
    possessionPct: 50,
    bestMoment: '—',
  };
}

export function startMatch(state) {
  state.score = { home: 0, away: 0 };
  state.elapsed = 0;
  state.stats = freshStats();
  state.goalBanner = 0;
  state.lastGoalTeam = null;
  state.lastScorer = null;
  state.particles = [];
  state.shotCharge = 0;
  state.shooting = false;
  state.paused = false;
  state.screen = 'play';
  state.phase = 'play';
  resetPositions(state.players, 'home');
  const taker = state.players.find((p) => p.hasBall);
  state.ball.x = taker ? taker.x + 24 : PITCH.x + PITCH.w / 2;
  state.ball.y = taker ? taker.y : PITCH.y + PITCH.h / 2;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.possession = 'home';
  state.controlled = pickControlled(state.players, { ballX: state.ball.x, ballY: state.ball.y });
  state.kickoffAt = state.time; // opponents hold their press briefly
  sfx.whistle(1);
  crowdAmbient(true);
}

// --- Actions -------------------------------------------------------------

function aimPoint(state, shooter) {
  // Aim at the goal the shooter attacks, steered by the mouse when the
  // player has moved it recently, else at the far post.
  const goalX = shooter.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const mouthTop = PITCH.y + PITCH.h / 2 - GOAL_MOUTH / 2;
  const mouthBottom = PITCH.y + PITCH.h / 2 + GOAL_MOUTH / 2;
  const input = state.input;
  if (input && performance.now() - input.mouseMovedAt < 2500) {
    return { x: goalX, y: clamp(input.mouseY, mouthTop + 12, mouthBottom - 12) };
  }
  const farPost = shooter.y < PITCH.y + PITCH.h / 2 ? mouthBottom - 14 : mouthTop + 14;
  return { x: goalX, y: farPost };
}

export function applyShot(state, shooter, charge) {
  const aim = aimPoint(state, shooter);
  const speed = lerp(TUNE.shotMinSpeed, TUNE.shotMaxSpeed, clamp(charge, 0, 1));
  const dir = vecNorm({ x: aim.x - shooter.x, y: aim.y - shooter.y });
  shooter.hasBall = false;
  state.ball.x = shooter.x + dir.x * 26;
  state.ball.y = shooter.y + dir.y * 26;
  state.ball.vx = dir.x * speed;
  state.ball.vy = dir.y * speed;
  // A soft tap is a chip: the ball lifts and floats.
  state.ball.lift = charge < 0.35 ? 0.8 : 0.15;
  state.possession = null;
  state.stats.shots += 1;
  const mouthTop = PITCH.y + PITCH.h / 2 - GOAL_MOUTH / 2;
  const mouthBottom = PITCH.y + PITCH.h / 2 + GOAL_MOUTH / 2;
  if (aim.y > mouthTop - 10 && aim.y < mouthBottom + 10) state.stats.shotsOnTarget += 1;
  sfx.kick(charge);
  state.events.push({ type: 'shot', team: shooter.team });
}

export function applyPass(state, passer) {
  const input = state.input;
  // Aim: mouse direction if the mouse moved recently, else the direction
  // the player is moving, else toward the opponent goal.
  let dir;
  if (input && performance.now() - input.mouseMovedAt < 2500) {
    dir = vecNorm({ x: input.mouseX - passer.x, y: input.mouseY - passer.y });
  } else if (state.moveVec && (state.moveVec.x !== 0 || state.moveVec.y !== 0)) {
    dir = state.moveVec;
  } else {
    dir = { x: passer.team === 'home' ? 1 : -1, y: 0 };
  }
  // Best receiver: the teammate most along the aim direction, ahead of
  // the passer, not the keeper unless nobody else is open.
  let best = null;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== passer.team || mate === passer) continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const d = Math.hypot(dx, dy);
    if (d < 30) continue;
    const along = (dx * dir.x + dy * dir.y) / d;
    if (along < 0.25) continue;
    let score = along * 2 - d / 900;
    if (mate.role === 'GK') score -= 1.5;
    if (mate.role === 'FW') score += 0.2;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  // Fallback: nobody ahead (a striker at kickoff has everyone behind
  // him) — pass backwards to the best-placed mate instead of nothing.
  if (!best) {
    for (const mate of state.players) {
      if (mate.team !== passer.team || mate === passer || mate.role === 'GK') continue;
      const d = dist(mate.x, mate.y, passer.x, passer.y);
      if (d < 30) continue;
      const score = -d / 900;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
  }
  if (!best) return false;
  const lead = 0.22; // lead the receiver's run
  const tx = best.x + best.vx * lead;
  const ty = best.y + best.vy * lead;
  const toTarget = vecNorm({ x: tx - passer.x, y: ty - passer.y });
  const passDist = dist(passer.x, passer.y, tx, ty);
  const speed = clamp(TUNE.passSpeed * (0.7 + passDist / 700), 380, 760);
  passer.hasBall = false;
  state.ball.x = passer.x + toTarget.x * 26;
  state.ball.y = passer.y + toTarget.y * 26;
  state.ball.vx = toTarget.x * speed;
  state.ball.vy = toTarget.y * speed;
  state.ball.lift = 0;
  state.possession = null;
  state.stats.passes += 1;
  state.passTarget = best;
  sfx.pass();
  return true;
}

export function applyTackle(state, tackler, carrier) {
  if (tackler.tackleCooldown > 0 || !carrier) return false;
  tackler.tackleCooldown = TUNE.stealCooldown;
  const dir = vecNorm({ x: carrier.x - tackler.x, y: carrier.y - tackler.y });
  tackler.vx += dir.x * TUNE.tackleLunge;
  tackler.vy += dir.y * TUNE.tackleLunge;
  sfx.tackle();
  const d = dist(tackler.x, tackler.y, carrier.x, carrier.y);
  if (d < TUNE.stealRadius + 14 && state.rng() < 0.5) {
    carrier.hasBall = false;
    tackler.hasBall = true;
    state.possession = tackler.team;
    if (tackler.team === 'home') state.stats.tackles += 1;
    state.events.push({ type: 'steal', team: tackler.team });
    return true;
  }
  return false;
}

export function applyGoal(state, team, scorer, silent = false) {
  state.score[team] += 1;
  state.lastGoalTeam = team;
  state.lastScorer = scorer;
  state.phase = 'goal';
  state.goalBanner = 2.6;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.possession = null;
  if (team === 'home') {
    state.stats.bestMoment = `${Math.floor((state.elapsed / MATCH_SECONDS) * 90)}′ ${scorer ? scorer.name : 'Striker'} scores`;
  }
  // Confetti burst at the goal that was just scored.
  const goalX = team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const goalY = PITCH.y + PITCH.h / 2;
  const colors = ['#ffd23f', '#f5a623', '#1fb6a6', '#ffffff', '#ff5a4e', '#37d67a'];
  for (let i = 0; i < 140; i += 1) {
    state.particles.push({
      x: goalX + (state.rng() - 0.5) * 60,
      y: goalY + (state.rng() - 0.5) * 120,
      vx: (state.rng() - 0.5) * 260,
      vy: -60 - state.rng() * 260,
      size: 4 + state.rng() * 6,
      color: colors[Math.floor(state.rng() * colors.length)],
      rot: state.rng() * Math.PI,
      vr: (state.rng() - 0.5) * 8,
      life: 1.6 + state.rng() * 0.8,
      maxLife: 2.4,
    });
  }
  if (!silent) {
    if (team === 'home') sfx.cheer();
    else sfx.groan();
    sfx.whistle(1);
  }
}

function resetAfterGoal(state) {
  const conceding = state.lastGoalTeam === 'home' ? 'away' : 'home';
  resetPositions(state.players, conceding);
  const taker = state.players.find((p) => p.hasBall);
  state.ball.x = taker ? taker.x + (taker.team === 'home' ? 24 : -24) : PITCH.x + PITCH.w / 2;
  state.ball.y = taker ? taker.y : PITCH.y + PITCH.h / 2;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.lift = 0;
  state.possession = conceding;
  state.phase = 'play';
  state.controlled = pickControlled(state.players, { ballX: state.ball.x, ballY: state.ball.y });
  state.kickoffAt = state.time; // opponents hold their press briefly
}

function endMatch(state) {
  state.screen = 'fulltime';
  state.phase = 'fulltime';
  const total = state.stats.possessionHome + state.stats.possessionAway;
  state.stats.possessionPct = total > 0 ? Math.round((state.stats.possessionHome / total) * 100) : 50;
  sfx.fullTime();
  crowdAmbient(false);
}

// Ball trapping: a loose ball slows into a nearby player's feet. Only
// a slow ball can be trapped — a driven shot flies past outfielders,
// and only the intended receiver can take a firm pass first time.
function trapBall(state) {
  const ball = state.ball;
  if (state.possession) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  for (const p of state.players) {
    if (dist(p.x, p.y, ball.x, ball.y) < 26) {
      const isTarget = state.passTarget === p;
      if (speed > 760) return; // too hot for anyone
      if (speed > 420 && !isTarget) continue; // firm ball: only the receiver takes it
      // The keeper only traps inside his own box; outfielders anywhere.
      if (p.role === 'GK' && dist(ball.x, ball.y, p.team === 'home' ? PITCH.x : PITCH.x + PITCH.w, PITCH.y + PITCH.h / 2) > 190) continue;
      p.hasBall = true;
      ball.vx = 0;
      ball.vy = 0;
      state.possession = p.team;
      if (isTarget) {
        state.stats.completedPasses += 1;
        state.passTarget = null;
      }
      return;
    }
  }
}

// --- Step ----------------------------------------------------------------

export function step(state, dt, edges = {}) {
  state.time += dt;

  // Title screen: idle animation only; difficulty + start handled here.
  if (state.screen === 'title') {
    if (edges.difficulty) {
      const idx = clamp(edges.difficulty - 1, 0, DIFFICULTIES.length - 1);
      state.difficultyIndex = idx;
      state.difficulty = DIFFICULTIES[idx];
      sfx.click();
    }
    if (edges.start || edges.clicked) {
      ensureAudio();
      sfx.click();
      startMatch(state);
    }
    return;
  }

  if (state.screen === 'fulltime') {
    if (edges.restart || edges.clicked) {
      sfx.click();
      startMatch(state);
    }
    return;
  }

  // In play.
  if (edges.pause) state.paused = !state.paused;
  if (edges.mute) {
    state.muted = toggleMute();
  }
  if (edges.restart) {
    startMatch(state);
    return;
  }
  if (state.paused) return;

  // Goal celebration: confetti falls, banner counts down, clock holds.
  if (state.phase === 'goal') {
    state.goalBanner -= dt;
    updateParticles(state, dt);
    if (state.goalBanner <= 0) resetAfterGoal(state);
    return;
  }

  // Match clock.
  state.elapsed += dt;
  if (state.elapsed >= MATCH_SECONDS) {
    state.elapsed = MATCH_SECONDS;
    endMatch(state);
    return;
  }

  const input = state.input;
  const mv = input ? moveVector(input) : { x: 0, y: 0 };
  state.moveVec = mv;

  // Controlled player: move + sprint + stamina. Steering the velocity
  // toward the wanted one keeps top speed exact and stopping prompt.
  const ctrl = state.controlled;
  if (ctrl) {
    const sprinting = input ? input.sprint && (mv.x !== 0 || mv.y !== 0) && ctrl.stamina > TUNE.staminaMinToSprint : false;
    updateStamina(ctrl, sprinting, dt);
    const speed = (sprinting ? TUNE.sprintSpeed : TUNE.walkSpeed) * ctrl.speed;
    if (sprinting) state.stats.sprintMeters += speed * dt * 0.02;
    const rate = Math.min(1, 12 * dt);
    if (mv.x !== 0 || mv.y !== 0) {
      ctrl.vx += (mv.x * speed - ctrl.vx) * rate;
      ctrl.vy += (mv.y * speed - ctrl.vy) * rate;
    } else if (state.possession === 'away' && !ctrl.hasBall) {
      // Assisted defending: with no keys held, the controlled player
      // presses the carrier like an AI teammate would, so the match
      // never stalls while the human watches. Any key takes over.
      const carrier = state.players.find((p) => p.hasBall);
      if (carrier) {
        const dx = carrier.x - ctrl.x;
        const dy = carrier.y - ctrl.y;
        const d = Math.hypot(dx, dy);
        if (d > 4) {
          ctrl.vx += ((dx / d) * speed * 0.95 - ctrl.vx) * rate;
          ctrl.vy += ((dy / d) * speed * 0.95 - ctrl.vy) * rate;
        }
      } else {
        const decay = Math.exp(-8 * dt);
        ctrl.vx *= decay;
        ctrl.vy *= decay;
      }
    } else {
      const decay = Math.exp(-8 * dt);
      ctrl.vx *= decay;
      ctrl.vy *= decay;
    }
    if (Math.abs(ctrl.vx) > 4) ctrl.facing = ctrl.vx > 0 ? 1 : -1;
  }

  // Shot charging: hold J / click to charge, release to shoot.
  if (ctrl && ctrl.hasBall) {
    if (input && input.shootHeld) {
      state.shotCharge = Math.min(1, state.shotCharge + dt / TUNE.shotChargeTime);
      state.shooting = true;
    } else if (edges.shootReleased && state.shooting) {
      applyShot(state, ctrl, state.shotCharge);
      state.shotCharge = 0;
      state.shooting = false;
    }
  } else {
    state.shotCharge = 0;
    state.shooting = false;
  }

  // Pass / tackle edges, only when the controlled player has the ball
  // (pass) or is defending (tackle).
  if (edges.pass && ctrl && ctrl.hasBall) applyPass(state, ctrl);
  if (edges.tackle && ctrl && !ctrl.hasBall) {
    const carrier = state.players.find((p) => p.hasBall && p.team !== 'home');
    if (carrier) applyTackle(state, ctrl, carrier);
  }
  if (edges.switchPlayer && ctrl) {
    // Cycle control to the next-nearest home outfielder.
    const outs = state.players.filter((p) => p.team === 'home' && p.role !== 'GK' && p !== ctrl);
    outs.sort((a, b) => dist(a.x, a.y, state.ball.x, state.ball.y) - dist(b.x, b.y, state.ball.x, state.ball.y));
    if (outs.length > 0) state.controlled = outs[0];
  }

  // AI for everyone except the controlled player.
  for (const p of state.players) {
    if (p === ctrl) continue;
    aiUpdate(p, state, dt);
  }

  // Cooldowns + stamina for AI players (they jog, they tire a little).
  for (const p of state.players) {
    if (p.tackleCooldown > 0) p.tackleCooldown -= dt;
    if (p !== ctrl) updateStamina(p, false, dt);
    integratePlayer(p, dt);
  }
  separatePlayers(state.players);

  // Ball: carried ball rides with its carrier; loose ball has physics.
  const carrier = state.players.find((p) => p.hasBall);
  if (carrier) {
    state.ball.x = carrier.x + carrier.facing * TUNE.dribbleOffset;
    state.ball.y = carrier.y + 4;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.spin += dt * 2;
    if (state.possession === 'home') state.stats.possessionHome += dt;
    else state.stats.possessionAway += dt;
  } else {
    const scored = stepBall(state.ball, dt, state.events);
    if (scored) {
      const scorer = state.players.find((p) => p.team === scored && p.role === 'FW') ||
        state.players.find((p) => p.team === scored);
      applyGoal(state, scored, scorer);
    } else {
      trapBall(state);
    }
  }
  if (state.ball.lift > 0) state.ball.lift = Math.max(0, state.ball.lift - dt * 1.4);

  // Re-pick the controlled player when possession changes hands.
  if (state.possession !== state.lastPossession) {
    state.lastPossession = state.possession;
    state.controlled = pickControlled(state.players, { ballX: state.ball.x, ballY: state.ball.y });
  }

  // Consume AI sound events.
  for (const ev of state.events) {
    if (ev.type === 'save') state.stats.saves += 1;
    if (ev.type === 'post') sfx.post();
  }
  state.events.length = 0;
  updateParticles(state, dt);
}

function updateParticles(state, dt) {
  for (const pt of state.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 320 * dt;
    pt.rot += pt.vr * dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
}

// --- Bootstrap (continued) -------------------------------------------

// (AI action hooks live in createState, above, so staged shots work.)

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const { shot, seed } = parseShotParams(window.location.search);
const frozen = shot !== null;

const state = frozen ? stageShot(shot, seed) : createState(seed);
state.frozen = frozen;
state.input = createInput();
attachInput(canvas, state.input);
// The canvas takes keyboard focus so real key presses reach the game
// without a click first (headless browsers need an explicit focus).
canvas.focus();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const edges = consumeEdges(state.input);
  // Clicks on the title screen pick a difficulty chip first.
  if (edges.clicked && state.screen === 'title') {
    const idx = difficultyChipAt(edges.clickX, edges.clickY);
    if (idx >= 0) {
      state.difficultyIndex = idx;
      state.difficulty = DIFFICULTIES[idx];
      edges.clicked = false;
      edges.start = false;
      sfx.click();
    }
  }
  step(state, dt, edges);
  render(ctx, state);
  if (!state.frozen) requestAnimationFrame(frame);
}

function difficultyChipAt(x, y) {
  if (y < 570 || y > 628) return -1;
  for (let i = 0; i < 3; i += 1) {
    const chipX = VIEW_W / 2 - 330 + i * 220;
    if (x >= chipX && x <= chipX + 200) return i;
  }
  return -1;
}

if (frozen) {
  render(ctx, state);
} else {
  requestAnimationFrame(frame);
}

// Debug hook for the playtest harness.
window.__soccer = {
  state() {
    const carrier = state.players.find((p) => p.hasBall);
    return {
      screen: state.screen,
      phase: state.phase,
      elapsed: Math.round(state.elapsed * 100) / 100,
      clock: formatClock(state.elapsed),
      score: { ...state.score },
      possession: state.possession,
      carrier: carrier ? carrier.id : null,
      controlled: state.controlled ? state.controlled.id : null,
      controlledX: state.controlled ? Math.round(state.controlled.x) : 0,
      controlledY: state.controlled ? Math.round(state.controlled.y) : 0,
      ballX: Math.round(state.ball.x),
      ballY: Math.round(state.ball.y),
      ballSpeed: Math.round(Math.hypot(state.ball.vx, state.ball.vy)),
      shotCharge: Math.round(state.shotCharge * 100) / 100,
      goalBanner: Math.round(state.goalBanner * 100) / 100,
      paused: state.paused,
      difficulty: state.difficulty.id,
      stats: { ...state.stats },
      players: state.players.map((p) => ({ id: p.id, x: Math.round(p.x), y: Math.round(p.y), hasBall: p.hasBall })),
    };
  },
  screen() { return state.screen; },
  start() {
    ensureAudio();
    startMatch(state);
    render(ctx, state);
    return this.state();
  },
  // Drive the controlled player with synthetic keys for `seconds`.
  drive(keys, seconds) {
    const input = state.input;
    const saved = {};
    for (const k of ['up', 'down', 'left', 'right', 'sprint']) {
      saved[k] = input[k];
      input[k] = keys.includes(k);
    }
    const n = Math.round(seconds * 60);
    for (let i = 0; i < n; i += 1) step(state, 1 / 60, {});
    for (const k of ['up', 'down', 'left', 'right', 'sprint']) input[k] = saved[k];
    render(ctx, state);
    return this.state();
  },
  pass() {
    step(state, 1 / 60, { pass: true });
    render(ctx, state);
    return this.state();
  },
  // Charge then release a shot with the controlled player.
  shoot(chargeSeconds = 0.6) {
    const input = state.input;
    input.shootHeld = true;
    const n = Math.round(chargeSeconds * 60);
    for (let i = 0; i < n; i += 1) step(state, 1 / 60, {});
    input.shootHeld = false;
    step(state, 1 / 60, { shootReleased: true });
    render(ctx, state);
    return this.state();
  },
  tackle() {
    step(state, 1 / 60, { tackle: true });
    render(ctx, state);
    return this.state();
  },
  // Fast-forward the live loop (real play, no teleport) until a goal
  // happens or `seconds` run out. Returns the goal, if any.
  playUntilGoal(seconds) {
    const before = { ...state.score };
    const n = Math.round(seconds * 60);
    for (let i = 0; i < n; i += 1) {
      step(state, 1 / 60, {});
      if (state.score.home !== before.home || state.score.away !== before.away) {
        render(ctx, state);
        return { goal: true, score: { ...state.score }, elapsed: state.elapsed };
      }
      if (state.screen === 'fulltime') break;
    }
    render(ctx, state);
    return { goal: false, score: { ...state.score }, elapsed: state.elapsed };
  },
  // Force the ball on a scoring line into the away goal: proves the
  // goal path end to end (physics -> banner -> score -> kickoff).
  // Point-blank at the top corner: inside the keeper's reaction range,
  // so no dive can stop it — deterministic by construction.
  forceGoal() {
    const ball = state.ball;
    const carrier = state.players.find((p) => p.hasBall);
    if (carrier) carrier.hasBall = false;
    state.possession = null;
    ball.x = PITCH.x + PITCH.w - 60;
    ball.y = PITCH.y + PITCH.h / 2 - 60;
    ball.vx = 950;
    ball.vy = 0;
    for (let i = 0; i < 120 && state.phase !== 'goal'; i += 1) step(state, 1 / 60, {});
    render(ctx, state);
    return this.state();
  },
  // Fast-forward to full time.
  playToFullTime() {
    const n = Math.ceil((MATCH_SECONDS - state.elapsed) * 60) + 30;
    for (let i = 0; i < n && state.screen !== 'fulltime'; i += 1) step(state, 1 / 60, {});
    render(ctx, state);
    return this.state();
  },
  restart() {
    startMatch(state);
    render(ctx, state);
    return this.state();
  },
};
