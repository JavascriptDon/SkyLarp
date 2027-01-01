import { mod, wrapAngle, wrapDelta } from './math.js';

/** The ghost replays the player's fastest finished race. It is only a recording, so nothing can touch it. */
export const GHOST_INTERVAL = 1 / 20;
const KEY = 'skylarp.ghost.v1';
const AIRBORNE = 1, FALLING = 2, SPINNING = 4, DRIFT_LEFT = 8, DRIFT_RIGHT = 16, JET = 32;
const round = (v) => Math.round(v * 1000) / 1000;

export function ghostFrame(kart, time) {
  const flags = (kart.airborne ? AIRBORNE : 0) | (kart.falling ? FALLING : 0) | (kart.spin > 0 ? SPINNING : 0)
    | (kart.drifting ? (kart.driftDir < 0 ? DRIFT_LEFT : DRIFT_RIGHT) : 0) | (kart.flight?.jet ? JET : 0);
  return [time, kart.x, kart.y, kart.z, kart.heading, kart.s, kart.lateral, kart.steer, flags].map(round);
}

/** Where the recorded kart was at a moment of its race, or null once it had finished. */
export function ghostAt(run, time, length, track) {
  const { frames } = run;
  if (time > run.time) return null;
  let lo = 0;
  let hi = frames.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid][0] <= time) lo = mid; else hi = mid;
  }
  const a = frames[lo];
  const b = frames[hi];
  let k = Math.max(0, Math.min(1, (time - a[0]) / (b[0] - a[0] || 1)));
  const distance = Math.hypot(b[1] - a[1], b[3] - a[3]);
  // Resets and respawns jump across the track: don't slide the ghost between the two spots.
  const jumped = distance > 8;
  if (jumped) k = k < 1 ? 0 : 1;
  const mix = (i) => a[i] + (b[i] - a[i]) * k;
  const flags = a[8];
  const s = mod(a[5] + wrapDelta(b[5] - a[5], length) * k, length);
  const flight = flags & JET && track ? {
    jet: true, pitch: track.jetPoint(s).pitch,
    progress: (s - track.jet.from) / (track.jet.to - track.jet.from),
  } : null;
  return {
    x: mix(1), y: mix(2), z: mix(3),
    heading: a[4] + wrapAngle(b[4] - a[4]) * k,
    s, flight,
    lateral: mix(6), steer: mix(7),
    speed: jumped ? 0 : distance / (b[0] - a[0] || 1),
    airborne: !!(flags & AIRBORNE), falling: !!(flags & FALLING), spin: flags & SPINNING ? 1 : 0,
    drifting: !!(flags & (DRIFT_LEFT | DRIFT_RIGHT)), driftDir: flags & DRIFT_LEFT ? -1 : 1,
  };
}

const isRun = (run, length) => run?.length === length && Number.isFinite(run.time) && Array.isArray(run.frames) && run.frames.length > 1
  && run.frames.every((f) => Array.isArray(f) && f.length === 9 && f.every(Number.isFinite));

/** Keeps the record in the browser. Storage can be blocked or full; the race carries on regardless. */
export function createGhostStore(storage = () => globalThis.localStorage, course = 'ring') {
  const key = course === 'ring' ? KEY : `${KEY}.${course}`;
  return {
    load(length) {
      try {
        const run = JSON.parse(storage().getItem(key));
        return isRun(run, length) ? run : null;
      } catch { return null; }
    },
    save(run) {
      try { storage().setItem(key, JSON.stringify(run)); } catch { /* the record lasts until the page closes */ }
    },
  };
}
