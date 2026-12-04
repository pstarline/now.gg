// Sound effects, synthesized with the Web Audio API: no audio files, works offline,
// nothing to license. Audio can only start after the player touches the screen.

export type Sfx =
  | 'click'
  | 'doorbell'
  | 'pick'
  | 'slice'
  | 'miss'
  | 'land'
  | 'beep'
  | 'coin'
  | 'perfect'
  | 'great'
  | 'ok'
  | 'bad'
  | 'buy'
  | 'closing'
  | 'hurry'
  | 'walkout'
  | 'combo'
  | 'fanfare'
  | 'protest';

const MUTE_KEY = 'eyeball-chef:muted';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let muted = readMuted();

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export const isMuted = (): boolean => muted;

export function setMuted(value: boolean): void {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    /* ignore */
  }
  if (master) master.gain.value = value ? 0 : 0.7;
}

function audio(): AudioContext | null {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
    const created = ctx;
    created.onstatechange = () => {
      if (created.state !== 'running') unlocked = false;
    };
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.7;
    // a gentle limiter keeps stacked sounds from clipping
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.ratio.value = 6;
    master.connect(comp).connect(ctx.destination);
  }
  // 'suspended' everywhere, 'interrupted' on iPhone (rotation, calls, other apps)
  if (ctx.state !== 'running') void ctx.resume().catch(() => {});
  return ctx;
}

/** Drop the audio context so the next gesture builds a fresh one (iOS can leave a resumed context silent). */
function resetAudio(): void {
  if (ctx) void ctx.close().catch(() => {});
  ctx = null;
  master = null;
  noiseBuf = null;
  unlocked = false;
}

/** The running audio context and its master bus, for the music player; null until a tap unlocks audio. */
export function audioOut(): { ac: AudioContext; master: GainNode } | null {
  return ctx && master && ctx.state === 'running' ? { ac: ctx, master } : null;
}

let stale = false;

/** Call when the page was hidden, rotated or interrupted: the next tap will rebuild audio. */
export function markAudioStale(): void {
  stale = true;
  unlocked = false;
}

let unlocked = false;

/**
 * Call from user gestures so sounds can play. Phones only allow audio to start inside a
 * tap's *end* (touchend / pointerup / click), not on pointerdown, so listen to those.
 */
export function unlockAudio(): void {
  // iPhone: play through the ringer/silent switch like a game, not like a ringtone
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  if (nav.audioSession) {
    try {
      nav.audioSession.type = 'playback';
    } catch {
      /* not supported */
    }
  }
  if (stale) {
    stale = false;
    resetAudio();
  }
  const ac = audio();
  if (!ac) return;
  if (unlocked && ac.state === 'running') return;
  // iOS Safari unlocks the context once something actually plays inside the gesture
  const buf = ac.createBuffer(1, 1, 22050);
  const src = ac.createBufferSource();
  src.buffer = buf;
  src.connect(ac.destination);
  src.start(0);
  if (ac.state === 'running') unlocked = true;
  else
    void ac
      .resume()
      .then(() => (unlocked = ac.state === 'running'))
      .catch(() => {});
}

interface ToneOpts {
  type?: OscillatorType;
  gain?: number;
  attack?: number;
  glideTo?: number;
  delay?: number;
}

function tone(freq: number, dur: number, o: ToneOpts = {}): void {
  const ac = audio();
  if (!ac || !master || muted) return;
  const t0 = ac.currentTime + (o.delay ?? 0);
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (o.glideTo) osc.frequency.exponentialRampToValueAtTime(o.glideTo, t0 + dur);
  const peak = o.gain ?? 0.25;
  const attack = o.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

/** A bell-like tone: a sine with a quieter inharmonic partial. */
function bell(freq: number, dur: number, gain: number, delay = 0): void {
  tone(freq, dur, { gain, delay, attack: 0.003 });
  tone(freq * 2.76, dur * 0.5, { gain: gain * 0.25, delay, attack: 0.003 });
  tone(freq * 5.4, dur * 0.25, { gain: gain * 0.1, delay, attack: 0.002 });
}

interface NoiseOpts {
  filter?: BiquadFilterType;
  freq?: number;
  sweepTo?: number;
  q?: number;
  gain?: number;
  delay?: number;
}

function noise(dur: number, o: NoiseOpts = {}): void {
  const ac = audio();
  if (!ac || !master || muted) return;
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t0 = ac.currentTime + (o.delay ?? 0);
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  const filter = ac.createBiquadFilter();
  filter.type = o.filter ?? 'bandpass';
  filter.frequency.setValueAtTime(o.freq ?? 3000, t0);
  if (o.sweepTo) filter.frequency.exponentialRampToValueAtTime(o.sweepTo, t0 + dur);
  filter.Q.value = o.q ?? 1;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(o.gain ?? 0.3, t0 + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t0, Math.random() * 0.5);
  src.stop(t0 + dur + 0.02);
}

const NOTE = { C5: 523.25, E5: 659.25, G5: 783.99, C6: 1046.5, E6: 1318.5, G6: 1568, B6: 1975.5, C7: 2093 };

export function play(name: Sfx): void {
  if (muted) return;
  switch (name) {
    case 'click':
      tone(880, 0.04, { gain: 0.08, type: 'triangle' });
      break;
    case 'doorbell': // shop door chime as a customer walks in
      bell(NOTE.E6, 0.7, 0.18);
      bell(NOTE.C6, 0.9, 0.18, 0.2);
      break;
    case 'pick': // ingredient plops onto the board
      tone(300, 0.12, { gain: 0.3, glideTo: 520 });
      noise(0.05, { filter: 'lowpass', freq: 900, gain: 0.12 });
      break;
    case 'slice': // knife swish + tap on the board
      noise(0.14, { filter: 'bandpass', freq: 2200, sweepTo: 7000, q: 1.4, gain: 0.35 });
      tone(160, 0.1, { gain: 0.35, glideTo: 70, delay: 0.08 });
      noise(0.04, { filter: 'lowpass', freq: 600, gain: 0.2, delay: 0.08 });
      break;
    case 'miss':
      tone(220, 0.16, { gain: 0.18, type: 'triangle', glideTo: 140 });
      break;
    case 'land': // piece drops on the scale plate
      tone(200, 0.14, { gain: 0.32, glideTo: 80 });
      noise(0.06, { filter: 'lowpass', freq: 500, gain: 0.18 });
      break;
    case 'beep': // digital scale has settled
      tone(1760, 0.08, { gain: 0.1, type: 'square' });
      tone(1760, 0.08, { gain: 0.1, type: 'square', delay: 0.12 });
      break;
    case 'coin': // register drawer + coins
      noise(0.05, { filter: 'highpass', freq: 5000, gain: 0.12 });
      bell(NOTE.E6, 0.35, 0.16, 0.03);
      bell(NOTE.B6, 0.5, 0.14, 0.11);
      break;
    case 'perfect':
      [NOTE.C6, NOTE.E6, NOTE.G6, NOTE.C7].forEach((f, i) => tone(f, 0.22, { gain: 0.14, type: 'triangle', delay: i * 0.07 }));
      break;
    case 'great':
      [NOTE.C6, NOTE.E6, NOTE.G6].forEach((f, i) => tone(f, 0.2, { gain: 0.12, type: 'triangle', delay: i * 0.08 }));
      break;
    case 'ok':
      tone(NOTE.G5, 0.18, { gain: 0.12, type: 'triangle' });
      tone(NOTE.E5, 0.24, { gain: 0.12, type: 'triangle', delay: 0.12 });
      break;
    case 'bad': // sad trombone, short
      tone(311, 0.22, { gain: 0.14, type: 'triangle', glideTo: 294 });
      tone(277, 0.4, { gain: 0.14, type: 'triangle', glideTo: 233, delay: 0.22 });
      break;
    case 'buy':
      play('coin');
      [NOTE.G6, NOTE.C7].forEach((f, i) => tone(f, 0.18, { gain: 0.08, type: 'sine', delay: 0.25 + i * 0.07 }));
      break;
    case 'hurry': // clock ticks: the customer is running out of patience
      tone(1400, 0.05, { gain: 0.12, type: 'square' });
      tone(1000, 0.05, { gain: 0.12, type: 'square', delay: 0.25 });
      tone(1400, 0.05, { gain: 0.12, type: 'square', delay: 0.5 });
      break;
    case 'walkout': // door slam and a grumble
      noise(0.12, { filter: 'lowpass', freq: 700, gain: 0.4 });
      tone(120, 0.18, { gain: 0.35, glideTo: 60 });
      tone(196, 0.35, { gain: 0.12, type: 'sawtooth', glideTo: 147, delay: 0.2 });
      break;
    case 'combo':
      [NOTE.E6, NOTE.G6, NOTE.B6].forEach((f, i) => tone(f, 0.12, { gain: 0.1, type: 'square', delay: i * 0.05 }));
      break;
    case 'fanfare': // the week passed
      [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6, NOTE.G5, NOTE.C6, NOTE.E6].forEach((f, i) =>
        tone(f, i === 6 ? 0.7 : 0.18, { gain: 0.13, type: 'triangle', delay: i * 0.12 }),
      );
      break;
    case 'protest': // a crowd booing
      for (let i = 0; i < 5; i++) {
        tone(150 + i * 23, 0.9, { gain: 0.07, type: 'sawtooth', glideTo: 110 + i * 15, delay: i * 0.06 });
      }
      noise(1.0, { filter: 'bandpass', freq: 500, q: 0.7, gain: 0.12 });
      break;
    case 'closing':
      [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6].forEach((f, i) => tone(f, 0.3, { gain: 0.12, type: 'triangle', delay: i * 0.13 }));
      tone(NOTE.G5, 0.5, { gain: 0.08, type: 'triangle', delay: 0.52 });
      break;
  }
}
