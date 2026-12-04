// Background music: a cozy, lightly swung jazz loop for the deli, synthesized with Web Audio
// like the sound effects (no files, works offline, nothing to license). It plays through the
// sound-effects master, so the 🔊 button silences it too; the 🎵 button turns only the music off.

import { audioOut } from './sound';

const MUSIC_KEY = 'eyeball-chef:music';
const BPM = 92;
const SWING = 0.6; // share of each beat taken by the on-beat eighth
const STEPS_PER_BAR = 8; // eighth notes
const BARS = 8;
const PASSES = 4; // melody, melody, backing only, backing only
const VOLUME = 0.55;

const midi = (n: number): number => 440 * 2 ** ((n - 69) / 12);

interface Bar {
  bass: number[]; // root per half bar
  chord: number[][]; // voicing per half bar
}

// Cmaj9 | Am7 | Dm9 | G13 | Em7 | A7 | Dm9 G13 | C6
const SONG: Bar[] = [
  { bass: [48, 48], chord: [[52, 55, 59, 62], [52, 55, 59, 62]] },
  { bass: [45, 45], chord: [[55, 57, 60, 64], [55, 57, 60, 64]] },
  { bass: [50, 50], chord: [[53, 57, 60, 64], [53, 57, 60, 64]] },
  { bass: [43, 43], chord: [[53, 57, 59, 64], [53, 57, 59, 64]] },
  { bass: [52, 52], chord: [[52, 55, 59, 62], [52, 55, 59, 62]] },
  { bass: [45, 45], chord: [[55, 61, 64, 66], [55, 61, 64, 66]] },
  { bass: [50, 43], chord: [[53, 57, 60, 64], [53, 57, 59, 64]] },
  { bass: [48, 48], chord: [[55, 57, 60, 64], [55, 57, 60, 64]] },
];

// [step in bar, midi note, length in eighths]
const MELODY: [number, number, number][][] = [
  [[0, 76, 2], [2, 79, 1], [3, 81, 3], [6, 79, 2]],
  [[0, 76, 3], [4, 72, 2], [6, 74, 2]],
  [[0, 77, 2], [2, 76, 1], [3, 74, 3], [6, 72, 2]],
  [[0, 71, 4], [4, 74, 2], [6, 77, 2]],
  [[0, 79, 3], [3, 76, 1], [4, 74, 2], [6, 71, 2]],
  [[0, 73, 3], [3, 76, 1], [4, 79, 2], [6, 81, 2]],
  [[0, 77, 2], [2, 76, 2], [4, 74, 2], [6, 71, 2]],
  [[0, 72, 6]],
];

// electric-piano comping: [step, length in eighths]
const COMP: [number, number][] = [[0, 2], [3, 1], [5, 2]];

const BEAT = 60 / BPM;
export const TOTAL_STEPS = STEPS_PER_BAR * BARS * PASSES;

/** Seconds from this eighth to the next one (swung). */
export const stepLength = (step: number): number => BEAT * (step % 2 === 0 ? SWING : 1 - SWING);

// ---------- instruments ----------

const noiseBufs = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseBuf(ac: BaseAudioContext): AudioBuffer {
  let buf = noiseBufs.get(ac);
  if (!buf) {
    buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseBufs.set(ac, buf);
  }
  return buf;
}

function voice(ac: BaseAudioContext, out: AudioNode, type: OscillatorType, freq: number, t: number, peak: number, attack: number, decay: number): void {
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + attack + decay + 0.05);
}

/** A soft electric piano: a sine plus a quicker octave shimmer. */
function epiano(ac: BaseAudioContext, out: AudioNode, note: number, t: number, dur: number, gain: number): void {
  voice(ac, out, 'sine', midi(note), t, gain, 0.01, dur + 0.35);
  voice(ac, out, 'sine', midi(note) * 2, t, gain * 0.22, 0.005, dur * 0.5 + 0.1);
}

/** A mellow vibraphone for the tune. */
function vibes(ac: BaseAudioContext, out: AudioNode, note: number, t: number, dur: number, gain: number): void {
  voice(ac, out, 'sine', midi(note), t, gain, 0.006, dur + 0.6);
  voice(ac, out, 'sine', midi(note) * 4, t, gain * 0.12, 0.003, 0.25);
}

/** A round upright-ish bass; the octave partial keeps it audible on phone speakers. */
function bass(ac: BaseAudioContext, out: AudioNode, note: number, t: number, dur: number, gain: number): void {
  voice(ac, out, 'triangle', midi(note), t, gain, 0.012, dur + 0.15);
  voice(ac, out, 'sine', midi(note) * 2, t, gain * 0.35, 0.01, dur * 0.6);
}

function brush(ac: BaseAudioContext, out: AudioNode, t: number, len: number, freq: number, gain: number): void {
  const src = ac.createBufferSource();
  src.buffer = noiseBuf(ac);
  const f = ac.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 0.8;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 0.5);
  src.stop(t + len + 0.05);
}

function kick(ac: BaseAudioContext, out: AudioNode, t: number, gain: number): void {
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.frequency.setValueAtTime(120, t);
  osc.frequency.exponentialRampToValueAtTime(55, t + 0.14);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + 0.25);
}

/** Schedule everything that starts on one eighth-note step of the loop. */
export function playStep(ac: BaseAudioContext, out: AudioNode, step: number, t: number): void {
  const s = step % STEPS_PER_BAR;
  const barIndex = Math.floor(step / STEPS_PER_BAR);
  const bar = SONG[barIndex % BARS];
  const pass = Math.floor(barIndex / BARS) % PASSES;
  const half = s < 4 ? 0 : 1;
  const eighth = (n: number): number => n * BEAT * 0.5;

  // bass: root on 1, fifth (or the new root) on 3, a little pickup into the next bar
  if (s === 0 || s === 4) {
    const root = bar.bass[half];
    const fifth = root + 7 > 52 ? root - 5 : root + 7;
    const note = s === 4 && bar.bass[0] === bar.bass[1] ? fifth : root;
    bass(ac, out, note, t, eighth(3), 0.16);
  }
  if (s === 7) {
    const next = SONG[(barIndex + 1) % BARS].bass[0];
    bass(ac, out, next - 1, t, eighth(0.8), 0.1);
  }

  // comping
  for (const [at, len] of COMP) {
    if (at !== s) continue;
    const accent = at === 0 ? 1 : 0.75;
    bar.chord[half].forEach((n, i) => epiano(ac, out, n, t + i * 0.012, eighth(len), 0.045 * accent));
  }

  // drums: soft kick on 1 and 3, brush on 2 and 4, light ride on the swung offbeats
  if (s === 0 || s === 4) kick(ac, out, t, 0.12);
  if (s === 2 || s === 6) brush(ac, out, t, 0.16, 2600, 0.05);
  if (s % 2 === 1) brush(ac, out, t, 0.05, 7000, 0.025);
  else brush(ac, out, t, 0.04, 8000, 0.015);

  // the tune on the first two passes, then the band vamps on its own
  if (pass < 2) {
    for (const [at, note, len] of MELODY[barIndex % BARS]) {
      if (at === s) vibes(ac, out, note, t, eighth(len), 0.075);
    }
  }
}

// ---------- player ----------

let enabled = readEnabled();
let wanted = false; // the game wants music right now (not on the protest ending)
let bus: GainNode | null = null;
let busCtx: AudioContext | null = null;
let step = 0;
let nextTime = 0;
let timer: ReturnType<typeof setInterval> | undefined;

function readEnabled(): boolean {
  try {
    return localStorage.getItem(MUSIC_KEY) !== '0';
  } catch {
    return true;
  }
}

export const isMusicOn = (): boolean => enabled;

export function setMusicOn(value: boolean): void {
  enabled = value;
  try {
    localStorage.setItem(MUSIC_KEY, value ? '1' : '0');
  } catch {
    /* ignore */
  }
  tick();
}

/** The game says whether this screen should have music (the protest ending has none). */
export function setMusicWanted(value: boolean): void {
  wanted = value;
  if (!timer) timer = setInterval(tick, 100);
  tick();
}

function tick(): void {
  const out = audioOut(); // only once a tap has unlocked audio
  if (!out) return;
  const { ac, master } = out;
  if (busCtx !== ac || !bus) {
    // first start, or the audio was rebuilt after a rotation
    bus = ac.createGain();
    bus.gain.value = 0;
    bus.connect(master);
    busCtx = ac;
    nextTime = 0;
  }
  const on = enabled && wanted && !document.hidden;
  bus.gain.setTargetAtTime(on ? VOLUME : 0, ac.currentTime, on ? 0.6 : 0.15);
  if (!on) {
    nextTime = 0;
    return;
  }
  if (nextTime < ac.currentTime + 0.02) nextTime = ac.currentTime + 0.08;
  while (nextTime < ac.currentTime + 0.4) {
    playStep(ac, bus, step, nextTime);
    nextTime += stepLength(step);
    step = (step + 1) % TOTAL_STEPS;
  }
}
