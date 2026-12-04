// Background music, synthesized with Web Audio like the sound effects (no files, works offline,
// nothing to license). Two songs: the shop radio's cozy swung jazz, and a bossa nova "on vinyl"
// once the record player is bought. Music plays through the sound-effects master, so the 🔊
// button silences it too; the 🎵 button turns only the music off.

import { audioOut } from './sound';

const MUSIC_KEY = 'eyeball-chef:music';
const VOLUME = 0.55;
const STEPS_PER_BAR = 8; // eighth notes
const BARS = 8;
const PASSES = 4; // melody, melody, backing only, backing only

export type TrackId = 'radio' | 'records';

const midi = (n: number): number => 440 * 2 ** ((n - 69) / 12);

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

function voice(ac: BaseAudioContext, out: AudioNode, type: OscillatorType, freq: number, t: number, peak: number, attack: number, decay: number): OscillatorNode {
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
  return osc;
}

/** A soft electric piano: a sine plus a quicker octave shimmer. */
function epiano(ac: BaseAudioContext, out: AudioNode, note: number, t: number, dur: number, gain: number): void {
  voice(ac, out, 'sine', midi(note), t, gain, 0.01, dur + 0.35);
  voice(ac, out, 'sine', midi(note) * 2, t, gain * 0.22, 0.005, dur * 0.5 + 0.1);
}

/** A mellow vibraphone. */
function vibes(ac: BaseAudioContext, out: AudioNode, note: number, t: number, dur: number, gain: number): void {
  voice(ac, out, 'sine', midi(note), t, gain, 0.006, dur + 0.6);
  voice(ac, out, 'sine', midi(note) * 4, t, gain * 0.12, 0.003, 0.25);
}

/** A breathy flute: slow attack and a gentle vibrato. */
function flute(ac: BaseAudioContext, out: AudioNode, note: number, t: number, dur: number, gain: number): void {
  const osc = voice(ac, out, 'sine', midi(note), t, gain, 0.06, dur + 0.15);
  const lfo = ac.createOscillator();
  const depth = ac.createGain();
  lfo.frequency.value = 5.2;
  depth.gain.setValueAtTime(0, t);
  depth.gain.linearRampToValueAtTime(midi(note) * 0.006, t + 0.25);
  lfo.connect(depth).connect(osc.frequency);
  lfo.start(t);
  lfo.stop(t + dur + 0.3);
  voice(ac, out, 'triangle', midi(note) * 2, t, gain * 0.08, 0.08, dur);
}

/** A nylon-string guitar pluck. */
function pluck(ac: BaseAudioContext, out: AudioNode, note: number, t: number, dur: number, gain: number): void {
  voice(ac, out, 'triangle', midi(note), t, gain, 0.004, dur * 0.8 + 0.15);
  voice(ac, out, 'sine', midi(note) * 2, t, gain * 0.3, 0.002, 0.12);
}

/** A round upright-ish bass; the octave partial keeps it audible on phone speakers. */
function bass(ac: BaseAudioContext, out: AudioNode, note: number, t: number, dur: number, gain: number): void {
  voice(ac, out, 'triangle', midi(note), t, gain, 0.012, dur + 0.15);
  voice(ac, out, 'sine', midi(note) * 2, t, gain * 0.35, 0.01, dur * 0.6);
}

function hiss(ac: BaseAudioContext, out: AudioNode, t: number, len: number, freq: number, gain: number, q = 0.8): void {
  const src = ac.createBufferSource();
  src.buffer = noiseBuf(ac);
  const f = ac.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.01, len / 3));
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

/** A woodblock-ish rim click. */
function rim(ac: BaseAudioContext, out: AudioNode, t: number, gain: number): void {
  voice(ac, out, 'square', 1700, t, gain * 0.4, 0.001, 0.03);
  hiss(ac, out, t, 0.03, 3500, gain, 3);
}

/** Dust on the record: a few random pops and ticks. */
function crackle(ac: BaseAudioContext, out: AudioNode, t: number, span: number): void {
  const pops = Math.floor(Math.random() * 3);
  for (let i = 0; i < pops; i++) hiss(ac, out, t + Math.random() * span, 0.004 + Math.random() * 0.006, 2500 + Math.random() * 5000, 0.02 + Math.random() * 0.05, 1.5);
}

// ---------- songs ----------

interface Bar {
  bass: number[]; // root per half bar
  chord: number[][]; // voicing per half bar
}

interface Track {
  bpm: number;
  swing: number; // share of each beat taken by the on-beat eighth (0.5 = straight)
  step: (ac: BaseAudioContext, out: AudioNode, step: number, t: number, eighth: number) => void;
}

const bar = (bassA: number, chordA: number[], bassB = bassA, chordB = chordA): Bar => ({ bass: [bassA, bassB], chord: [chordA, chordB] });

/** Where the song is: [step in bar, bar index in the song, pass through the song]. */
const position = (step: number): [number, number, number] => {
  const barIndex = Math.floor(step / STEPS_PER_BAR);
  return [step % STEPS_PER_BAR, barIndex % BARS, Math.floor(barIndex / BARS) % PASSES];
};

// --- the shop radio: Cmaj9 | Am7 | Dm9 | G13 | Em7 | A7 | Dm9 G13 | C6, lightly swung ---

const RADIO_BARS: Bar[] = [
  bar(48, [52, 55, 59, 62]),
  bar(45, [55, 57, 60, 64]),
  bar(50, [53, 57, 60, 64]),
  bar(43, [53, 57, 59, 64]),
  bar(52, [52, 55, 59, 62]),
  bar(45, [55, 61, 64, 66]),
  bar(50, [53, 57, 60, 64], 43, [53, 57, 59, 64]),
  bar(48, [55, 57, 60, 64]),
];

// [step in bar, midi note, length in eighths]
const RADIO_TUNE: [number, number, number][][] = [
  [[0, 76, 2], [2, 79, 1], [3, 81, 3], [6, 79, 2]],
  [[0, 76, 3], [4, 72, 2], [6, 74, 2]],
  [[0, 77, 2], [2, 76, 1], [3, 74, 3], [6, 72, 2]],
  [[0, 71, 4], [4, 74, 2], [6, 77, 2]],
  [[0, 79, 3], [3, 76, 1], [4, 74, 2], [6, 71, 2]],
  [[0, 73, 3], [3, 76, 1], [4, 79, 2], [6, 81, 2]],
  [[0, 77, 2], [2, 76, 2], [4, 74, 2], [6, 71, 2]],
  [[0, 72, 6]],
];

const RADIO: Track = {
  bpm: 92,
  swing: 0.6,
  step(ac, out, step, t, eighth) {
    const [s, b, pass] = position(step);
    const cur = RADIO_BARS[b];
    const half = s < 4 ? 0 : 1;
    // bass: root on 1, fifth (or the new root) on 3, a pickup into the next bar
    if (s === 0 || s === 4) {
      const root = cur.bass[half];
      const fifth = root + 7 > 52 ? root - 5 : root + 7;
      bass(ac, out, s === 4 && cur.bass[0] === cur.bass[1] ? fifth : root, t, eighth * 3, 0.16);
    }
    if (s === 7) bass(ac, out, RADIO_BARS[(b + 1) % BARS].bass[0] - 1, t, eighth * 0.8, 0.1);
    // electric piano comping
    for (const [at, len] of [[0, 2], [3, 1], [5, 2]]) {
      if (at !== s) continue;
      const accent = at === 0 ? 1 : 0.75;
      cur.chord[half].forEach((n, i) => epiano(ac, out, n, t + i * 0.012, eighth * len, 0.045 * accent));
    }
    // soft kick on 1 and 3, brush on 2 and 4, light ride on every eighth
    if (s === 0 || s === 4) kick(ac, out, t, 0.12);
    if (s === 2 || s === 6) hiss(ac, out, t, 0.16, 2600, 0.05);
    hiss(ac, out, t, s % 2 ? 0.05 : 0.04, s % 2 ? 7000 : 8000, s % 2 ? 0.025 : 0.015);
    if (pass < 2) for (const [at, note, len] of RADIO_TUNE[b]) if (at === s) vibes(ac, out, note, t, eighth * len, 0.075);
  },
};

// --- the record player: a bossa nova in F with vinyl crackle ---
// Fmaj9 | Fmaj9 | Gm9 | C13 | Am7 | D9 | Gm9 C13 | F6/9

const RECORD_BARS: Bar[] = [
  bar(41, [57, 60, 64, 67]),
  bar(41, [57, 60, 64, 67]),
  bar(43, [58, 62, 65, 69]),
  bar(48, [58, 62, 64, 69]),
  bar(45, [55, 60, 64, 67]),
  bar(50, [60, 64, 66, 69]),
  bar(43, [58, 62, 65, 69], 48, [58, 62, 64, 69]),
  bar(41, [57, 62, 64, 67]),
];

const RECORD_TUNE: [number, number, number][][] = [
  [[0, 72, 3], [3, 69, 1], [4, 76, 4]],
  [[0, 74, 2], [2, 72, 2], [4, 69, 4]],
  [[0, 70, 3], [3, 74, 1], [4, 77, 3], [7, 76, 1]],
  [[0, 74, 2], [2, 72, 2], [4, 70, 4]],
  [[0, 76, 3], [3, 72, 1], [4, 79, 4]],
  [[0, 78, 2], [2, 76, 2], [4, 74, 2], [6, 72, 2]],
  [[0, 70, 2], [2, 74, 2], [4, 76, 2], [6, 79, 2]],
  [[0, 77, 6]],
];

// the bossa guitar figure over two bars (16 eighths), and the rim-click clave
const BOSSA_STRUM = [0, 3, 6, 10, 13];
const BOSSA_CLAVE = [0, 3, 6, 10, 12];

const RECORDS: Track = {
  bpm: 124,
  swing: 0.5,
  step(ac, out, step, t, eighth) {
    const [s, b, pass] = position(step);
    const cur = RECORD_BARS[b];
    const half = s < 4 ? 0 : 1;
    const s16 = step % 16;
    // bass: root on 1, fifth on the "and" of 2 and on 3, root again on the "and" of 4
    if (s === 0 || s === 3 || s === 4 || s === 7) {
      const root = cur.bass[half];
      const fifth = root + 7 > 50 ? root - 5 : root + 7;
      const note = s === 0 || (s === 4 && cur.bass[0] !== cur.bass[1]) ? root : s === 7 ? root : fifth;
      bass(ac, out, note, t, eighth * (s === 0 || s === 4 ? 2.6 : 0.9), s === 0 ? 0.17 : 0.12);
    }
    // nylon guitar strums
    if (BOSSA_STRUM.includes(s16)) {
      cur.chord[half].forEach((n, i) => pluck(ac, out, n, t + i * 0.016, eighth * 1.4, 0.05));
    }
    // brushes: soft kick, clave rim clicks, a shaker on every eighth
    if (s === 0 || s === 4) kick(ac, out, t, 0.1);
    if (s === 3 || s === 7) kick(ac, out, t, 0.05);
    if (BOSSA_CLAVE.includes(s16)) rim(ac, out, t, 0.05);
    hiss(ac, out, t, 0.06, 6500, s % 2 ? 0.03 : 0.018);
    crackle(ac, out, t, eighth);
    if (pass < 2) for (const [at, note, len] of RECORD_TUNE[b]) if (at === s) flute(ac, out, note, t, eighth * len, 0.07);
  },
};

const TRACKS: Record<TrackId, Track> = { radio: RADIO, records: RECORDS };

export const TOTAL_STEPS = STEPS_PER_BAR * BARS * PASSES;

/** Seconds from this eighth to the next one (swung when the song swings). */
export function stepLength(track: TrackId, step: number): number {
  const { bpm, swing } = TRACKS[track];
  return (60 / bpm) * (step % 2 === 0 ? swing : 1 - swing);
}

/** Schedule everything that starts on one eighth-note step of a song. */
export function playStep(track: TrackId, ac: BaseAudioContext, out: AudioNode, step: number, t: number): void {
  const tr = TRACKS[track];
  tr.step(ac, out, step, t, 30 / tr.bpm);
}

// ---------- player ----------

let enabled = readEnabled();
let wanted = false; // the game wants music right now (not on the protest ending)
let track: TrackId = 'radio';
let playing: TrackId = 'radio';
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

/** Pick the song; a change takes over at the start of the next bar, from the top. */
export function setMusicTrack(id: TrackId): void {
  track = id;
  if (!busCtx) playing = id; // nothing heard yet: just start with it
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
    if (playing !== track) [playing, step] = [track, 0];
    return;
  }
  if (nextTime < ac.currentTime + 0.02) nextTime = ac.currentTime + 0.08;
  while (nextTime < ac.currentTime + 0.4) {
    if (playing !== track && step % STEPS_PER_BAR === 0) [playing, step] = [track, 0];
    playStep(playing, ac, bus, step, nextTime);
    nextTime += stepLength(playing, step);
    step = (step + 1) % TOTAL_STEPS;
  }
}
