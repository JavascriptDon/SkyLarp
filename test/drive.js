import { wrapAngle, wrapDelta, clamp } from '../src/game/math.js';
import { NO_INPUT } from '../src/game/kart.js';

/** A minimal keyboard-like driver: digital steering, full throttle, boost for the big jump. */
export function autoInput(game, kart = game.player) {
  const { track } = game;
  if (kart.flight?.jet) {
    const gate = track.jet.gates[kart.flight.next];
    const diff = (gate?.lateral ?? 0) - kart.lateral;
    return { ...NO_INPUT, throttle: 1, steer: Math.abs(diff) < 1 ? 0 : Math.sign(diff) };
  }
  const toJump = wrapDelta(track.jump.lip - kart.s, track.length);
  const ahead = kart.s + 14;
  let lane = track.homeLateral(ahead, kart.lateral);
  if (kart.s > track.collapse.from - 40 && kart.s < track.collapse.to) {
    const crossing = game.time + Math.max(0, (track.collapse.from + track.collapse.to) / 2 - kart.s) / Math.max(10, kart.speed);
    lane = track.collapseState(-1, crossing) === 'solid' ? -4 : 4;
  }
  const t = track.pointAt(ahead, lane);
  // Travel is measured in the unrolled road plane on the inverted section.
  const loop = track.loop && ahead > track.loop.from && kart.s < track.loop.to;
  const diff = wrapAngle((loop ? Math.atan2(kart.lateral, 14) : Math.atan2(t.x - kart.x, t.z - kart.z)) - kart.heading);
  return { ...NO_INPUT, throttle: 1, boost: toJump > 0 && toJump < 58, steer: Math.abs(diff) < 0.05 ? 0 : clamp(-Math.sign(diff), -1, 1) };
}
