// Sunset Strikers — ball physics: friction, walls, posts, goal detection.
// The ball carries a height z so chip shots arc over the keeper.

import { PITCH, GOAL, clamp } from './config.js';

export function makeBall() {
  return { x: 640, y: 360, z: 0, vx: 0, vy: 0, vz: 0, lastTouch: 'home', loose: true, touchTimer: 0 };
}

// Step the ball one frame. Returns an event string: 'goal-home' | 'goal-away' | 'post' | null.
export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) {
    ball.vz -= 520 * dt; // gravity pulls a lofted ball back down
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
  }
  // Per-frame drag: a rolling ball keeps ~99.3% of its speed per frame (~65%/s),
  // a lofted one ~99.7% — shots still travel, they do not die mid-pitch.
  const groundDrag = ball.z > 0 ? 0.997 : 0.993;
  ball.vx *= Math.pow(groundDrag, dt * 60);
  ball.vy *= Math.pow(groundDrag, dt * 60);
  if (Math.abs(ball.vx) < 4) ball.vx = 0;
  if (Math.abs(ball.vy) < 4) ball.vy = 0;

  // Top and bottom walls always bounce.
  if (ball.y < PITCH.y0 + 9) { ball.y = PITCH.y0 + 9; ball.vy = Math.abs(ball.vy) * 0.72; }
  if (ball.y > PITCH.y1 - 9) { ball.y = PITCH.y1 - 9; ball.vy = -Math.abs(ball.vy) * 0.72; }

  const inMouth = ball.y > GOAL.y0 && ball.y < GOAL.y1;
  // Goal detection: crossing the line inside the mouth, low enough to count.
  if (ball.x < PITCH.x0 - 4 && inMouth && ball.z < 46) return 'goal-away';
  if (ball.x > PITCH.x1 + 4 && inMouth && ball.z < 46) return 'goal-home';
  // End lines are walls ONLY outside the goal mouth: a shot on target must be
  // allowed to cross the line. (A ball too high to score is caught by the net.)
  const scoreable = inMouth && ball.z < 46;
  if (ball.x < PITCH.x0 + 9 && !scoreable) {
    ball.x = PITCH.x0 + 9;
    const nearPost = Math.abs(ball.y - GOAL.y0) < 26 || Math.abs(ball.y - GOAL.y1) < 26;
    ball.vx = Math.abs(ball.vx) * 0.7;
    if (nearPost && Math.abs(ball.vx) > 60) return 'post';
  }
  if (ball.x > PITCH.x1 - 9 && !scoreable) {
    ball.x = PITCH.x1 - 9;
    const nearPost = Math.abs(ball.y - GOAL.y0) < 26 || Math.abs(ball.y - GOAL.y1) < 26;
    ball.vx = -Math.abs(ball.vx) * 0.7;
    if (nearPost && Math.abs(ball.vx) > 60) return 'post';
  }
  // Back of the net: a high ball over the bar (or a goal ball rolling on) is
  // absorbed instead of flying off the pitch.
  if (ball.x < PITCH.x0 - 30) { ball.x = PITCH.x0 - 30; ball.vx = Math.abs(ball.vx) * 0.25; ball.vy *= 0.5; }
  if (ball.x > PITCH.x1 + 30) { ball.x = PITCH.x1 + 30; ball.vx = -Math.abs(ball.vx) * 0.25; ball.vy *= 0.5; }
  // Posts: a ball clipping the mouth edge deflects.
  for (const py of [GOAL.y0, GOAL.y1]) {
    if (Math.abs(ball.x - PITCH.x0) < 14 && Math.abs(ball.y - py) < 10 && Math.abs(ball.vx) > 80) {
      ball.vx = Math.abs(ball.vx) * 0.6; ball.vy = (ball.y > py ? 1 : -1) * 160; return 'post';
    }
    if (Math.abs(ball.x - PITCH.x1) < 14 && Math.abs(ball.y - py) < 10 && Math.abs(ball.vx) > 80) {
      ball.vx = -Math.abs(ball.vx) * 0.6; ball.vy = (ball.y > py ? 1 : -1) * 160; return 'post';
    }
  }
  return null;
}

export function kickBall(ball, tx, ty, speed, loft, team) {
  const dx = tx - ball.x, dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = loft;
  ball.lastTouch = team;
  ball.loose = true;
  ball.touchTimer = 0;
}

export function trapBall(ball, px, py, team) {
  // A player collecting a slow ball: stop it at their feet.
  ball.x = px; ball.y = py;
  ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0;
  ball.lastTouch = team;
  ball.loose = false;
}

export function ballSpeed(ball) { return Math.hypot(ball.vx, ball.vy); }
export function clampToPitch(x, y) {
  return { x: clamp(x, PITCH.x0 + 14, PITCH.x1 - 14), y: clamp(y, PITCH.y0 + 14, PITCH.y1 - 14) };
}
