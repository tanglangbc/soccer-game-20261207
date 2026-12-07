// Sunset Strikers — all drawing.
// One job: turn state into pixels — pitch, crowd, players, ball, HUD,
// title spec sheet, goal banner and the full-time screen.

import {
  VIEW_W, VIEW_H, PITCH, GOAL_MOUTH, GOAL_DEPTH, TEAMS, TUNE,
  SPEC_LINES, SHOT_TYPES, DIFFICULTIES, MATCH_MINUTES, clamp, lerp,
} from './config.js';
import { goalMouthTop, goalMouthBottom } from './physics.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// --- Crowd ---------------------------------------------------------------

// Deterministic crowd: positions from the state's seeded RNG at creation.
// The stands sit in the clear strips above the pitch (below the
// scoreboard) and below it (above the bottom HUD row), never over text.
export function createCrowd(rng) {
  const fans = [];
  for (let row = 0; row < TUNE.crowdRows; row += 1) {
    for (let i = 0; i < 120; i += 1) {
      const top = row === 0;
      fans.push({
        x: 60 + rng() * (VIEW_W - 120),
        y: top ? 72 + row * 17 + rng() * 6 : 616 + row * 17 + rng() * 6,
        hue: rng(),
        jump: 0,
        phase: rng() * Math.PI * 2,
      });
    }
  }
  return fans;
}

function drawCrowd(ctx, state) {
  const cheering = state.goalBanner > 0 || state.screen === 'fulltime';
  for (const fan of state.crowd) {
    const jump = cheering ? Math.abs(Math.sin(state.time * 9 + fan.phase)) * 10 : Math.sin(state.time * 2 + fan.phase) * 1.2;
    const y = fan.y - jump;
    const shirt = fan.hue < 0.45 ? '#f5a623' : fan.hue < 0.8 ? '#1fb6a6' : '#e8e4d8';
    ctx.fillStyle = shirt;
    ctx.fillRect(fan.x - 4, y - 7, 8, 10);
    ctx.fillStyle = '#2b2118';
    ctx.beginPath();
    ctx.arc(fan.x, y - 10, 3.4, 0, Math.PI * 2);
    ctx.fill();
    if (cheering && fan.hue < 0.3) {
      // A few fans wave scarves.
      ctx.strokeStyle = '#f5a623';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(fan.x - 6, y - 16);
      ctx.lineTo(fan.x + 6, y - 20 - jump * 0.4);
      ctx.stroke();
    }
  }
}

// --- Pitch ---------------------------------------------------------------

function drawPitch(ctx, state) {
  // Mowing stripes.
  const stripes = 10;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2a8f3c';
    ctx.fillRect(PITCH.x + (PITCH.w / stripes) * i, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  // Floodlight glow at the corners.
  const glow = ctx.createRadialGradient(VIEW_W / 2, PITCH.y + PITCH.h / 2, 100, VIEW_W / 2, PITCH.y + PITCH.h / 2, 720);
  glow.addColorStop(0, 'rgba(255, 244, 200, 0.10)');
  glow.addColorStop(1, 'rgba(255, 244, 200, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

  // Lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  // Penalty boxes.
  const boxW = 150;
  const boxH = 260;
  ctx.strokeRect(PITCH.x, PITCH.y + PITCH.h / 2 - boxH / 2, boxW, boxH);
  ctx.strokeRect(PITCH.x + PITCH.w - boxW, PITCH.y + PITCH.h / 2 - boxH / 2, boxW, boxH);
  const sixW = 62;
  const sixH = 150;
  ctx.strokeRect(PITCH.x, PITCH.y + PITCH.h / 2 - sixH / 2, sixW, sixH);
  ctx.strokeRect(PITCH.x + PITCH.w - sixW, PITCH.y + PITCH.h / 2 - sixH / 2, sixW, sixH);
  // Penalty spots + corner arcs.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(PITCH.x + 104, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(PITCH.x + PITCH.w - 104, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2); ctx.fill();
  for (const [cx, cy, a0] of [
    [PITCH.x, PITCH.y, 0], [PITCH.x + PITCH.w, PITCH.y, Math.PI / 2],
    [PITCH.x, PITCH.y + PITCH.h, -Math.PI / 2], [PITCH.x + PITCH.w, PITCH.y + PITCH.h, Math.PI],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 18, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }

  // Goals: white posts, net mesh, depth.
  drawGoal(ctx, PITCH.x, 'left');
  drawGoal(ctx, PITCH.x + PITCH.w, 'right');
}

function drawGoal(ctx, x, side) {
  const top = goalMouthTop();
  const bottom = goalMouthBottom();
  const dir = side === 'left' ? -1 : 1;
  // Net.
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(Math.min(x, x + dir * GOAL_DEPTH), top, GOAL_DEPTH, GOAL_MOUTH);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= GOAL_DEPTH; gx += 8) {
    ctx.beginPath();
    ctx.moveTo(x + dir * gx, top);
    ctx.lineTo(x + dir * gx, bottom);
    ctx.stroke();
  }
  for (let gy = top; gy <= bottom; gy += 10) {
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.lineTo(x + dir * GOAL_DEPTH, gy);
    ctx.stroke();
  }
  // Posts + crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x + dir * GOAL_DEPTH, top);
  ctx.lineTo(x, top);
  ctx.lineTo(x, bottom);
  ctx.lineTo(x + dir * GOAL_DEPTH, bottom);
  ctx.stroke();
}

// --- Players + ball ------------------------------------------------------

function drawPlayer(ctx, p, state) {
  const team = TEAMS[p.team];
  const isControlled = state.controlled === p;
  const isCarrier = p.hasBall;
  const bob = Math.sin(state.time * 10 + p.bobPhase) * (Math.hypot(p.vx, p.vy) > 40 ? 1.6 : 0.5);
  const diving = p.dive > 0;

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 13, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Controlled-player ring.
  if (isControlled) {
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, TUNE.playerRadius + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - TUNE.playerRadius - 16);
    ctx.lineTo(p.x - 6, p.y - TUNE.playerRadius - 26);
    ctx.lineTo(p.x + 6, p.y - TUNE.playerRadius - 26);
    ctx.closePath();
    ctx.fill();
  }

  const cy = p.y + bob * 0.4;
  const bodyH = diving ? 10 : 22;
  // Legs.
  ctx.strokeStyle = team.shorts;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  const runPhase = state.time * 14 + p.bobPhase;
  const legSwing = Math.hypot(p.vx, p.vy) > 40 ? Math.sin(runPhase) * 6 : 0;
  ctx.beginPath();
  ctx.moveTo(p.x - 4, cy + 6);
  ctx.lineTo(p.x - 5 + legSwing, cy + 15);
  ctx.moveTo(p.x + 4, cy + 6);
  ctx.lineTo(p.x + 5 - legSwing, cy + 15);
  ctx.stroke();
  // Body (kit) — diving keeper lies sideways.
  ctx.save();
  ctx.translate(p.x, cy);
  if (diving) ctx.rotate(p.diveDir * 1.2);
  ctx.fillStyle = team.kit;
  roundRect(ctx, -9, -bodyH, 18, bodyH + 8, 7);
  ctx.fill();
  ctx.fillStyle = team.trim;
  ctx.fillRect(-9, -2, 18, 3);
  // Head.
  ctx.fillStyle = p.skin;
  ctx.beginPath();
  ctx.arc(0, -bodyH - 5, 7.5, 0, Math.PI * 2);
  ctx.fill();
  // Hair.
  ctx.fillStyle = '#241a12';
  ctx.beginPath();
  ctx.arc(0, -bodyH - 7, 7.5, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Shirt number + role tag.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(p.number), p.x, cy - 8);
  if (p.role === 'GK') {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.fillText('GK', p.x, p.y + 26);
  }

  // Stamina arc under a tired carrier.
  if (isCarrier && p.stamina < 45) {
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y + 20, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = p.stamina < 20 ? '#ff5a4e' : '#ffd23f';
    ctx.beginPath();
    ctx.arc(p.x, p.y + 20, 10, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * p.stamina) / 100);
    ctx.stroke();
  }
}

function drawBall(ctx, ball, state) {
  // Shadow + motion trail.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 10, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 260) {
    const steps = 5;
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      ctx.fillStyle = `rgba(255,255,255,${0.22 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(ball.x - ball.vx * 0.012 * i, ball.y - ball.vy * 0.012 * i, TUNE.ballRadius * (1 - t * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Ball: white with black pentagons, spinning.
  ctx.save();
  ctx.translate(ball.x, ball.y);
  ctx.rotate(ball.spin);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, TUNE.ballRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1d2733';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#1d2733';
  ctx.beginPath();
  ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 7, Math.sin(a) * 7, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Goal particles: confetti + rising "GOAL!" text handled by banner.
function drawParticles(ctx, state) {
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rot);
    ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.6);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// --- HUD -----------------------------------------------------------------

export function formatClock(elapsedSeconds) {
  const matchSeconds = (elapsedSeconds / 90) * MATCH_MINUTES * 60;
  const total = Math.min(90 * 60, Math.floor(matchSeconds));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function drawHUD(ctx, state) {
  const s = state.score;
  // Scoreboard bar.
  ctx.fillStyle = 'rgba(10, 16, 24, 0.88)';
  roundRect(ctx, VIEW_W / 2 - 260, 8, 520, 56, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Home kit chip.
  ctx.fillStyle = TEAMS.home.kit;
  roundRect(ctx, VIEW_W / 2 - 246, 20, 74, 32, 6);
  ctx.fill();
  ctx.fillStyle = '#1d2733';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('SUN', VIEW_W / 2 - 209, 37);
  ctx.fillStyle = TEAMS.away.kit;
  roundRect(ctx, VIEW_W / 2 + 172, 20, 74, 32, 6);
  ctx.fill();
  ctx.fillStyle = '#0f2a2e';
  ctx.fillText('HAR', VIEW_W / 2 + 209, 37);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${s.home}  –  ${s.away}`, VIEW_W / 2, 36);

  // Clock.
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(formatClock(state.elapsed), VIEW_W / 2, 58);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('90:00 FULL TIME', VIEW_W / 2 + 130, 58);

  // Difficulty + mute chips, left and right of the bar.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`★ ${state.difficulty.label.toUpperCase()}`, 78, 30);
  ctx.fillText(`SHOT ${state.shotCharge > 0 ? 'CHARGING ' + Math.round(state.shotCharge * 100) + '%' : 'READY'}`, 78, 52);
  ctx.textAlign = 'right';
  ctx.fillText(state.muted ? 'MUTED (M)' : 'SOUND ON (M)', VIEW_W - 78, 30);
  ctx.fillText('R RESTART · P PAUSE', VIEW_W - 78, 52);
  ctx.textAlign = 'center';

  // Shot power bar while charging.
  if (state.shotCharge > 0) {
    const w = 260;
    const x = VIEW_W / 2 - w / 2;
    const y = 72;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x - 4, y - 4, w + 8, 18, 9);
    ctx.fill();
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, '#ffd23f');
    grad.addColorStop(0.7, '#ff9f1c');
    grad.addColorStop(1, '#ff5a4e');
    ctx.fillStyle = grad;
    roundRect(ctx, x, y, w * clamp(state.shotCharge, 0, 1), 10, 5);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('RELEASE TO SHOOT — AIM WITH THE MOUSE', VIEW_W / 2, y + 26);
  }

  // Controlled player's stamina bar, bottom left.
  const p = state.controlled;
  if (p && state.screen === 'play') {
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(10,16,24,0.75)';
    roundRect(ctx, 78, VIEW_H - 52, 230, 34, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(`${p.name.toUpperCase()}  #${p.number}`, 88, VIEW_H - 36);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    roundRect(ctx, 88, VIEW_H - 28, 210, 8, 4);
    ctx.fill();
    ctx.fillStyle = p.stamina < 25 ? '#ff5a4e' : '#37d67a';
    roundRect(ctx, 88, VIEW_H - 28, 210 * (p.stamina / 100), 8, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('STAMINA — SHIFT TO SPRINT', 88, VIEW_H - 12 + 8);
    ctx.textAlign = 'center';
  }

  // Controls hint, bottom right.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('WASD MOVE · SPACE PASS · J / CLICK SHOOT · K TACKLE · SHIFT SPRINT', VIEW_W - 78, VIEW_H - 24);
  ctx.textAlign = 'center';
}

// --- Screens -------------------------------------------------------------

function drawTitle(ctx, state) {
  // Dusk gradient + floodlit pitch silhouette behind the spec sheet.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#1b2a4a');
  sky.addColorStop(0.55, '#c65d3a');
  sky.addColorStop(1, '#2f9e44');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Sun.
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(VIEW_W - 210, 130, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,179,71,0.25)';
  ctx.beginPath();
  ctx.arc(VIEW_W - 210, 130, 84, 0, Math.PI * 2);
  ctx.fill();
  // Pitch silhouette.
  ctx.fillStyle = 'rgba(20,60,30,0.55)';
  ctx.fillRect(0, 480, VIEW_W, 240);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 560);
  ctx.lineTo(VIEW_W, 560);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(VIEW_W / 2, 600, 90, 0, Math.PI * 2);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('A 5-A-SIDE STREET SOCCER GAME · MADE WITH CANVAS 2D · NO FILES BUT ITS OWN', VIEW_W / 2, 44);
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('SUNSET STRIKERS', VIEW_W / 2, 128);
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Amber Quay vs North Pier — 90 seconds, winner takes the street', VIEW_W / 2, 168);

  // Spec sheet panel.
  ctx.fillStyle = 'rgba(10,16,24,0.86)';
  roundRect(ctx, 90, 196, 1100, 330, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,63,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('THE SPEC SHEET', 118, 228);
  ctx.fillStyle = '#ffffff';
  ctx.font = '16px system-ui, sans-serif';
  SPEC_LINES.forEach((line, i) => {
    ctx.fillText(`•  ${line}`, 118, 254 + i * 24);
  });

  // Shot types row.
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('SHOT TYPES', 118, 438);
  SHOT_TYPES.forEach((shot, i) => {
    const x = 118 + i * 360;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    roundRect(ctx, x, 452, 330, 46, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(shot.label, x + 14, 472);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(shot.blurb, x + 14, 490);
  });

  // Difficulty picker.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('PICK A DIFFICULTY — PRESS 1 / 2 / 3 OR CLICK', VIEW_W / 2, 556);
  DIFFICULTIES.forEach((d, i) => {
    const x = VIEW_W / 2 - 330 + i * 220;
    const selected = state.difficulty.id === d.id;
    ctx.fillStyle = selected ? '#ffd23f' : 'rgba(255,255,255,0.14)';
    roundRect(ctx, x, 570, 200, 58, 10);
    ctx.fill();
    ctx.fillStyle = selected ? '#1d2733' : '#ffffff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(`${i + 1} · ${d.label}`, x + 100, 592);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(d.blurb, x + 100, 612);
  });

  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('PRESS ENTER OR CLICK TO KICK OFF', VIEW_W / 2, 668);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('WASD / arrows move · SPACE pass · J or click shoot (hold to charge, aim with mouse) · K tackle · SHIFT sprint', VIEW_W / 2, 694);
}

function drawGoalBanner(ctx, state) {
  const t = state.goalBanner;
  const progress = 1 - t / 2.6;
  const scale = progress < 0.15 ? 0.6 + (progress / 0.15) * 0.4 : 1;
  ctx.save();
  ctx.translate(VIEW_W / 2, 300);
  ctx.scale(scale, scale);
  ctx.globalAlpha = Math.min(1, t * 2);
  ctx.fillStyle = 'rgba(10,16,24,0.82)';
  roundRect(ctx, -260, -70, 520, 140, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.fillText('GOAL!', 0, 8);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  const scorer = state.lastScorer ? state.lastScorer.name : 'Striker';
  ctx.fillText(`${scorer} scores for ${state.lastGoalTeam === 'home' ? 'SUNSET STRIKERS' : 'HARBOR ROVERS'}`, 0, 46);
  ctx.restore();
}

function drawFullTime(ctx, state) {
  ctx.fillStyle = 'rgba(8, 12, 20, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const st = state.stats;
  const result = state.score.home > state.score.away ? 'YOU WIN' : state.score.home < state.score.away ? 'YOU LOSE' : 'DRAW';
  const resultColor = result === 'YOU WIN' ? '#37d67a' : result === 'YOU LOSE' ? '#ff5a4e' : '#ffd23f';

  ctx.textAlign = 'center';
  ctx.fillStyle = resultColor;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('FULL TIME', VIEW_W / 2, 108);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${TEAMS.home.short} ${state.score.home}  –  ${state.score.away} ${TEAMS.away.short}`, VIEW_W / 2, 156);
  ctx.fillStyle = resultColor;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(result, VIEW_W / 2, 196);

  // Stats panel.
  ctx.fillStyle = 'rgba(10,16,24,0.9)';
  roundRect(ctx, VIEW_W / 2 - 330, 220, 660, 300, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('MATCH STATS — SUNSET STRIKERS', VIEW_W / 2, 252);
  const rows = [
    ['Shots', st.shots, st.shotsOnTarget + ' on target'],
    ['Passes', st.passes, st.completedPasses + ' completed'],
    ['Tackles won', st.tackles, ''],
    ['Possession', st.possessionPct + '%', ''],
    ['Saves made', st.saves, ''],
    ['Distance sprinted', Math.round(st.sprintMeters) + ' m', ''],
    ['Best moment', st.bestMoment, ''],
  ];
  ctx.font = '17px system-ui, sans-serif';
  rows.forEach((row, i) => {
    const y = 288 + i * 32;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(row[0], VIEW_W / 2 - 300, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(row[1]), VIEW_W / 2 + 170, y);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(row[2], VIEW_W / 2 + 300, y);
    ctx.font = '17px system-ui, sans-serif';
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('PRESS R OR CLICK TO PLAY AGAIN', VIEW_W / 2, 566);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Sunset Strikers — 5-a-side street soccer · Amber Quay vs North Pier', VIEW_W / 2, 594);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8,12,20,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 48px system-ui, sans-serif';
  ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Press P to resume · R to restart', VIEW_W / 2, VIEW_H / 2 + 30);
}

// --- Main render ---------------------------------------------------------

export function render(ctx, state) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  // Night backdrop.
  ctx.fillStyle = '#141a26';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  if (state.screen === 'title') {
    drawTitle(ctx, state);
    return;
  }

  drawCrowd(ctx, state);
  drawPitch(ctx, state);
  // Ball under players when loose, over when carried is handled by order:
  // draw ball first so players overlap it on a dribble.
  drawBall(ctx, state.ball, state);
  for (const p of state.players) drawPlayer(ctx, p, state);
  drawParticles(ctx, state);
  drawHUD(ctx, state);

  if (state.goalBanner > 0) drawGoalBanner(ctx, state);
  if (state.screen === 'fulltime') drawFullTime(ctx, state);
  if (state.paused) drawPaused(ctx);
}
