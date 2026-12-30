import { wrapAngle, wrapDelta, clamp } from '../src/game/math.js';
import { NO_INPUT } from '../src/game/kart.js';

/** A minimal keyboard-like driver: digital steering, full throttle, boost for the big jump. */
export function autoInput(game, kart = game.player) {
  const { track } = game;
  const toJump = wrapDelta(track.jump.lip - kart.s, track.length);
  const t = track.pointAt(kart.s + 14, track.homeLateral(kart.s + 14, kart.lateral));
  const diff = wrapAngle(Math.atan2(t.x - kart.x, t.z - kart.z) - kart.heading);
  return { ...NO_INPUT, throttle: 1, boost: toJump > 0 && toJump < 58, steer: Math.abs(diff) < 0.05 ? 0 : clamp(-Math.sign(diff), -1, 1) };
}
