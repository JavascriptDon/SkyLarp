/**
 * Every effect and the music are synthesised with Web Audio, so there are no sound files. A recipe lays out
 * tones and noise bursts; the engine handles loudness, repeat limits, muting and pausing.
 */
import { MODES, playStep } from './music.js';

const STORE = 'skylarp-muted';
const MAX_VOICES = 10;
const VOLUME = 1.6;
const MUSIC_VOLUME = 0.4; // sits under the effects
// Filtering throws away most of a noise burst's energy, so it is made up here.
const NOISE_LIFT = 2.2;

const notes = (tone, list, { step = 0.07, dur = 0.16, gain = 0.22, type = 'triangle', at = 0 } = {}) =>
  list.forEach((freq, i) => tone({ type, freq, at: at + i * step, dur, gain }));

/** name: [minimum seconds between repeats, recipe]. */
export const SOUNDS = {
  count: [0.3, ({ tone }) => tone({ type: 'square', freq: 440, dur: 0.14, gain: 0.14 })],
  go: [0.5, ({ tone }) => notes(tone, [880, 1318], { step: 0, dur: 0.5, gain: 0.16, type: 'square' })],
  pickup: [0.1, ({ tone }) => {
    notes(tone, [1047, 1319, 1568, 2093], { step: 0.055, dur: 0.18 });
    tone({ type: 'sine', freq: 3136, at: 0.22, dur: 0.25, gain: 0.08 });
  }],
  boost: [0.25, ({ tone, noise }) => {
    noise({ from: 400, to: 3200, dur: 0.4, gain: 0.22 });
    tone({ type: 'sawtooth', freq: 180, to: 520, dur: 0.35, gain: 0.09 });
  }],
  turbo1: [0.25, ({ tone, noise }) => {
    noise({ from: 500, to: 3800, dur: 0.45, gain: 0.26 });
    notes(tone, [523, 784], { step: 0.06 });
  }],
  turbo2: [0.25, ({ tone, noise }) => {
    noise({ from: 400, to: 6000, dur: 0.75, gain: 0.32 });
    tone({ type: 'sawtooth', freq: 140, to: 800, dur: 0.6, gain: 0.11 });
    notes(tone, [523, 784, 1047, 1568], { step: 0.06, dur: 0.22 });
  }],
  turboReady1: [0.3, ({ tone }) => notes(tone, [988, 1480], { step: 0.06, dur: 0.1, gain: 0.18 })],
  turboReady2: [0.3, ({ tone }) => notes(tone, [1175, 1760, 2349], { step: 0.055, dur: 0.12, gain: 0.18 })],
  'use-boost': [0.25, ({ tone, noise }) => {
    noise({ from: 300, to: 5000, dur: 0.65, gain: 0.3 });
    tone({ type: 'square', freq: 220, to: 1100, dur: 0.45, gain: 0.09 });
  }],
  'use-rocket': [0.25, ({ tone, noise }) => {
    noise({ from: 4000, to: 500, dur: 0.6, gain: 0.3 });
    tone({ type: 'square', freq: 700, to: 140, dur: 0.45, gain: 0.1 });
  }],
  'use-shield': [0.25, ({ tone }) => {
    tone({ type: 'sine', freq: 440, to: 880, dur: 0.6, gain: 0.18 });
    tone({ type: 'sine', freq: 554, to: 1109, dur: 0.6, gain: 0.14 });
    notes(tone, [1760, 2217, 2637], { step: 0.1, dur: 0.2, gain: 0.07, type: 'sine', at: 0.15 });
  }],
  'use-trap': [0.25, ({ tone }) => {
    tone({ type: 'sine', freq: 520, to: 120, dur: 0.18, gain: 0.28 });
    tone({ type: 'sine', freq: 300, to: 90, at: 0.14, dur: 0.22, gain: 0.24 });
  }],
  fuel: [0.8, ({ tone }) => {
    tone({ type: 'triangle', freq: 330, to: 1320, dur: 0.4, gain: 0.2 });
    notes(tone, [1319, 1760], { at: 0.36, step: 0.07, dur: 0.2 });
  }],
  smooth: [0.4, ({ tone }) => notes(tone, [659, 831, 988, 1319], { step: 0.035, dur: 0.38, gain: 0.14 })],
  land: [0.3, ({ tone }) => tone({ type: 'sine', freq: 190, to: 70, dur: 0.14, gain: 0.3 })],
  rough: [0.3, ({ tone, noise }) => {
    tone({ type: 'sine', freq: 140, to: 40, dur: 0.25, gain: 0.34 });
    noise({ from: 900, to: 150, dur: 0.22, gain: 0.22 });
  }],
  bounce: [0.25, ({ tone }) => {
    tone({ type: 'sine', freq: 180, to: 760, dur: 0.2, gain: 0.3 });
    tone({ type: 'sine', freq: 760, to: 420, at: 0.19, dur: 0.18, gain: 0.18 });
  }],
  cannon: [1, ({ tone, noise }) => {
    noise({ from: 1800, to: 90, dur: 0.55, gain: 0.42 });
    tone({ type: 'sine', freq: 130, to: 35, dur: 0.5, gain: 0.4 });
    tone({ type: 'triangle', freq: 300, to: 1500, at: 0.18, dur: 0.9, gain: 0.14 });
  }],
  lap: [1, ({ tone }) => notes(tone, [784, 988, 1175, 1568], { step: 0.09, dur: 0.22 })],
  finalLap: [1, ({ tone }) => notes(tone, [1175, 1175, 1175, 1568, 2349], { step: 0.1, dur: 0.18, type: 'square', gain: 0.11 })],
  finish: [2, ({ tone }) => {
    notes(tone, [523, 659, 784, 1047], { step: 0.13, dur: 0.22 });
    notes(tone, [1047, 1319, 1568, 2093], { at: 0.56, step: 0.015, dur: 0.9, gain: 0.15 });
  }],
  wall: [0.3, ({ tone, noise }) => {
    tone({ type: 'square', freq: 110, to: 60, dur: 0.1, gain: 0.16 });
    noise({ from: 1200, to: 300, dur: 0.12, gain: 0.2 });
  }],
  hit: [0.4, ({ tone, noise }) => {
    tone({ type: 'sawtooth', freq: 600, to: 80, dur: 0.45, gain: 0.2 });
    noise({ from: 2500, to: 200, dur: 0.3, gain: 0.26 });
  }],
  blocked: [0.3, ({ tone }) => notes(tone, [1568, 2349], { step: 0.05, dur: 0.3, gain: 0.18, type: 'sine' })],
  fall: [1, ({ tone }) => tone({ type: 'triangle', freq: 900, to: 110, dur: 0.8, gain: 0.24 })],
  reset: [0.4, ({ tone }) => notes(tone, [392, 587], { step: 0.08, dur: 0.12, gain: 0.16, type: 'sine' })],
  on: [0.2, ({ tone }) => notes(tone, [880, 1319], { step: 0.07, dur: 0.12 })],
};

export function createSfx({ AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext, storage } = {}) {
  let ctx = null;
  let master = null;
  let bus = null;
  let hiss = null;
  let paused = false;
  let muted = false;
  let voices = [];
  const last = new Map();
  let song = null;
  // Private browsing can refuse storage; the button still works for this visit.
  try { storage ??= globalThis.localStorage; muted = storage.getItem(STORE) === '1'; } catch { /* not remembered */ }

  function build() {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : VOLUME;
    // One limiter for everything, so stacked effects cannot distort.
    const limiter = ctx.createDynamicsCompressor();
    Object.assign(limiter.threshold, { value: -8 });
    limiter.knee.value = 6;
    Object.assign(limiter.ratio, { value: 12 });
    Object.assign(limiter.attack, { value: 0.003 });
    master.connect(limiter);
    // Headroom for the peaks that slip through before the limiter reacts.
    const trim = ctx.createGain();
    trim.gain.value = 0.82;
    limiter.connect(trim);
    trim.connect(ctx.destination);
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  const resume = () => { if (ctx && ctx.state !== 'running') ctx.resume()?.catch?.(() => {}); };

  /** Gain node that swells quickly and dies away, so nothing clicks. */
  function envelope(at, dur, gain, bus) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + Math.min(0.012, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    g.connect(bus);
    return g;
  }

  /** The tone and noise makers for one destination, with times counted from `start`. */
  function instruments(bus, start, run) {
    return {
      tone({ type, freq, to, at = 0, dur, gain }) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(freq, start + at);
        if (to) o.frequency.exponentialRampToValueAtTime(to, start + at + dur);
        o.connect(envelope(start + at, dur, gain, bus));
        run(o, start + at, dur);
      },
      noise({ from, to, at = 0, dur, gain }) {
        const source = ctx.createBufferSource();
        source.buffer = hiss;
        source.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.value = 0.9;
        filter.frequency.setValueAtTime(from, start + at);
        filter.frequency.exponentialRampToValueAtTime(to, start + at + dur);
        source.connect(filter);
        filter.connect(envelope(start + at, dur, gain * NOISE_LIFT, bus));
        run(source, start + at, dur);
      },
    };
  }

  const play = (source, at, dur) => { source.start(at); source.stop(at + dur + 0.02); };

  function voice(name, recipe) {
    const start = ctx.currentTime + 0.005;
    const bus = ctx.createGain();
    bus.connect(master);
    const out = { name, bus, end: start, sources: [] };
    recipe(instruments(bus, start, (source, at, dur) => {
      play(source, at, dur);
      out.sources.push(source);
      out.end = Math.max(out.end, at + dur);
    }));
    return out;
  }

  /** Disconnecting the music's own channel silences the notes already queued. */
  const endSong = () => { song?.bus.disconnect(); song = null; };

  const silence = (v) => {
    for (const s of v.sources) { try { s.stop(); } catch { /* already over */ } }
    v.bus.disconnect();
  };

  return {
    get muted() { return muted; },
    /** Browsers only start audio from a tap, click or key press: call this from one. */
    unlock() {
      if (!AudioContext) return;
      if (!ctx) build();
      resume();
    },
    play(name) {
      if (!ctx || muted || paused || !SOUNDS[name]) return false;
      const [gap, recipe] = SOUNDS[name];
      const now = ctx.currentTime;
      if (now - (last.get(name) ?? -Infinity) < gap) return false;
      last.set(name, now);
      voices = voices.filter((v) => v.end > now);
      if (voices.length >= MAX_VOICES) silence(voices.shift());
      voices.push(voice(name, recipe));
      return true;
    },
    /**
     * Call every frame. Queues the notes of the next fraction of a second, so the beat stays
     * steady whatever the frame rate. A null mode stops the music.
     */
    music(mode, hype = false, ahead = 0.25) {
      if (!ctx || muted || !mode) { endSong(); return; }
      if (paused) return;
      if (song?.mode !== mode) {
        endSong();
        const bus = ctx.createGain();
        bus.gain.value = MUSIC_VOLUME;
        bus.connect(master);
        song = { mode, bus, step: 0, next: ctx.currentTime + 0.05 };
      }
      const sixteenth = 15 / MODES[mode].bpm;
      // After a stall, carry on from now instead of playing the missed notes all at once.
      if (song.next < ctx.currentTime) song.next = ctx.currentTime + 0.02;
      while (song.next < ctx.currentTime + ahead) {
        playStep(instruments(song.bus, song.next, play), mode, song.step, sixteenth, hype);
        song.step++;
        song.next += sixteenth;
      }
    },
    setMuted(value) {
      muted = !!value;
      try { storage.setItem(STORE, muted ? '1' : '0'); } catch { /* not remembered */ }
      if (muted) this.stop();
      if (master) master.gain.value = muted ? 0 : VOLUME;
    },
    /** Freezes the audio clock while the race is paused or the page is hidden. */
    setPaused(value) {
      paused = value;
      if (!ctx) return;
      if (paused) { if (ctx.state === 'running') ctx.suspend()?.catch?.(() => {}); }
      else resume();
    },
    stop() {
      voices.forEach(silence);
      voices = [];
      endSong();
      last.clear();
    },
    dispose() {
      this.stop();
      ctx?.close()?.catch?.(() => {});
      ctx = null;
    },
  };
}
