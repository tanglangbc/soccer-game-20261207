// Sunset Strikers — players and AI.
// One job: build the two squads and decide how every non-controlled
// player moves: positioning, pressing, supporting runs, keeper dives.

import {
  PITCH, GOAL_MOUTH, FORMATIONS, PLAYER_NAMES, TEAMS, TUNE, DIFFICULTIES, clamp,
} from './config.js';
import { dist, vecNorm, clampToPitch, goalMouthTop, goalMouthBottom } from './physics.js';

export function createPlayers(rng) {
  const players = [];
  for (const teamId of ['home', 'away']) {
    const formation = FORMATIONS[teamId];
    const names = PLAYER_NAMES[teamId];
    const team = TEAMS[teamId];
    formation.forEach((slot, i) => {
      players.push({
        id: `${teamId}-${i}`,
        team: teamId,
        role: slot.role,
        name: names[i],
        number: i === 0 ? 1 : [4, 5, 8, 9][i - 1],
        homeX: PITCH.x + PITCH.w * slot.x,
        homeY: PITCH.y + PITCH.h * slot.y,
        x: PITCH.x + PITCH.w * slot.x,
        y: PITCH.y + PITCH.h * slot.y,
        vx: 0,
        vy: 0,
        facing: teamId === 'home' ? 1 : -1,
        stamina: 100,
        sprinting: false,
        speed: 1,
        dive: 0, // keeper dive timer: >0 while mid-dive
        diveDir: 0,
        tackleCooldown: 0,
        hasBall: false,
        skin: team.skinTones[Math.floor(rng() * team.skinTones.length)],
        bobPhase: rng() * Math.PI * 2,
      });
    });
  }
  return players;
}

export function resetPositions(players, kickoffTeam) {
  for (const p of players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.dive = 0;
    p.diveDir = 0;
    p.tackleCooldown = 0;
    p.hasBall = false;
  }
  // Kickoff: the conceding team's striker takes the ball at the spot.
  const taker = players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  if (taker) taker.hasBall = true;
  return taker;
}

// The player the human controls: nearest outfield home player to the ball.
export function pickControlled(players, current) {
  const candidates = players.filter((p) => p.team === 'home' && p.role !== 'GK');
  let best = candidates[0];
  let bestD = Infinity;
  for (const p of candidates) {
    const d = dist(p.x, p.y, current?.ballX ?? 640, current?.ballY ?? 360);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// Move a player toward a target at a given speed: steer the velocity
// toward the wanted one, so the player reaches top speed quickly and
// stops promptly instead of sliding.
export function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  const rate = Math.min(1, 10 * dt);
  if (d < 4) {
    const decay = Math.exp(-8 * dt);
    p.vx *= decay;
    p.vy *= decay;
    return;
  }
  const wantX = (dx / d) * speed;
  const wantY = (dy / d) * speed;
  p.vx += (wantX - p.vx) * rate;
  p.vy += (wantY - p.vy) * rate;
  if (Math.abs(p.vx) > 4) p.facing = p.vx > 0 ? 1 : -1;
}

// Apply velocity and pitch bounds (no drag here: movement code steers
// the velocity itself, and tackle lunges decay through that steering).
export function integratePlayer(p, dt) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  clampToPitch(p, p.role === 'GK', p.team);
}

// --- AI -----------------------------------------------------------------

function formationSpot(p, ball, teamAttackingRight) {
  // Shift the formation toward the ball: the team compresses as a unit.
  const shiftX = (ball.x - (PITCH.x + PITCH.w / 2)) * 0.28;
  const shiftY = (ball.y - (PITCH.y + PITCH.h / 2)) * 0.22;
  let x = p.homeX + shiftX;
  let y = p.homeY + shiftY;
  if (p.role === 'FW') {
    // The striker pushes up when their team has the ball.
    x += (teamAttackingRight ? 1 : -1) * 60;
  }
  return { x, y };
}

// Goalkeeper: hold the line between the ball and the centre of the goal,
// step out when the ball is close, dive when a shot is on target.
export function keeperUpdate(p, ball, dt, difficulty, state) {
  const myGoalX = p.team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
  const goalCx = PITCH.y + PITCH.h / 2;
  const ballDist = dist(ball.x, ball.y, myGoalX, goalCx);
  const t = clamp(1 - ballDist / 700, 0, 1);
  // Stand on the line from the ball to the goal centre, a step out.
  const lineX = myGoalX + (p.team === 'home' ? 1 : -1) * (14 + t * 46);
  const lineY = goalCx + clamp((ball.y - goalCx) * 0.42, -GOAL_MOUTH / 2, GOAL_MOUTH / 2);
  if (p.dive > 0) {
    p.dive -= dt;
    p.x += p.diveDir * 520 * dt;
    p.y += p.diveDir * 260 * dt;
    return;
  }
  moveToward(p, lineX, lineY, TUNE.walkSpeed * 0.9, dt);
  // Dive: a fast ball heading for our goal, far enough out to react to
  // (a point-blank shot is unsaveable) and close enough to reach.
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const headingAtUs = p.team === 'home' ? ball.vx < -260 : ball.vx > 260;
  const reach = 150 * difficulty.gkReach;
  if (ballSpeed > 420 && headingAtUs && ballDist > 130 && ballDist < reach + 260) {
    const willEnter = ball.y > goalMouthTop() - 30 && ball.y < goalMouthBottom() + 30;
    if (willEnter && state.rng() < 0.75) {
      p.dive = 0.55;
      p.diveDir = ball.y > goalCx ? 1 : -1;
      // A diving keeper parries the ball back out into play, not a
      // smother: the rebound is live, which is where goals come from.
      ball.vx = -ball.vx * 0.45;
      ball.vy += p.diveDir * 260;
      ball.lift = 0.3;
      state.events.push({ type: 'save', team: p.team, x: p.x, y: p.y });
    } else if (willEnter) {
      // The keeper dives and misses: the dive still shows.
      p.dive = 0.55;
      p.diveDir = ball.y > goalCx ? 1 : -1;
    }
  }
}

// Outfield AI for one player.
export function aiUpdate(p, state, dt) {
  const { ball, players, difficulty } = state;
  const hasBallTeam = state.possession; // 'home' | 'away' | null
  const myTeamHasBall = hasBallTeam === p.team;
  const carrier = players.find((q) => q.hasBall);
  const isClosestToBall = carrier
    ? p === nearestOutfield(players, p.team, ball.x, ball.y)
    : false;

  if (p.role === 'GK') {
    keeperUpdate(p, ball, dt, difficulty, state);
    return;
  }

  if (p.hasBall) {
    // The carrier dribbles toward the opponent goal, steering around
    // the nearest defender.
    const goalX = p.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
    const goalY = PITCH.y + PITCH.h / 2;
    const defender = nearestOutfield(players, p.team === 'home' ? 'away' : 'home', p.x, p.y);
    let tx = goalX;
    let ty = goalY;
    if (defender && dist(p.x, p.y, defender.x, defender.y) < 90) {
      // Sidestep the press: curve away from the defender.
      const away = p.y < defender.y ? -1 : 1;
      ty = p.y + away * 130;
      tx = p.x + (p.team === 'home' ? 60 : -60);
    }
    const speed = TUNE.walkSpeed * 0.98 * (p.team === 'away' ? difficulty.cpuSpeed : 1);
    moveToward(p, tx, ty, speed, dt);
    // AI shoots when in range and the lane is open; passes when pressed.
    const goalDist = dist(p.x, p.y, goalX, goalY);
    if (goalDist < 380 && state.rng() < dt * difficulty.cpuReact * 2.0) {
      state.aiShoot(p);
    } else if (defender && dist(p.x, p.y, defender.x, defender.y) < 60 && state.rng() < dt * difficulty.cpuReact * 2.6) {
      state.aiPass(p);
    }
    return;
  }

  if (myTeamHasBall) {
    // Support: spread out, offer a lane, make a run past the carrier.
    const spot = formationSpot(p, ball, p.team === 'home');
    const carrierX = carrier ? carrier.x : ball.x;
    const ahead = p.team === 'home' ? carrierX + 110 : carrierX - 110;
    const tx = p.role === 'FW' ? ahead : spot.x;
    const ty = p.role === 'FW' ? clamp(ball.y + (p.homeY - (PITCH.y + PITCH.h / 2)) * 0.6, PITCH.y + 40, PITCH.y + PITCH.h - 40) : spot.y;
    const speed = TUNE.walkSpeed * 0.85 * (p.team === 'away' ? difficulty.cpuSpeed : 1);
    moveToward(p, tx, ty, speed, dt);
    return;
  }

  // Defending: the closest outfielder presses the carrier, the rest
  // fall back into shape and cut the passing lanes. Right after a
  // kickoff the press holds for a moment, as the laws require.
  const grace = state.time - (state.kickoffAt || 0) < 1.5;
  if (isClosestToBall && carrier && !grace) {
    const speed = TUNE.walkSpeed * 1.02 * (p.team === 'away' ? difficulty.cpuSpeed : 1);
    moveToward(p, carrier.x, carrier.y, speed, dt);
    // Tackle when in range: a lunge that can win the ball.
    if (dist(p.x, p.y, carrier.x, carrier.y) < TUNE.stealRadius + 6 && p.tackleCooldown <= 0) {
      state.aiTackle(p, carrier);
    }
  } else {
    const spot = formationSpot(p, ball, p.team === 'home');
    // Drop between the ball and our own goal.
    const myGoalX = p.team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
    const tx = (spot.x + myGoalX) / 2 + (ball.x - spot.x) * 0.2;
    const speed = TUNE.walkSpeed * 0.8 * (p.team === 'away' ? difficulty.cpuSpeed : 1);
    moveToward(p, tx, spot.y, speed, dt);
  }
}

export function nearestOutfield(players, team, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== team || p.role === 'GK') continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// Stamina: sprinting drains, resting restores; exhausted players slow.
export function updateStamina(p, sprinting, dt) {
  if (sprinting && p.stamina > 0) {
    p.stamina = Math.max(0, p.stamina - TUNE.sprintDrain * dt);
    p.sprinting = true;
  } else {
    p.stamina = Math.min(100, p.stamina + TUNE.staminaRegen * dt);
    p.sprinting = false;
  }
  p.speed = p.stamina <= 0 ? 0.72 : 1;
}

export { DIFFICULTIES };
