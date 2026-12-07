// Sunset Strikers — ball and body physics.
// One job: vectors, friction, wall/post bounces and goal detection.

import { PITCH, GOAL_MOUTH, GOAL_DEPTH, TUNE } from './config.js';

export function makeVec(x = 0, y = 0) {
  return { x, y };
}

export function vecLen(v) {
  return Math.hypot(v.x, v.y);
}

export function vecNorm(v) {
  const len = vecLen(v);
  if (len < 1e-6) return { x: 0, y: 0 };
  return { x: v.x / len, y: v.y / len };
}

export function vecScale(v, s) {
  return { x: v.x * s, y: v.y * s };
}

export function vecAdd(a, b) {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// Goal mouth vertical span, in pitch coordinates.
export function goalMouthTop() {
  return PITCH.y + PITCH.h / 2 - GOAL_MOUTH / 2;
}

export function goalMouthBottom() {
  return PITCH.y + PITCH.h / 2 + GOAL_MOUTH / 2;
}

// Move the ball one step: friction, side walls, goal posts, net back.
// Returns 'home' | 'away' | null — which team just scored, if any.
// `events` (optional) collects { type: 'post' } when a post is struck.
export function stepBall(ball, dt, events = null) {
  const damp = Math.exp(-TUNE.ballFriction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < TUNE.ballStopSpeed) {
    ball.vx = 0;
    ball.vy = 0;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.spin += speed * dt * 0.02;

  const r = TUNE.ballRadius;
  const top = PITCH.y + r;
  const bottom = PITCH.y + PITCH.h - r;
  const mouthTop = goalMouthTop();
  const mouthBottom = goalMouthBottom();

  // Top / bottom walls: bounce.
  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy) * 0.82;
  } else if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -Math.abs(ball.vy) * 0.82;
  }

  // Goal posts: the two mouth corners on each side bounce the ball.
  const postBounce = (px, py) => {
    const d = dist(ball.x, ball.y, px, py);
    if (d < r + 4 && d > 0.001) {
      const nx = (ball.x - px) / d;
      const ny = (ball.y - py) / d;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 2 * dot * nx;
        ball.vy -= 2 * dot * ny;
        ball.vx *= 0.86;
        ball.vy *= 0.86;
      }
      ball.x = px + nx * (r + 4);
      ball.y = py + ny * (r + 4);
      if (events) events.push({ type: 'post' });
      return true;
    }
    return false;
  };
  postBounce(PITCH.x, mouthTop);
  postBounce(PITCH.x, mouthBottom);
  postBounce(PITCH.x + PITCH.w, mouthTop);
  postBounce(PITCH.x + PITCH.w, mouthBottom);

  // Goal lines: inside the mouth the ball crosses into the net.
  if (ball.x < PITCH.x - GOAL_DEPTH && ball.y > mouthTop && ball.y < mouthBottom) {
    return 'away'; // ball entered the left (home) goal: away scores
  }
  if (ball.x > PITCH.x + PITCH.w + GOAL_DEPTH && ball.y > mouthTop && ball.y < mouthBottom) {
    return 'home'; // ball entered the right (away) goal: home scores
  }

  // Outside the mouth, the end lines bounce the ball back in.
  if (ball.x < PITCH.x + r && !(ball.y > mouthTop && ball.y < mouthBottom)) {
    ball.x = PITCH.x + r;
    ball.vx = Math.abs(ball.vx) * 0.8;
  } else if (ball.x > PITCH.x + PITCH.w - r && !(ball.y > mouthTop && ball.y < mouthBottom)) {
    ball.x = PITCH.x + PITCH.w - r;
    ball.vx = -Math.abs(ball.vx) * 0.8;
  }

  // Inside the net, the back of the net stops the ball.
  if (ball.x < PITCH.x - GOAL_DEPTH + r) ball.x = PITCH.x - GOAL_DEPTH + r;
  if (ball.x > PITCH.x + PITCH.w + GOAL_DEPTH - r) ball.x = PITCH.x + PITCH.w + GOAL_DEPTH - r;
  return null;
}

// Push two overlapping players apart so the pack never stacks.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = TUNE.playerRadius * 2 - 2;
      if (d < min && d > 0.001) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

// Keep a player inside the pitch (keepers stay near their own goal).
export function clampToPitch(p, isKeeper, teamId) {
  const m = TUNE.playerRadius;
  p.x = Math.max(PITCH.x + m, Math.min(PITCH.x + PITCH.w - m, p.x));
  p.y = Math.max(PITCH.y + m, Math.min(PITCH.y + PITCH.h - m, p.y));
  if (isKeeper) {
    const zone = PITCH.w * 0.16;
    if (teamId === 'home') p.x = Math.max(PITCH.x + m, Math.min(PITCH.x + zone, p.x));
    else p.x = Math.max(PITCH.x + PITCH.w - zone, Math.min(PITCH.x + PITCH.w - m, p.x));
  }
}
