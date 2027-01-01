import { PHYSICS as P, KART_RADIUS, SURFACES } from './config.js';
import { clamp, wrapAngle, wrapDelta } from './math.js';
import { pilotJet, takeOff } from './jet.js';

export const NO_INPUT = Object.freeze({
  throttle: 0, brake: 0, steer: 0, drift: false, boost: false, useItem: false, reset: false,
});

/** Everything that is cleared whenever a kart is put back on the road. */
const GROUNDED = {
  vx: 0, vz: 0, vy: 0, speed: 0, airborne: false, falling: false, fallStart: null, airTime: 0, climb: 0, flight: null,
  offroad: false, wrongWay: false, drifting: false, driftCharge: 0, turbo: 0, spin: 0, boosting: false,
};

export function createKart(track, id, info, s, lateral) {
  const p = track.pointAt(s, lateral);
  const loc = track.locate(p.x, p.z);
  return {
    ...GROUNDED,
    id, name: info.name, color: info.color, accent: info.accent, isPlayer: id === 0,
    x: p.x, y: p.y, z: p.z, heading: p.heading, steer: 0, driftDir: 0,
    boostMeter: 0.5, shield: 0, surface: 'road', item: null, itemCooldown: 0, bounce: 0,
    trackIndex: loc.index, s: loc.s, lateral: loc.lateral,
    // race bookkeeping
    dist: s - track.length, lap: 0, nextCheckpoint: 1, lapStart: 0, lapTimes: [],
    finished: false, finishTime: 0, position: id + 1, rings: 0,
  };
}

/** 0 = no mini-turbo yet, 1 = small, 2 = big. */
export const driftLevel = (kart) => (kart.driftCharge >= 1.7 ? 2 : kart.driftCharge >= 0.75 ? 1 : 0);

/** An instant shove forwards, so boosting adds real velocity. */
function impulse(kart, amount) {
  const gain = Math.max(0, Math.min(amount, P.topSpeed - 4 - kart.speed));
  kart.vx += Math.sin(kart.heading) * gain;
  kart.vz += Math.cos(kart.heading) * gain;
  kart.speed += gain;
}

function startTurbo(kart, seconds, shove) {
  if (kart.turbo <= 0) impulse(kart, shove);
  kart.turbo = Math.max(kart.turbo, seconds);
}

/** Put a kart on the road at distance s, stationary and facing forwards. */
export function placeKart(kart, track, s, lateral = 0) {
  const p = track.pointAt(s, lateral);
  Object.assign(kart, GROUNDED, {
    x: p.x, y: track.frame(s).y + track.rampHeight(s, lateral), z: p.z, heading: p.heading, lateral,
    s: ((s % track.length) + track.length) % track.length, surface: track.surfaceAt(s),
  });
  kart.trackIndex = Math.round(kart.s / track.step) % track.samples.length;
}

export function resetKart(kart, track) {
  const here = track.hasDeck(kart.s, track.homeLateral(kart.s, kart.lateral)) && !kart.airborne;
  const s = here ? kart.s : track.respawnAt(kart.s);
  placeKart(kart, track, s, track.homeLateral(s, kart.lateral));
}

/** After a fall: back to the retry point, with enough boost in the tank to try again. */
function respawn(kart, track) {
  const from = kart.s;
  placeKart(kart, track, track.respawnAt(kart.fallStart ?? from), clamp(kart.lateral, -3, 3));
  kart.boostMeter = Math.max(kart.boostMeter, 0.6);
  return wrapDelta(kart.s - from, track.length);
}

/** The cannon or the golden mushroom sends a kart along the road and high above it. */
function fly(kart, dt, track) {
  const f = kart.flight;
  const from = kart.s;
  f.t = Math.min(f.duration, f.t + dt);
  const k = f.t / f.duration;
  const s = f.from + f.length * k;
  const lateral = f.lateral * (1 - k);
  const p = track.pointAt(s, lateral);
  kart.x = p.x;
  kart.z = p.z;
  kart.y = track.frame(s).y + track.rampHeight(s, lateral) + Math.sin(Math.PI * k) * f.height;
  kart.heading = p.heading;
  kart.lateral = lateral;
  kart.s = ((s % track.length) + track.length) % track.length;
  kart.trackIndex = Math.round(kart.s / track.step) % track.samples.length;
  const result = { travelled: wrapDelta(kart.s - from, track.length), hitWall: 0, turboStarted: 0 };
  if (k >= 1) {
    kart.flight = null;
    kart.airborne = false;
    kart.airTime = 0;
    kart.vx = Math.sin(p.heading) * f.exit;
    kart.vz = Math.cos(p.heading) * f.exit;
    kart.speed = f.exit;
    result.landed = 'smooth';
	result.leapt = f.golden;						
  }
  return result;
}

export function updateKart(kart, input, dt, track, speedScale = 1) {
  kart.shield = Math.max(0, kart.shield - dt);
  kart.itemCooldown = Math.max(0, kart.itemCooldown - dt);
  kart.bounce = Math.max(0, kart.bounce - dt);
  if (kart.flight?.jet) return pilotJet(kart, input, dt, track, speedScale);
  if (kart.flight) return fly(kart, dt, track);

  const fx = Math.sin(kart.heading);
  const fz = Math.cos(kart.heading);
  const rx = -fz;
  const rz = fx;
  let forward = kart.vx * fx + kart.vz * fz;
  let side = kart.vx * rx + kart.vz * rz;

  const spinning = kart.spin > 0;
  kart.spin = Math.max(0, kart.spin - dt);
  kart.turbo = Math.max(0, kart.turbo - dt);
  const throttle = spinning ? 0 : input.throttle;
  const brake = spinning ? 0 : input.brake;
  const steer = spinning ? 0 : clamp(input.steer, -1, 1);
  kart.steer += (steer - kart.steer) * Math.min(1, dt * 12);
  const ground0 = SURFACES[kart.surface];
  const grounded = !kart.airborne && !kart.falling;

  // Drifting: hold the drift key while steering at speed, release for a mini-turbo.
  let turboStarted = 0;
  if (!kart.drifting && input.drift && !spinning && grounded && steer !== 0 && forward > 12) {
    kart.drifting = true;
    kart.driftDir = Math.sign(steer);
    kart.driftCharge = 0;
  }
  if (kart.drifting) {
    if (!input.drift || spinning || forward < 9) {
      const level = spinning ? 0 : driftLevel(kart);
      kart.drifting = false;
      kart.driftCharge = 0;
      if (level) {
        kart.speed = forward;
        const before = forward;
        startTurbo(kart, level === 2 ? 1.3 : 0.7, level === 2 ? 6 : 3);
        forward = before + (kart.speed - before);
        turboStarted = level;
      }
    } else if (grounded) {
      kart.driftCharge += dt * (steer * kart.driftDir > 0 ? 1.25 : 1);
      kart.boostMeter = Math.min(1, kart.boostMeter + dt * 0.14);
    }
  }

  const wasBoosting = kart.boosting;
  kart.boosting = !spinning && !!input.boost && kart.boostMeter > 0 && throttle > 0;
  if (kart.boosting) kart.boostMeter = Math.max(0, kart.boostMeter - dt * 0.4);
  else kart.boostMeter = Math.min(1, kart.boostMeter + dt * 0.03);
  if (kart.boosting && !wasBoosting && grounded) forward += Math.max(0, Math.min(3, P.boostSpeed - forward));

  // Hills: positive slope is uphill in the direction the kart faces.
  const road = track.frame(kart.s);
  const slope = (road.slope + track.liftSlope(kart.s, kart.lateral)) * Math.cos(kart.heading - road.heading);
  const fast = kart.boosting || kart.turbo > 0;
  let max = (fast ? P.boostSpeed : P.maxSpeed * speedScale) + clamp(-slope * 45, -9, 12);
  if (kart.offroad && !fast) max = P.offroadSpeed;

  if (grounded) {
    forward -= slope * P.slopeForce * dt;
    if (brake > 0) {
      if (forward > 0.5) forward = Math.max(0, forward - P.brake * brake * (kart.surface === 'ice' ? 0.5 : 1) * dt);
      else forward = Math.max(-P.reverseSpeed, forward - P.accel * 0.6 * brake * dt);
    } else if (throttle > 0 || kart.turbo > 0) {
      const accel = fast ? P.accel * 2 : P.accel * (1.15 - 0.6 * clamp(forward / max, 0, 1));
      // The engine also has to beat the hill.
      if (forward < max) forward = Math.min(max, forward + (accel + Math.max(0, slope * P.slopeForce)) * ground0.accel * dt);
    } else {
      forward -= forward * Math.min(1, 0.35 * dt);
      if (Math.abs(forward) < 0.3 && Math.abs(slope) < 0.02) forward = 0;
    }
    // Extra speed is kept and bleeds away slowly: momentum.
    if (forward > max) forward = Math.max(max, forward - (kart.offroad ? 34 : P.momentumBleed) * dt);
    forward = Math.min(forward, P.topSpeed);
    if (spinning) forward *= Math.exp(-2.2 * dt);
    const before = Math.hypot(forward, side);
    side *= Math.exp(-(kart.drifting ? ground0.driftGrip : ground0.grip) * dt);
    // A drift redirects speed instead of scrubbing it off.
    if (kart.drifting && forward > 0 && throttle > 0) forward = Math.sqrt(Math.max(0, before * before - side * side));
    // A tipping bridge slides karts downhill.
    if (track.inside(kart.s, track.bridge)) side -= track.bankAt(kart.s) * 22 * dt;
  }

  // Steering fades in with speed and calms slightly at the top end.
  const authority = clamp(Math.abs(forward) / 9, 0, 1) * (1 - 0.25 * clamp(forward / P.boostSpeed, 0, 1));
  let turn = steer * P.turnRate * ground0.steer;
  if (kart.drifting) turn = kart.driftDir * P.turnRate * (0.75 + 0.45 * steer * kart.driftDir);
  kart.heading += -turn * authority * Math.sign(forward || 1) * (grounded ? 1 : 0.3) * dt;

  kart.vx = fx * forward + rx * side;
  kart.vz = fz * forward + rz * side;
  kart.speed = forward;

  const onLoop = track.loop && track.inside(kart.s, track.loop);
  let loc;
  if (onLoop) {
    // Drive in the unrolled road plane. World X/Z alone is ambiguous at the crown.
    const s = kart.s + kart.vz * dt;
    const lateral = kart.lateral - kart.vx * dt;
    const p = track.pointAt(s, lateral);
    kart.x = p.x;
    kart.z = p.z;
    loc = { s, lateral, index: Math.round(s / track.step) };
  } else {
    kart.x += kart.vx * dt;
    kart.z += kart.vz * dt;
    loc = track.locate(kart.x, kart.z, kart.trackIndex);
  }
  kart.trackIndex = loc.index;
  let travelled = wrapDelta(loc.s - kart.s, track.length);
  kart.s = loc.s;
  kart.lateral = loc.lateral;

  // Neon rails: push back inside and remove the outward part of the velocity.
  let low = -(track.wallOffset - KART_RADIUS);
  let high = -low;
  const lane = track.lane(kart.s, kart.lateral);
  if (lane) {
    const inner = lane.side * lane.centre - lane.half;
    const outer = lane.side * lane.centre + lane.half - KART_RADIUS;
    // The divider between the two routes only exists once they have parted.
    const nose = inner > 0.5 ? inner + KART_RADIUS * Math.min(1, inner / 3) : -Infinity;
    [low, high] = !lane.rails ? [-Infinity, Infinity] : lane.side > 0 ? [nose, outer] : [-outer, -nose];
  } else if (track.isOpen(kart.s)) [low, high] = [-Infinity, Infinity];
  let hitWall = 0;
  if (!kart.falling && (kart.lateral > high || kart.lateral < low)) {
    const f = track.frame(kart.s);
    const sign = kart.lateral > high ? 1 : -1;
    const over = sign > 0 ? kart.lateral - high : low - kart.lateral;
    kart.x -= f.rx * sign * over;
    kart.z -= f.rz * sign * over;
    kart.lateral -= sign * over;
    const outward = (kart.vx * f.rx + kart.vz * f.rz) * sign;
    if (outward > 0) {
      hitWall = outward;
      kart.vx -= f.rx * sign * outward * 1.3;
      kart.vz -= f.rz * sign * outward * 1.3;
      const keep = 1 - clamp(outward / 90, 0, 0.3);
      kart.vx *= keep;
      kart.vz *= keep;
      // Nudge the nose back along the track so the kart does not grind into the rail.
      const along = Math.cos(kart.heading - f.heading) >= 0 ? f.heading : f.heading + Math.PI;
      kart.heading += wrapAngle(along - kart.heading) * Math.min(1, outward * dt * 0.8);
    }
  }

  // Height, flight and landing.
  const roadY = track.frame(kart.s).y + track.liftAt(kart.s, kart.lateral);
  const deck = track.hasDeck(kart.s, kart.lateral);
  const ground = track.frame(kart.s).y + track.rampHeight(kart.s, kart.lateral);
  let landed = null;
  let fell = false;
  let launched = false;
  if (kart.falling) {
    kart.vy -= P.gravity * dt;
    kart.y += kart.vy * dt;
    if (kart.y < roadY - 18) {
      travelled += respawn(kart, track);
      fell = true;
    }
  } else if (kart.airborne) {
    kart.vy -= P.gravity * dt;
    kart.y += kart.vy * dt;
    kart.airTime += dt;
    if (deck && kart.y <= ground) {
      // Arriving well below the road means hitting the far edge, not landing on it.
      if (ground - kart.y > 1.6) kart.falling = true;
      else {
        kart.y = ground;
        landed = touchDown(kart, steer);
      }
    } else if (!deck && kart.y < roadY - 1.5) kart.falling = true;
  } else if (!deck || (!onLoop && kart.y - ground > 0.45)) {
    // Leaving a lip or a crest keeps the vertical speed the slope gave.
    kart.airborne = true;
    kart.airTime = 0;
    kart.vy = clamp(kart.climb, -6, 16);
    launched = !deck || kart.vy > 3;
  } else {
    kart.climb = clamp((ground - kart.y) / dt, -20, 20);
    kart.y = ground;
  }

  const onDeck = !kart.airborne && !kart.falling;
  if (kart.falling && kart.fallStart === null) kart.fallStart = kart.s;
  let hoop = false;
  if (onDeck && travelled > 0 && !fell) {
    for (const gate of track.hoops) {
      const past = wrapDelta(kart.s - gate.s, track.length);
      if (past >= 0 && past < travelled && Math.abs(kart.lateral - gate.lateral) < 2.9) {
        startTurbo(kart, 1.1, 6);
        kart.boostMeter = Math.min(1, kart.boostMeter + 0.25);
        hoop = true;
      }
    }
  }
  kart.offroad = onDeck && !track.isOpen(kart.s) && !track.forkAt(kart.s) && Math.abs(kart.lateral) > track.halfWidth
    && !(track.inside(kart.s, { from: track.jump.lip - 20, to: track.jump.lip + 1 }));
  kart.surface = track.surfaceAt(kart.s);
  kart.wrongWay = forward > 4 && Math.cos(kart.heading - track.frame(kart.s).heading) < -0.3;

  if (onDeck && !spinning) {
    for (const pad of track.boostPads) {
      const d = wrapDelta(kart.s - pad.s, track.length);
      if (d >= 0 && d <= pad.length && Math.abs(kart.lateral - track.padLateral(pad)) <= pad.halfWidth) {
        if (kart.turbo <= 0) turboStarted = 1;
        kart.speed = kart.vx * Math.sin(kart.heading) + kart.vz * Math.cos(kart.heading);
        startTurbo(kart, 0.9, 7);
        kart.boostMeter = Math.min(1, kart.boostMeter + dt * 2);
      }
    }
  }
  // Boost fuel gate on the run-up to the broken road: fills the tank.
  let fuelled = false;
  const fuel = wrapDelta(kart.s - track.jump.fuel, track.length);
  if (fuel >= 0 && fuel - travelled < 0 && kart.boostMeter < 1) {
    kart.boostMeter = 1;
    fuelled = true;
  }

  if (!kart.falling && kart.s >= track.jet.from && kart.s - travelled < track.jet.from) {
    const excess = takeOff(kart, track);
    return { travelled: travelled - excess, jetEvent: 'jet', hits: 0 };
  }
  return { travelled, hitWall, turboStarted, landed, fell, launched, fuelled, hoop };
}

/** Straight, settled landings keep and add speed; sideways ones cost it. */
function touchDown(kart, steer) {
  const air = kart.airTime;
  kart.airborne = false;
  kart.airTime = 0;
  kart.vy = 0;
  kart.climb = 0;
  if (air < 0.3) return null;
  const fx = Math.sin(kart.heading);
  const fz = Math.cos(kart.heading);
  const forward = kart.vx * fx + kart.vz * fz;
  const side = kart.vx * -fz + kart.vz * fx;
  if (Math.abs(side) < 4.5 && Math.abs(steer) < 0.6) {
    impulse(kart, 4);
    kart.turbo = Math.max(kart.turbo, 0.6);
    return 'smooth';
  }
  if (Math.abs(side) > 9) {
    kart.vx *= 0.75;
    kart.vz *= 0.75;
    kart.speed = forward * 0.75;
    return 'rough';
  }
  return 'ok';
}

function launch(kart, track, to, { duration, height, exit, golden = false }) {
  kart.flight = { from: kart.s, length: wrapDelta(to - kart.s, track.length), lateral: kart.lateral, t: 0, duration, height, exit, golden };
  Object.assign(kart, { airborne: true, drifting: false, driftCharge: 0, boosting: false, offroad: false, wrongWay: false, spin: 0 });
}
/** Mushrooms launch, the cannon fires and everything else knocks karts aside. */
export function collideHazards(karts, track) {
  const events = [];
  const cannon = track.cannon;
  for (const h of track.hazards) {
    for (const sphere of track.hazardSpheres(h)) {
      const golden = h.lucky && track.golden;
      // The golden one is a little bigger, so a good line is rewarded.
      const min = sphere.r + KART_RADIUS + (golden ? 0.7 : 0);
      for (const kart of karts) {
        if (kart.flight || kart.falling) continue;
        let dx = kart.x - sphere.x;
        let dz = kart.z - sphere.z;
        const d = Math.hypot(dx, dz);
        if (d >= min || Math.abs(kart.y + 0.8 - sphere.y) > sphere.r + 1.2) continue;
        if (h.kind === 'mushroom') {
          const road = track.frame(sphere.s).heading;
          // Only a kart heading the right way is thrown forwards.
          if (golden && !kart.finished && kart.vx * Math.sin(road) + kart.vz * Math.cos(road) > 0) {
            launch(kart, track, track.leapTo, { duration: 3.2, height: 26, exit: 40, golden: true });
            events.push({ type: 'leap', kart });
            continue;
          }
          if (kart.bounce > 0) continue;
          kart.bounce = 0.6;
          kart.airborne = true;
          kart.airTime = 0;
          kart.vy = 11;
          impulse(kart, 4);
          events.push({ type: 'bounce', kart });
          continue;
        }
        // Bias the push sideways so a head-on hit slides past instead of pinning the kart.
        const f = track.frame(sphere.s);
        const side = kart.lateral >= sphere.lateral ? 1 : -1;
        dx = dx / (d || 1) + f.rx * side * 0.8;
        dz = dz / (d || 1) + f.rz * side * 0.8;
        const n = Math.hypot(dx, dz) || 1;
        dx /= n;
        dz /= n;
        kart.x += dx * (min - d);
        kart.z += dz * (min - d);
        const inward = -(kart.vx * dx + kart.vz * dz);
        if (kart.bounce > 0 || (inward <= 0 && h.kind === 'mushroom')) continue;
        kart.bounce = 0.7;
        kart.vx = kart.vx * 0.55 + dx * 9;
        kart.vz = kart.vz * 0.55 + dz * 9;
        kart.turbo = 0;
        events.push({ type: 'wall', kart });
      }
    }
  }
  if (cannon && track.cannonOpen()) {
    const p = track.pointAt(cannon.s, cannon.lateral);
    for (const kart of karts) {
      if (kart.flight || kart.airborne || kart.falling || kart.finished) continue;
      if (Math.hypot(kart.x - p.x, kart.z - p.z) > cannon.radius + KART_RADIUS || Math.abs(kart.y - p.y) > 3) continue;
	  launch(kart, track, cannon.to, { duration: 2.2, height: 16, exit: 34 });
      events.push({ type: 'cannon', kart });
    }
  }
  return events;
}

/** Separate overlapping karts and exchange momentum along the contact normal. */
export function collideKarts(karts) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      if (a.flight || b.flight) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      const min = KART_RADIUS * 2;
      if (d >= min || d === 0 || Math.abs(a.y - b.y) > 1.5) continue;
      const nx = dx / d;
      const nz = dz / d;
      const push = (min - d) / 2;
      a.x -= nx * push; a.z -= nz * push;
      b.x += nx * push; b.z += nz * push;
      const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (closing > 0) {
        const j2 = closing * 0.7;
        a.vx -= nx * j2; a.vz -= nz * j2;
        b.vx += nx * j2; b.vz += nz * j2;
      }
    }
  }
}
