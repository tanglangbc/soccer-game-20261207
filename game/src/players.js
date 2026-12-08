// Sunset Strikers — squads, roles and AI.
// GK + DF + MF + FW + ST per side. The controlled player is the home outfielder
// nearest the ball; everyone else is driven by role-based AI.

import { PITCH, GOAL, FORMATION, ROLES, DIFFICULTY, clamp, dist, lerp } from './config.js';
import { clampToPitch } from './physics.js';

const NAMES = {
  home: ['MARCO', 'DIEGO', 'LEO', 'RAFI', 'NICO'],
  away: ['OTTO', 'BRUNO', 'KAI', 'MILO', 'FINN'],
};

export function makeSquads() {
  const squads = [];
  for (const team of ['home', 'away']) {
    for (let i = 0; i < 5; i++) {
      squads.push({
        team, role: ROLES[i], num: i + 1, name: NAMES[team][i],
        x: 640, y: 360, vx: 0, vy: 0, faceX: team === 'home' ? 1 : -1, faceY: 0,
        stamina: 100, sprinting: false, sprintDist: 0,
        dive: 0, diveX: 0, diveY: 0, // goalkeeper dive animation timer/target
        aiTimer: Math.random() * 0.5, passCooldown: 0, shootCooldown: 0, tackleCooldown: 0,
        spotX: 640, spotY: 360,
      });
    }
  }
  return squads;
}

// Formation spot for a player, shifted by where the ball is (team shape follows play).
export function formationSpot(p, ball, team) {
  const f = FORMATION[p.num - 1];
  const dir = team === 'home' ? 1 : -1;
  const attackShift = team === 'home'
    ? (ball.x - 640) / 640 * 0.35
    : (640 - ball.x) / 640 * 0.35;
  const bx = 640 + dir * (f.x - 0.5) * (PITCH.x1 - PITCH.x0) * 0.92;
  const by = PITCH.y0 + f.y * (PITCH.y1 - PITCH.y0);
  const sx = clamp(bx + attackShift * 260, PITCH.x0 + 30, PITCH.x1 - 30);
  const sy = clamp(by + (ball.y - 360) * 0.18, PITCH.y0 + 30, PITCH.y1 - 30);
  return { x: sx, y: sy };
}

export function resetPositions(state) {
  for (const p of state.players) {
    const spot = formationSpot(p, state.ball, p.team);
    p.x = spot.x; p.y = spot.y; p.vx = 0; p.vy = 0; p.stamina = 100; p.dive = 0; p.err = 0;
  }
  // Kickoff: the ST of the kicking-off team takes the ball at centre.
  const taker = state.players.find((p) => p.team === state.kickoffTeam && p.role === 'ST');
  taker.x = 640; taker.y = 360;
  state.ball.x = 640; state.ball.y = 360; state.ball.z = 0;
  state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0;
  state.ballCarrier = taker;
  state.ball.lastTouch = state.kickoffTeam;
  state.ball.loose = false;
  state.controlled = state.players.indexOf(state.players.find((p) => p.team === 'home' && p.role === 'ST'));
}

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { p.vx *= 0.8; p.vy *= 0.8; return; }
  const s = Math.min(speed, d / Math.max(dt, 0.001));
  p.vx = (dx / d) * s; p.vy = (dy / d) * s;
  p.x += p.vx * dt; p.y += p.vy * dt;
  p.faceX = dx / d; p.faceY = dy / d;
  const c = clampToPitch(p.x, p.y); p.x = c.x; p.y = c.y;
}

function nearestOpponentToBall(state, team) {
  let best = null, bd = 1e9;
  for (const p of state.players) {
    if (p.team !== team || p.role === 'GK') continue;
    const d = dist(p.x, p.y, state.ball.x, state.ball.y);
    if (d < bd) { bd = d; best = p; }
  }
  return { p: best, d: bd };
}

export function chooseControlled(state) {
  // Home outfielder nearest the ball becomes the controlled player.
  let best = null, bd = 1e9;
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.team !== 'home' || p.role === 'GK') continue;
    const d = dist(p.x, p.y, state.ball.x, state.ball.y);
    if (d < bd) { bd = d; best = i; }
  }
  if (best !== null) state.controlled = best;
}

// Main per-frame update for every player. `api` carries the actions main.js owns.
export function updatePlayers(state, dt, input, api) {
  const diff = DIFFICULTY[state.difficulty];
  const carrier = state.ballCarrier;
  const carrierTeam = carrier ? carrier.team : state.ball.lastTouch;

  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.dive > 0) { // goalkeeper mid-dive: slide to the dive target
      p.dive -= dt;
      p.x = lerp(p.x, p.diveX, Math.min(1, dt * 10));
      p.y = lerp(p.y, p.diveY, Math.min(1, dt * 10));
      continue;
    }
    // Cooldowns tick for every player, every frame.
    p.passCooldown = Math.max(0, p.passCooldown - dt);
    p.shootCooldown = Math.max(0, p.shootCooldown - dt);
    p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    const isControlled = i === state.controlled && p.team === 'home' && !state.auto;
    const isCarrier = carrier === p;

    if (p.role === 'GK') {
      updateGoalkeeper(state, p, dt, diff);
      continue;
    }

    if (isControlled) {
      updateControlled(state, p, dt, input, api, isCarrier);
      continue;
    }

    // ---- AI ----
    const aiSpeed = 185 * (p.team === 'away' ? diff.aiSpeed : 0.96);
    p.aiTimer -= dt;
    if (isCarrier) {
      // AI with the ball: dribble at goal, pass if crowded, shoot in range.
      const goalX = p.team === 'home' ? PITCH.x1 : PITCH.x0;
      const goalY = 360;
      const dGoal = dist(p.x, p.y, goalX, goalY);
      const press = nearestOpponentToBall(state, p.team === 'home' ? 'away' : 'home');
      if (dGoal < 300 && p.shootCooldown <= 0 && state.rng() < diff.aiShoot * dt * 2.2) {
        api.shoot(state, p, state.rng() < 0.5 ? 'placed' : 'driven', 0.55 + state.rng() * 0.35);
        p.shootCooldown = 2.5;
      } else if (press.d < 46 && p.passCooldown <= 0 && state.rng() < diff.aiPass * dt * 2.5) {
        api.passBall(state, p);
        p.passCooldown = 2;
      } else {
        // Sidestep a close presser instead of dribbling straight into them.
        const lane = p.y < 360 ? 1 : -1;
        if (press.d < 70) {
          moveToward(p, p.x + (p.team === 'home' ? 50 : -50), p.y + lane * 130, aiSpeed, dt);
        } else {
          moveToward(p, goalX - (p.team === 'home' ? 40 : -40), goalY + lane * 40, aiSpeed, dt);
        }
      }
    } else if (carrierTeam === p.team) {
      // Teammate of the carrier: offer a lane, stay spread.
      const spot = formationSpot(p, state.ball, p.team);
      const spread = p.num % 2 === 0 ? 46 : -46;
      moveToward(p, spot.x, clamp(spot.y + spread, PITCH.y0 + 26, PITCH.y1 - 26), aiSpeed * 0.85, dt);
    } else {
      // Defending: nearest outfielder presses, the rest hold shape.
      const press = nearestOpponentToBall(state, p.team);
      if (press.p === p && carrier) {
        moveToward(p, carrier.x, carrier.y, aiSpeed * 1.04, dt);
        // AI tackle when right on the carrier — but not spammed: one try per 1.5s.
        if (dist(p.x, p.y, carrier.x, carrier.y) < 26 && p.tackleCooldown <= 0 && state.rng() < 0.9 * dt) {
          p.tackleCooldown = 1.5;
          api.tackle(state, p, carrier);
        }
      } else {
        const spot = formationSpot(p, state.ball, p.team);
        moveToward(p, spot.x, spot.y, aiSpeed * 0.8, dt);
      }
    }
  }
  // Stamina regen for everyone not sprinting.
  for (const p of state.players) {
    if (!p.sprinting) p.stamina = Math.min(100, p.stamina + 11 * dt);
  }
}

function updateGoalkeeper(state, p, dt, diff) {
  const ownGoalX = p.team === 'home' ? PITCH.x0 : PITCH.x1;
  const dir = p.team === 'home' ? 1 : -1;
  const ball = state.ball;
  // Hold the line, tracking the ball — but a shot in flight leaves the keeper
  // a step off its line (p.err, set when the shot is taken), so it can beat him.
  const ballFast = !state.ballCarrier && Math.hypot(ball.vx, ball.vy) > 200;
  const err = ballFast ? (p.err || 0) : 0;
  const gx = ownGoalX + dir * 34;
  const gy = clamp(ball.y + err, GOAL.y0 - 30, GOAL.y1 + 30);
  const speed = 165 * diff.aiReact;
  moveToward(p, gx, gy, speed, dt);
  // Catch only a slow loose ball that reaches the keeper — never a struck shot.
  if (!state.ballCarrier && ball.z < 30 && dist(p.x, p.y, ball.x, ball.y) < 24 && Math.hypot(ball.vx, ball.vy) < 120) {
    state.ballCarrier = p;
    state.ball.lastTouch = p.team;
    state.ball.loose = false;
    state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0; state.ball.z = 0;
    state.events.push({ type: 'save', team: p.team, text: `${p.name} gathers it` });
    state.stats[p.team].saves += 1;
  }
}

function updateControlled(state, p, dt, input, api, isCarrier) {
  const mv = input.moveVector();
  // Mouse: click on the pitch sets a move target for the controlled player.
  let tx = null, ty = null;
  if (input.mouse.down && !input.mouse._used) {
    input.mouse._used = true;
    if (input.mouse.y > PITCH.y0 - 10 && input.mouse.y < PITCH.y1 + 10) { tx = input.mouse.x; ty = input.mouse.y; }
  }
  const sprinting = input.down('Shift') && p.stamina > 1 && (mv.active || tx !== null);
  let speed = 205;
  if (sprinting) {
    speed = 295;
    p.stamina = Math.max(0, p.stamina - 24 * dt);
    p.sprintDist += speed * dt;
    state.stats.home.sprint += speed * dt;
  }
  p.sprinting = sprinting;
  if (mv.active) {
    p.vx = mv.x * speed; p.vy = mv.y * speed;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.faceX = mv.x; p.faceY = mv.y;
    const c = clampToPitch(p.x, p.y); p.x = c.x; p.y = c.y;
  } else if (tx !== null) {
    moveToward(p, tx, ty, speed, dt);
  } else { p.vx *= 0.85; p.vy *= 0.85; }

  if (!isCarrier) return;
  // With the ball: pass, shoot (charge on hold, fire on release), tackle.
  if (input.wasPressed(' ')) api.passBall(state, p);
  if (input.wasPressed('x')) {
    const foe = nearestOpponentToBall(state, 'away');
    if (foe.p && foe.d < 30) api.tackle(state, p, foe.p);
  }
  const chargeKeys = [['j', '1', 'driven'], ['k', '2', 'placed'], ['l', '3', 'chip']];
  for (const [k1, k2, type] of chargeKeys) {
    if (input.down(k1, k2)) {
      if (!state.charge.active) state.charge = { active: true, type, power: 0, startedAt: state.elapsed };
      state.charge.type = type;
      state.charge.power = Math.min(1, state.charge.power + dt / 0.85);
    }
  }
  const released = chargeKeys.some(([k1, k2]) => input.keys.has(k1) === false && input.keys.has(k2) === false) && state.charge.active;
  // Fire when every charge key is released after charging.
  const anyHeld = chargeKeys.some(([k1, k2]) => input.down(k1, k2));
  if (state.charge.active && !anyHeld) {
    api.shoot(state, p, state.charge.type, Math.max(0.25, state.charge.power));
    state.charge = { active: false, type: 'driven', power: 0 };
  }
  void released;
}
