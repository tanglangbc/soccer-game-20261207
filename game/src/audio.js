// Sunset Strikers — synthesized WebAudio sounds. No audio files, no network.

let ctx = null;
let muted = false;

export function ensureAudio() {
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch { /* audio is optional */ }
  return ctx;
}

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function tone(freq, dur, type, gain, slideTo) {
  if (muted) return;
  const ac = ensureAudio(); if (!ac) return;
  const t = ac.currentTime;
  const o = ac.createOscillator(); const g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur, gain, filterFreq, type = 'bandpass') {
  if (muted) return;
  const ac = ensureAudio(); if (!ac) return;
  const t = ac.currentTime;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource(); src.buffer = buf;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = filterFreq;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(ac.destination);
  src.start(t); src.stop(t + dur);
}

export const sfx = {
  kick(power = 0.5) { tone(150 + power * 60, 0.09, 'sine', 0.5, 60); noise(0.06, 0.25, 900, 'lowpass'); },
  pass() { tone(220, 0.07, 'triangle', 0.25, 140); },
  whistle(times = 1) {
    for (let i = 0; i < times; i++) {
      setTimeout(() => tone(2350, 0.28, 'square', 0.12), i * 340);
    }
  },
  cheer() { noise(1.6, 0.5, 1100); tone(660, 0.5, 'sine', 0.08, 880); },
  post() { tone(620, 0.5, 'sine', 0.35, 590); tone(930, 0.3, 'sine', 0.15, 910); },
  tackle() { noise(0.12, 0.4, 300, 'lowpass'); tone(90, 0.12, 'sine', 0.4, 45); },
  save() { noise(0.25, 0.35, 700); tone(180, 0.15, 'sine', 0.3, 90); },
  click() { tone(880, 0.05, 'square', 0.08); },
};
