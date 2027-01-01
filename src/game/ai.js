import { NO_INPUT, resetKart } from './kart.js';
import { clamp, wrapAngle, wrapDelta } from './math.js';

const PROFILES = [
  { pace: 0.97, lane: -3, caution: 1.0, daring: true },
  { pace: 0.99, lane: 2.5, caution: 0.95, daring: false },
  { pace: 0.95, lane: 0, caution: 1.1, daring: false },
  { pace: 1.0, lane: -1.5, caution: 0.9, daring: true },
  { pace: 0.96, lane: 3.5, caution: 1.05, daring: false },
];
const LANES = [-5, -2.5, 0, 2.5, 5];

/** Drivers that read the road ahead: boost over the gap, dodge hazards, pass and use items. */
export function createAI() {
  let brains = new Map();

  /** The cheapest lane given everything that will be in the way when the kart gets there. */
  function chooseLane(kart, game, preferred) {
    const { track } = game;
    const speed = Math.max(14, kart.speed);
    const cost = LANES.map((lane) => Math.abs(lane - preferred) * 0.12 + Math.abs(lane - kart.lateral) * 0.08);
    const avoid = (ahead, lateral, width, weight) => {
      LANES.forEach((lane, i) => {
        const gap = Math.abs(lane - lateral);
        if (gap < width) cost[i] += weight * (1 - gap / width / 2) * (1 - clamp(ahead / 70, 0, 0.7));
      });
    };
    for (const h of track.hazards) {
      if (h.kind === 'mushroom' && !track.isOpen(h.s)) continue;
      const rough = wrapDelta(h.s - kart.s, track.length);
      const reach = h.kind === 'roller' ? h.run + 40 : 45;
      if (rough < -h.radius - 8 || rough > reach) continue;
      const eta = clamp(rough / speed, 0, 1.5);
      for (const sphere of track.hazardSpheres(h, game.time + eta)) {
        const ahead = wrapDelta(sphere.s - kart.s, track.length);
        if (ahead > -2 && ahead < 40) avoid(ahead, sphere.lateral, sphere.r + 2, 4);
      }
    }
    for (const trap of game.items.traps) {
      const ahead = wrapDelta(trap.s - kart.s, track.length);
      if (trap.owner !== kart.id && ahead > 0 && ahead < 20) avoid(ahead, trap.lateral, 2.5, 3);
    }
    for (const other of game.karts) {
      const ahead = wrapDelta(other.s - kart.s, track.length);
      if (other !== kart && ahead > 0 && ahead < 12 && other.speed < kart.speed + 3) avoid(ahead, other.lateral, 3, 1.2);
    }
    // Stay on whichever half of the collapsing bridge will still be there.
    const to = wrapDelta(track.collapse.from - kart.s, track.length);
    if (to > -(track.collapse.to - track.collapse.from) && to < 40) {
      const when = game.time + Math.max(0, to) / speed;
      LANES.forEach((lane, i) => {
        const side = lane < 0 ? -1 : 1;
        const bad = [0, 0.4, 0.9].some((t) => track.collapseState(side, when + t) === 'gone');
        if (bad || lane === 0) cost[i] += bad ? 30 : 4;
      });
    }
    return LANES[cost.indexOf(Math.min(...cost))];
  }

  /** Daring drivers take the turbo road; the rest pick one of the safer sides. */
  function chooseRoute(brain, kart, track, random) {
    const fork = track.forks.find((f) => f.open && wrapDelta(f.from - kart.s, track.length) < 45 && wrapDelta(f.to - kart.s, track.length) > 0);
    if (!fork) { brain.route = null; return 0; }
    if (brain.route?.fork !== fork) {
      const sides = [-1, 1].filter((x) => (fork.lanes[x] === 'turbo') === brain.daring);
      const from = sides.length ? sides : [-1, 1];
      brain.route = { fork, side: from[Math.floor(random() * from.length)] };
    }
    // Once the routes have parted there is no changing your mind.
    const here = track.lane(kart.s, kart.lateral);
    return here && here.k > 0.15 ? here.side : brain.route.side;
  }

  return {
    reset(karts) {
      brains = new Map(karts.filter((k) => !k.isPlayer).map((k, i) =>
        [k.id, { ...PROFILES[i % PROFILES.length], offset: k.lateral, stuck: 0, itemWait: 0 }]));
    },

    /** Gentle rubber-banding keeps the pack close to the player. */
    speedScale(kart, game) {
      const gap = game.player.dist - kart.dist;
      return brains.get(kart.id).pace + clamp(gap / 900, -0.06, 0.08);
    },

    drive(kart, game, dt, random) {
      const brain = brains.get(kart.id);
      const { track } = game;
      if (kart.flight?.jet) {
        const gate = track.jet.gates[kart.flight.next];
        const target = gate ? gate.lateral + brain.lane * .43 : 0;
        const error = target - kart.lateral;
        return { ...NO_INPUT, throttle: 1, steer: clamp(error * .32, -1, 1),
          boost: brain.daring && Math.abs(error) < 2 && kart.boostMeter > .25 };
      }
      const toJump = wrapDelta(track.jump.lip - kart.s, track.length);
      const jumping = toJump > -2 && toJump < 120;

      let preferred = brain.lane;
      if (jumping) {
        const pad = track.boostPads.find((p) => {
          const d = wrapDelta(p.s - kart.s, track.length);
          return d > -p.length && d < 35;
        });
        preferred = pad ? track.padLateral(pad, game.time + Math.max(0, wrapDelta(pad.s - kart.s, track.length)) / Math.max(14, kart.speed)) : 0;
      } else if (track.isOpen(kart.s + 15)) preferred = 0;
      else if (brain.daring && track.cannon) {
        const d = wrapDelta(track.cannon.s - kart.s, track.length);
        if (d > 0 && d < 50 && track.cannonOpen(game.time + d / Math.max(14, kart.speed))) preferred = track.cannon.lateral;
      }
      let lane = preferred;
      if (!(jumping && toJump < 45)) {
        const best = chooseLane(kart, game, preferred);
        // Keep the exact target (pad or cannon mouth) when its lane is clear.
        lane = Math.abs(best - preferred) <= 1.3 ? preferred : best;
      }
      const look = 7 + Math.max(0, kart.speed) * 0.3;
      const side = chooseRoute(brain, kart, track, random);
      if (side) lane = side * 5.75;
      brain.offset += clamp(lane - brain.offset, -10 * dt, 10 * dt);
      // Inside a fork, follow the middle of the chosen route.
      const route = side ? track.lane(kart.s + look, side) : null;
      if (route) brain.offset = route.centre;
      const target = track.pointAt(kart.s + look, brain.offset);
      const approachingLoop = track.loop && kart.s + look > track.loop.from && kart.s < track.loop.to;
      const desired = approachingLoop ? Math.atan2(kart.lateral - brain.offset, look)
        : Math.atan2(target.x - kart.x, target.z - kart.z);
      const diff = wrapAngle(desired - kart.heading);
      // Total heading change ahead, so a left-right bend does not cancel itself out.
      const h = (d) => track.frame(kart.s + d).heading;
      const bend = Math.abs(wrapAngle(h(16) - h(4))) + Math.abs(wrapAngle(h(30) - h(16)));
      const careful = (track.surfaceAt(kart.s + 20) === 'ice' ? 4 : 0) + (track.isOpen(kart.s + 25) ? 8 : 0);
      const limit = Math.max(28, 57 - bend * 13 * brain.caution - careful);
      const tooFast = !jumping && kart.speed > limit;

      brain.stuck = Math.abs(kart.speed) < 2 && kart.spin <= 0 && !kart.falling && !kart.flight ? brain.stuck + dt : 0;
      if (brain.stuck > 2 || (kart.wrongWay && !kart.airborne)) {
        brain.stuck = 0;
        resetKart(kart, track);
      }

      let useItem = false;
      if (kart.item) {
        if (brain.itemWait <= 0) brain.itemWait = 1 + random() * 3;
        brain.itemWait -= dt;
        useItem = brain.itemWait <= 0;
        // Hold rockets until someone is in range ahead (or give up after a while).
        if (useItem && kart.item === 'rocket' && kart.position === 1) useItem = random() < 0.01;
      } else brain.itemWait = 0;

      return {
        ...NO_INPUT,
        throttle: tooFast ? 0 : 1,
        steer: clamp(-diff * 2.8, -1, 1),
        // Save the tank for the run-up, and light it once the fuel gate is in reach.
        boost: jumping ? toJump < 58 : bend < 0.15 && !careful && kart.boostMeter > 0.65,
        useItem,
      };
    },
  };
}
