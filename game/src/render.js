// Sunset Strikers — all canvas drawing: pitch, crowd, players, ball, HUD, screens.

import { W, H, PITCH, GOAL, CENTER, GOAL_BANNER_SECONDS, TEAMS, DIFFICULTY, DIFFICULTY_ORDER, SHOT_TYPES, clockText } from './config.js';

const FONT = (px, weight = 700) => `${weight} ${px}px "Arial Black", Arial, sans-serif`;
const BODY = (px, weight = 600) => `${weight} ${px}px Arial, sans-serif`;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawPitch(ctx, state, t) {
  // Sunset gradient sky above and below the pitch, stands at the edges.
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#2b1055'); sky.addColorStop(0.45, '#7597de'); sky.addColorStop(1, '#ff7e5f');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // Sun.
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(1060, 62, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,209,102,0.25)';
  ctx.beginPath(); ctx.arc(1060, 62, 52, 0, Math.PI * 2); ctx.fill();
  // Stands.
  ctx.fillStyle = '#1d1a33'; ctx.fillRect(0, 0, W, 88); ctx.fillRect(0, 632, W, 88);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let x = 0; x < W; x += 46) { ctx.fillRect(x, 0, 2, 88); ctx.fillRect(x, 632, 2, 88); }
  // Crowd.
  const cheer = state.crowdCheer;
  for (const c of state.crowd) {
    const jump = cheer > 0 ? Math.sin(t * 14 + c.phase) * c.amp * cheer * 3 : Math.sin(t * 2 + c.phase) * 0.6;
    ctx.fillStyle = c.c;
    ctx.beginPath(); ctx.arc(c.x, c.y + jump, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(c.x - 4, c.y + jump + 4, 8, 6);
  }
  // Pitch grass with mowing stripes.
  ctx.save();
  ctx.fillStyle = '#2f9e44';
  ctx.fillRect(PITCH.x0, PITCH.y0, PITCH.x1 - PITCH.x0, PITCH.y1 - PITCH.y0);
  for (let i = 0; i < 10; i++) {
    if (i % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(PITCH.x0 + i * 115.2, PITCH.y0, 115.2, PITCH.y1 - PITCH.y0); }
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x0, PITCH.y0, PITCH.x1 - PITCH.x0, PITCH.y1 - PITCH.y0);
  // Halfway line + centre circle + spot.
  ctx.beginPath(); ctx.moveTo(CENTER.x, PITCH.y0); ctx.lineTo(CENTER.x, PITCH.y1); ctx.stroke();
  ctx.beginPath(); ctx.arc(CENTER.x, CENTER.y, 78, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(CENTER.x, CENTER.y, 5, 0, Math.PI * 2); ctx.fill();
  // Penalty boxes and arcs.
  for (const left of [true, false]) {
    const bx = left ? PITCH.x0 : PITCH.x1 - 150;
    ctx.strokeRect(bx, 216, 150, 288);
    const sx = left ? PITCH.x0 : PITCH.x1 - 62;
    ctx.strokeRect(sx, 276, 62, 168);
    ctx.beginPath();
    ctx.arc(left ? PITCH.x0 + 150 : PITCH.x1 - 150, CENTER.y, 62, left ? -Math.PI / 3 : Math.PI * 2 / 3, left ? Math.PI / 3 : Math.PI * 4 / 3);
    ctx.stroke();
    // Goal boxes behind the line.
    ctx.fillStyle = '#dfe7ef';
    ctx.fillRect(left ? PITCH.x0 - GOAL.depth : PITCH.x1, GOAL.y0, GOAL.depth, GOAL.y1 - GOAL.y0);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
    ctx.strokeRect(left ? PITCH.x0 - GOAL.depth : PITCH.x1, GOAL.y0, GOAL.depth, GOAL.y1 - GOAL.y0);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3;
  }
  ctx.restore();
  // Floodlight glow corners.
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(PITCH.x0, PITCH.y0, 200, 40); ctx.fillRect(PITCH.x1 - 200, PITCH.y1 - 40, 200, 40);
}

function drawPlayer(ctx, p, state, t) {
  const team = TEAMS[p.team];
  const isControlled = state.players[state.controlled] === p && p.team === 'home' && state.phase === 'play';
  const shadow = 13;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + shadow, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Controlled-player ring.
  if (isControlled) {
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, 20 + Math.sin(t * 6) * 2, 0, Math.PI * 2); ctx.stroke();
  }
  // Dive stretch for the keeper.
  const stretch = p.dive > 0 ? 1.5 : 1;
  // Body: kit circle with trim ring, number, head.
  ctx.fillStyle = team.kit;
  ctx.beginPath(); ctx.arc(p.x, p.y, 13 * stretch, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = team.kitTrim; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(p.x, p.y, 13 * stretch, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = FONT(11); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 0.5);
  ctx.fillStyle = team.skin[p.num - 1];
  ctx.beginPath(); ctx.arc(p.x, p.y - 15, 6, 0, Math.PI * 2); ctx.fill();
  // Stamina bar under tired players.
  if (p.stamina < 45) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(p.x - 13, p.y + 18, 26, 4);
    ctx.fillStyle = p.stamina < 20 ? '#ef476f' : '#ffd166';
    ctx.fillRect(p.x - 13, p.y + 18, 26 * (p.stamina / 100), 4);
  }
  // Name tag for the carrier.
  if (state.ballCarrier === p) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(ctx, p.x - 26, p.y - 34, 52, 15, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = BODY(10); ctx.fillText(p.name, p.x, p.y - 26);
  }
}

export function drawBall(ctx, ball) {
  const sh = 1 + ball.z / 120;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(ball.x, ball.y + 8, 8 * sh, 3.5 * sh, 0, 0, Math.PI * 2); ctx.fill();
  const by = ball.y - ball.z * 0.55;
  ctx.fillStyle = '#f8f9fa';
  ctx.beginPath(); ctx.arc(ball.x, by, 9, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#212529'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(ball.x, by, 9, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#212529';
  ctx.beginPath(); ctx.arc(ball.x, by, 3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x - 6, by - 4, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x + 6, by - 4, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x, by + 6, 1.8, 0, Math.PI * 2); ctx.fill();
}

function drawConfetti(ctx, state) {
  for (const c of state.confetti) {
    ctx.fillStyle = c.color;
    ctx.save();
    ctx.translate(c.x, c.y); ctx.rotate(c.rot);
    ctx.fillRect(-4, -2, 8, 4);
    ctx.restore();
  }
}

export function drawHUD(ctx, state) {
  const s = state.score;
  // Scoreboard.
  ctx.fillStyle = 'rgba(10,10,20,0.82)';
  rr(ctx, 440, 8, 400, 64, 10); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
  rr(ctx, 440, 8, 400, 64, 10); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ff7a1a'; ctx.font = FONT(20);
  ctx.fillText('SUN', 490, 30);
  ctx.fillStyle = '#fff'; ctx.font = FONT(26);
  ctx.fillText(`${s.home}  -  ${s.away}`, 640, 30);
  ctx.fillStyle = '#2f7fe0'; ctx.font = FONT(20);
  ctx.fillText('DCK', 790, 30);
  ctx.fillStyle = '#ffd166'; ctx.font = BODY(15);
  ctx.fillText(clockText(state.elapsed), 640, 56);
  // Difficulty + possession bar.
  ctx.fillStyle = 'rgba(10,10,20,0.7)';
  rr(ctx, 16, 8, 210, 30, 8); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = BODY(13); ctx.textAlign = 'left';
  ctx.fillText(`DIFFICULTY  ${state.difficulty.toUpperCase()}`, 28, 24);
  const possTotal = Math.max(1, state.possTime.home + state.possTime.away);
  const homeShare = state.possTime.home / possTotal;
  ctx.fillStyle = 'rgba(10,10,20,0.7)';
  rr(ctx, 1054, 8, 210, 30, 8); ctx.fill();
  ctx.fillStyle = '#ff7a1a'; ctx.fillRect(1062, 16, 194 * homeShare, 14);
  ctx.fillStyle = '#2f7fe0'; ctx.fillRect(1062 + 194 * homeShare, 16, 194 * (1 - homeShare), 14);
  ctx.fillStyle = '#fff'; ctx.font = BODY(11); ctx.textAlign = 'center';
  ctx.fillText('POSSESSION', 1159, 24);
  // Shot power bar while charging.
  if (state.charge.active) {
    const ch = state.charge;
    const def = SHOT_TYPES[ch.type];
    ctx.fillStyle = 'rgba(10,10,20,0.8)';
    rr(ctx, 490, 640, 300, 44, 10); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = BODY(13); ctx.textAlign = 'left';
    ctx.fillText(`${def.name} SHOT — release to fire`, 502, 658);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(502, 666, 276, 10);
    const grad = ctx.createLinearGradient(502, 0, 778, 0);
    grad.addColorStop(0, '#06d6a0'); grad.addColorStop(0.6, '#ffd166'); grad.addColorStop(1, '#ef476f');
    ctx.fillStyle = grad; ctx.fillRect(502, 666, 276 * ch.power, 10);
  }
  // Hint line.
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = BODY(13); ctx.textAlign = 'center';
  ctx.fillText('WASD move · SPACE pass · J/K/L shoot · X tackle · SHIFT sprint · P pause · R restart', 640, 706);
}

export function drawGoalBanner(ctx, state) {
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, H);
  const pop = 1 + Math.sin(Math.min(1, (GOAL_BANNER_SECONDS - state.bannerTimer) * 4)) * 0.06;
  ctx.save();
  ctx.translate(640, 300); ctx.scale(pop, pop);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = FONT(92);
  ctx.lineWidth = 10; ctx.strokeStyle = '#1c1c22';
  ctx.strokeText('GOAL!', 0, 0);
  ctx.fillStyle = '#ffd166'; ctx.fillText('GOAL!', 0, 0);
  ctx.restore();
  ctx.fillStyle = '#fff'; ctx.font = BODY(22); ctx.textAlign = 'center';
  const last = state.lastGoal;
  ctx.fillText(last ? `${last.scorer} scores for ${last.team === 'home' ? 'SUNSET STRIKERS' : 'DOCKLAND ROVERS'} — ${last.type} finish at ${last.clock}` : '', 640, 380);
  ctx.font = BODY(18);
  ctx.fillText(`${state.score.home}  -  ${state.score.away}`, 640, 414);
}

export function drawTitle(ctx, state, t) {
  ctx.fillStyle = 'rgba(20,12,40,0.72)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // Kicker + name.
  ctx.fillStyle = '#ffd166'; ctx.font = BODY(16);
  ctx.fillText('5-A-SIDE STREET SOCCER  ·  90-SECOND MATCHES  ·  SUNSET LEAGUE', 640, 74);
  ctx.font = FONT(84);
  ctx.lineWidth = 12; ctx.strokeStyle = '#1c1c22';
  ctx.strokeText('SUNSET STRIKERS', 640, 140);
  const grad = ctx.createLinearGradient(240, 100, 1040, 180);
  grad.addColorStop(0, '#ffd166'); grad.addColorStop(0.5, '#ff7a1a'); grad.addColorStop(1, '#ef476f');
  ctx.fillStyle = grad; ctx.fillText('SUNSET STRIKERS', 640, 140);
  ctx.fillStyle = '#fff'; ctx.font = BODY(18);
  ctx.fillText('Beat the Dockland Rovers under the lights. First to the final whistle wins the street.', 640, 196);
  // Spec lines.
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  rr(ctx, 240, 222, 800, 92, 12); ctx.fill();
  ctx.fillStyle = '#e9ecef'; ctx.font = BODY(16);
  ctx.fillText('PITCH  1280 × 720  ·  TEAMS  5 v 5  ·  ROLES  GK · DF · MF · FW · ST', 640, 244);
  ctx.fillText('CLOCK  00:00 → 90:00  ·  CROWD  ~240  ·  SOUND  SYNTHESIZED, NO FILES', 640, 270);
  ctx.fillText('SYSTEMS  PASSING · 3 SHOT TYPES · STAMINA · TACKLES · DIVING KEEPERS', 640, 296);
  // Shot-type cards.
  const cards = [
    { key: 'driven', x: 240 }, { key: 'placed', x: 490 }, { key: 'chip', x: 740 },
  ];
  for (const c of cards) {
    const def = SHOT_TYPES[c.key];
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    rr(ctx, c.x, 336, 240, 118, 12); ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
    rr(ctx, c.x, 336, 240, 118, 12); ctx.stroke();
    ctx.fillStyle = '#ffd166'; ctx.font = FONT(20);
    ctx.fillText(def.name, c.x + 120, 364);
    ctx.fillStyle = '#fff'; ctx.font = BODY(14);
    ctx.fillText(def.blurb, c.x + 120, 396, 220);
    ctx.fillStyle = '#adb5bd'; ctx.font = BODY(13);
    ctx.fillText(`Hold ${def.key}  ·  power ${def.power}`, c.x + 120, 428);
  }
  // Difficulty picker.
  ctx.fillStyle = '#fff'; ctx.font = FONT(16);
  ctx.fillText('DIFFICULTY — click or press ← →', 640, 486);
  DIFFICULTY_ORDER.forEach((d, i) => {
    const x = 440 + i * 140;
    const sel = state.difficulty === d;
    ctx.fillStyle = sel ? '#ffd166' : 'rgba(255,255,255,0.12)';
    rr(ctx, x, 506, 120, 44, 10); ctx.fill();
    ctx.fillStyle = sel ? '#1c1c22' : '#fff'; ctx.font = FONT(16);
    ctx.fillText(DIFFICULTY[d].label, x + 60, 529);
  });
  ctx.fillStyle = '#ced4da'; ctx.font = BODY(14);
  ctx.fillText(DIFFICULTY[state.difficulty].desc, 640, 572);
  // Controls footer.
  ctx.fillStyle = '#fff'; ctx.font = BODY(14);
  ctx.fillText('WASD / ARROWS move   ·   SPACE pass   ·   J driven / K placed / L chip   ·   X tackle   ·   SHIFT sprint   ·   P pause   ·   R restart   ·   M mute', 640, 612);
  // Press enter — pulsing.
  const pulse = 0.65 + Math.sin(t * 4) * 0.35;
  ctx.fillStyle = `rgba(255,209,102,${pulse})`;
  ctx.font = FONT(26);
  ctx.fillText('PRESS ENTER TO KICK OFF', 640, 664);
  state.titleButtons = DIFFICULTY_ORDER.map((d, i) => ({ name: d, x: 440 + i * 140, y: 506, w: 120, h: 44 }));
}

export function drawFullTime(ctx, state) {
  ctx.fillStyle = 'rgba(10,10,20,0.78)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166'; ctx.font = FONT(54);
  const s = state.score;
  const result = s.home > s.away ? 'SUNSET STRIKERS WIN!' : s.home < s.away ? 'DOCKLAND ROVERS WIN' : 'IT ENDS ALL SQUARE';
  ctx.fillText('FULL TIME', 640, 84);
  ctx.fillStyle = '#fff'; ctx.font = FONT(34);
  ctx.fillText(result, 640, 140);
  ctx.font = FONT(40);
  ctx.fillText(`SUN  ${s.home}  -  ${s.away}  DCK`, 640, 196);
  // Stats panel.
  const st = state.stats;
  const rows = [
    ['Shots', st.home.shots, st.away.shots],
    ['On target', st.home.onTarget, st.away.onTarget],
    ['Passes (completed)', `${st.home.passes} (${st.home.passDone})`, `${st.away.passes} (${st.away.passDone})`],
    ['Tackles won', st.home.tackles, st.away.tackles],
    ['Possession', `${Math.round((st.home.poss / Math.max(1, st.home.poss + st.away.poss)) * 100)}%`, `${Math.round((st.away.poss / Math.max(1, st.home.poss + st.away.poss)) * 100)}%`],
    ['Saves', st.home.saves, st.away.saves],
    ['Sprint distance', `${Math.round(st.home.sprint / 10)} m`, `${Math.round(st.away.sprint / 10)} m`],
    ['Best moment', st.bestMoment || '—', ''],
  ];
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  rr(ctx, 340, 232, 600, 330, 14); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
  rr(ctx, 340, 232, 600, 330, 14); ctx.stroke();
  ctx.font = BODY(16);
  rows.forEach(([label, h, a], i) => {
    const y = 258 + i * 36;
    ctx.fillStyle = '#adb5bd'; ctx.textAlign = 'left'; ctx.fillText(label, 364, y);
    ctx.fillStyle = '#ff7a1a'; ctx.textAlign = 'center'; ctx.fillText(String(h), 640, y);
    ctx.fillStyle = '#2f7fe0'; ctx.textAlign = 'right'; ctx.fillText(String(a), 916, y);
  });
  const pulse = 0.65 + Math.sin(state.t * 4) * 0.35;
  ctx.fillStyle = `rgba(255,209,102,${pulse})`; ctx.font = FONT(22); ctx.textAlign = 'center';
  ctx.fillText('PRESS R TO PLAY AGAIN', 640, 606);
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff'; ctx.font = FONT(48);
  ctx.fillText('PAUSED', 640, 330);
  ctx.font = BODY(18);
  ctx.fillText('Press P to resume · R to restart', 640, 386);
}

export function drawScene(ctx, state, t) {
  drawPitch(ctx, state, t);
  for (const p of state.players) drawPlayer(ctx, p, state, t);
  drawBall(ctx, state.ball);
  drawConfetti(ctx, state);
  if (state.phase === 'play' || state.phase === 'goal' || state.phase === 'paused') drawHUD(ctx, state);
  if (state.phase === 'goal') drawGoalBanner(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state, t);
  if (state.phase === 'fulltime') drawFullTime(ctx, state);
  if (state.phase === 'paused') drawPaused(ctx);
}
