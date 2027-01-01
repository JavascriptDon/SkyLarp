import { CatmullRomCurve3, Vector3 } from 'three';
import { clamp } from './math.js';

// Race progress still uses the circuit's checkpoint distances. The much longer
// airborne detour is sampled by arc length so a jet has a steady physical speed.
export function createJetRoute(track) {
  const from = track.bridge.to + 95, to = track.forks[2].from - 36;
  const a = track.frame(from), b = track.frame(to);
  const forward = new Vector3(b.x - a.x, 0, b.z - a.z).normalize();
  const right = new Vector3(-forward.z, 0, forward.x);
  const center = new Vector3((a.x + b.x) / 2, 128, (a.z + b.z) / 2).addScaledVector(right, 155);
  const at = (along, across = 0, h = 0) => center.clone().addScaledVector(forward, along)
    .addScaledVector(right, across).add(new Vector3(0, h, 0));

  // The last two points hold the tangent parallel to the bore. Reverse the
  // second leg so both ends meet their road tangent without a snap on landing.
  function leg(frame, sign) {
    const road = d => new Vector3(frame.x - sign * d * frame.tx, frame.y, frame.z - sign * d * frame.tz);
    const route = [
      road(0), road(16), road(36).addScaledVector(right, 8).add(new Vector3(0, 10, 0)),
      road(45).addScaledVector(right, 38).add(new Vector3(0, 31, 0)),
      at(sign * 32, -75, -55), at(sign * 97, -80, -37),
      at(sign * 143, -64, -22), at(sign * 152, -28, -8),
      at(sign * 130, -4, -1), at(sign * 111), at(sign * 96),
    ];
    // Soften the outer bends before interpolating through them.
    const points = [route[0]];
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i];
      points.push(a.clone().lerp(b, .25), a.clone().lerp(b, .75));
    }
    points.push(route.at(-1));
    return new CatmullRomCurve3(points);
  }
  const outbound = leg(a, -1), inbound = leg(b, 1);
  const offsets = {
    ring: [-4, 4, -5, 5, 1, -5],
    velocity: [4, -6, 2, 6, -4, 4],
    loop: [-6, 5, -6, 6, -5, 6],
  }[track.id];
  const gates = [.15, .31, .43, .57, .69, .85].map((p, i) => ({
    s: from + (to - from) * p, lateral: offsets[i], radius: 3.75,
  }));
  const jet = { from, to, gates, ascent: outbound.getLength(), descent: inbound.getLength(), bore: 192 };
  jet.length = jet.ascent + jet.descent + jet.bore;
  function jetPoint(s, lateral = 0) {
    const t = clamp((s - from) / (to - from), 0, 1);
    let p, tangent;
    if (t < .3 || t > .7) {
      const curve = t < .3 ? outbound : inbound;
      const u = t < .3 ? t / .3 : (1 - t) / .3;
      p = curve.getPointAt(u);
      // Use a 48 m chord for the flight frame. This limits angular velocity
      // through hairpins, including when steering on the inside of the turn.
      const half = Math.min(24 / curve.getLength(), u, 1 - u);
      tangent = half < 1e-5 ? curve.getTangentAt(u)
        : curve.getPointAt(u + half).sub(curve.getPointAt(u - half)).normalize();
      if (t > .7) tangent.negate();
    } else {
      p = at((t - .5) * 480);
      tangent = forward;
    }
    const heading = Math.atan2(tangent.x, tangent.z);
    return { x: p.x - lateral * Math.cos(heading), y: p.y, z: p.z + lateral * Math.sin(heading),
      heading, pitch: Math.asin(clamp(tangent.y, -1, 1)) };
  }
  return { jet, jetPoint };
}

export function takeOff(kart, track) {
  const { from, to, ascent } = track.jet;
  // Convert the fraction of the crossing step beyond the start line back
  // into race distance; otherwise one metre of travel can become twenty.
  const distance = kart.s - from;
  const progress = distance * .3 / ascent;
  const excess = distance - progress * (to - from);
  kart.s -= excess;
  kart.flight = { jet: true, hits: 0, next: 0, progress, distance, pitch: 0 };
  Object.assign(kart, {
    speed: Math.max(54, kart.speed), steer: 0, spin: 0, airborne: true, drifting: false, driftCharge: 0,
    wrongWay: false, offroad: false, turbo: 0, boosting: false, vy: 0,
  });
  return excess;
}

// Pilots control lateral thrust and boost. The launch tube controls altitude
// and heading, and gently funnels the jet back to the road after the last ring.
export function pilotJet(kart, input, dt, track, speedScale) {
  const f = kart.flight, jet = track.jet;
  const prev = kart.s;
  kart.boosting = input.boost && kart.boostMeter > 0;
  if (kart.boosting) kart.boostMeter = Math.max(0, kart.boostMeter - dt * .32);
  const target = (input.brake ? 49 : 74 * speedScale) + (kart.boosting ? 18 : 0);
  kart.speed += (target - kart.speed) * (1 - Math.exp(-1.2 * dt));
  f.distance = Math.min(jet.length, f.distance + kart.speed * dt);
  const d = f.distance - jet.ascent;
  f.progress = d < 0 ? .3 * f.distance / jet.ascent
    : d <= jet.bore ? .3 + .4 * d / jet.bore : .7 + .3 * (d - jet.bore) / jet.descent;
  kart.s = jet.from + (jet.to - jet.from) * f.progress;
  const landing = clamp((f.progress - .86) / .12, 0, 1);
  kart.steer += (clamp(input.steer, -1, 1) * (1 - landing) - kart.steer) * (1 - Math.exp(-15 * dt));
  kart.lateral = clamp(kart.lateral + kart.steer * 25 * dt, -9, 9) * Math.exp(-4 * dt * landing);
  const p = track.jetPoint(kart.s, kart.lateral);
  f.pitch = p.pitch;
  kart.vx = (p.x - kart.x) / dt;
  kart.vy = (p.y - kart.y) / dt;
  kart.vz = (p.z - kart.z) / dt;
  kart.x = p.x;
  kart.y = p.y;
  kart.z = p.z;
  kart.heading = p.heading;
  kart.airTime += dt;
  kart.trackIndex = Math.round(kart.s / track.step);
  const result = { travelled: kart.s - prev };
  const gate = jet.gates[f.next];
  if (gate && kart.s >= gate.s) {
    f.next++;
    if (Math.abs(kart.lateral - gate.lateral) < gate.radius) {
      kart.speed = Math.min(108, kart.speed + 16);
      kart.boostMeter = Math.min(1, kart.boostMeter + .19);
      kart.rings++;
      f.hits++;
      result.jetEvent = 'ring';
    } else {
      kart.speed = Math.max(40, kart.speed - 24);
      result.jetEvent = 'miss';
    }
  }
  if (f.distance >= jet.length) {
    kart.flight = null;
    kart.airborne = false;
    kart.airTime = 0;
    kart.steer = kart.vy = kart.climb = 0;
    kart.boosting = false;
    kart.y = track.frame(jet.to).y + track.rampHeight(jet.to, kart.lateral);
    kart.speed = 40 + f.hits * 4;
    kart.vx = Math.sin(p.heading) * kart.speed;
    kart.vz = Math.cos(p.heading) * kart.speed;
    if (f.hits === jet.gates.length) kart.turbo = .85;
    result.jetEvent = 'touchdown';
  }
  result.hits = f.hits;
  return result;
}
