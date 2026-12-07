// Sunset Strikers — synthesized WebAudio sounds.
// One job: every sound is built from oscillators and noise, no audio files.

let audioCtx = null;
let muted = false;
let crowdGain = null;
let crowdLevel = 0; // 0 quiet .. 1 roaring

export function ensureAudio() {
  if (audioCtx) {
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
    // A looping crowd bed: filtered noise, quiet until a goal lifts it.
    const buffer = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 480;
    filter.Q.value = 0.6;
    crowdGain = audioCtx.createGain();
    crowdGain.gain.value = 0.0;
    noise.connect(filter).connect(crowdGain).connect(audioCtx.destination);
    noise.start();
  } catch {
    audioCtx = null;
  }
  return audioCtx;
}

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  if (crowdGain) crowdGain.gain.value = muted ? 0 : crowdLevel * 0.16;
  return muted;
}

function setCrowd(level, rampSeconds = 0.4) {
  crowdLevel = level;
  if (!audioCtx || !crowdGain) return;
  const target = muted ? 0 : level * 0.16;
  crowdGain.gain.linearRampToValueAtTime(target, audioCtx.currentTime + rampSeconds);
}

function tone({ freq, freqEnd, type = 'sine', dur = 0.15, vol = 0.2, when = 0 }) {
  const ctx = ensureAudio();
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst({ dur = 0.1, vol = 0.25, freq = 1200, when = 0 }) {
  const ctx = ensureAudio();
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + when;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(t0);
}

// --- The game's sound vocabulary ---

export const sfx = {
  // Boot on leather: low thump + a touch of noise.
  kick(power = 0.5) {
    tone({ freq: 150, freqEnd: 55, type: 'sine', dur: 0.12, vol: 0.25 + power * 0.35 });
    noiseBurst({ dur: 0.06, vol: 0.12 + power * 0.15, freq: 900 });
  },
  // A short pass: softer, higher.
  pass() {
    tone({ freq: 220, freqEnd: 120, type: 'triangle', dur: 0.08, vol: 0.16 });
  },
  // Ball bouncing off a post: metallic ping.
  post() {
    tone({ freq: 1180, freqEnd: 900, type: 'square', dur: 0.18, vol: 0.12 });
    tone({ freq: 1760, freqEnd: 1500, type: 'sine', dur: 0.22, vol: 0.08 });
  },
  // Referee whistle: two-tone pea whistle, three blasts for full time.
  whistle(blasts = 1) {
    for (let i = 0; i < blasts; i += 1) {
      const when = i * 0.32;
      tone({ freq: 2350, freqEnd: 2150, type: 'square', dur: 0.24, vol: 0.07, when });
      tone({ freq: 2480, freqEnd: 2300, type: 'sine', dur: 0.24, vol: 0.1, when });
    }
  },
  // Crowd roar on a goal: bed swells, then a wave of noise + cheers.
  cheer() {
    setCrowd(1, 0.15);
    noiseBurst({ dur: 1.4, vol: 0.4, freq: 900 });
    noiseBurst({ dur: 1.0, vol: 0.25, freq: 1600, when: 0.15 });
    tone({ freq: 520, freqEnd: 780, type: 'sine', dur: 0.5, vol: 0.05, when: 0.1 });
    tone({ freq: 660, freqEnd: 990, type: 'sine', dur: 0.5, vol: 0.05, when: 0.25 });
    setTimeout(() => setCrowd(0.25, 1.6), 1600);
  },
  // A groan when the away side scores: bed dips, low murmur.
  groan() {
    setCrowd(0.12, 0.3);
    tone({ freq: 180, freqEnd: 120, type: 'sawtooth', dur: 0.7, vol: 0.05 });
    setTimeout(() => setCrowd(0.25, 1.2), 900);
  },
  // UI click on the title screen.
  click() {
    tone({ freq: 660, freqEnd: 880, type: 'sine', dur: 0.07, vol: 0.12 });
  },
  // Tackle thud.
  tackle() {
    noiseBurst({ dur: 0.09, vol: 0.2, freq: 500 });
    tone({ freq: 110, freqEnd: 60, type: 'sine', dur: 0.1, vol: 0.2 });
  },
  // Full-time: whistle x3, then the crowd settles.
  fullTime() {
    this.whistle(3);
    setTimeout(() => setCrowd(0.35, 1.0), 1100);
  },
};

// Idle crowd murmur while a match runs.
export function crowdAmbient(on) {
  setCrowd(on ? 0.25 : 0, 0.8);
}
