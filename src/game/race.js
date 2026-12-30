import { CHECKPOINTS, LAPS } from './config.js';
import { mod } from './math.js';

/**
 * Advance checkpoint and lap state after a kart moved `travelled` metres along the track.
 * A lap only counts when every checkpoint was crossed forwards, in order.
 */
export function updateProgress(kart, travelled, track, raceTime) {
  const from = mod(kart.s - travelled, track.length);
  kart.dist += travelled;
  if (kart.finished || travelled <= 0) return null;

  const index = kart.nextCheckpoint % CHECKPOINTS;
  const ahead = mod(track.checkpoints[index] - from, track.length);
  if (ahead <= 0 || ahead > travelled) return null;

  if (kart.nextCheckpoint < CHECKPOINTS) {
    kart.nextCheckpoint += 1;
    return 'checkpoint';
  }
  kart.nextCheckpoint = 1;
  kart.lap += 1;
  kart.lapTimes.push(raceTime - kart.lapStart);
  kart.lapStart = raceTime;
  if (kart.lap >= LAPS) {
    kart.finished = true;
    kart.finishTime = raceTime;
    return 'finish';
  }
  return 'lap';
}

export function updatePositions(karts) {
  const order = [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.dist - a.dist;
  });
  order.forEach((kart, i) => { kart.position = i + 1; });
  return order;
}
