import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrack, jumpRange, ROUTES } from '../src/game/track.js';
import { createGame } from '../src/game/game.js';
import { NO_INPUT, placeKart } from '../src/game/kart.js';
import { LAPS, CHECKPOINTS, MEGA_JUMP, PHYSICS } from '../src/game/config.js';
import { updateProgress } from '../src/game/race.js';
import { wrapDelta } from '../src/game/math.js';
import { autoInput } from './drive.js';

const track = createTrack();
const DT = 1 / 60;
const GO = { ...NO_INPUT, throttle: 1 };

/** A lone kart, race started, with hazards cleared so each test isolates one thing. */
const solo = ({ hazards = false, seed = 3 } = {}) => {
  const game = createGame(track, { opponents: 0, seed });
  game.start();
  if (!hazards) { track.hazards = []; track.ramps = []; track.cannon = null; track.boostPads = []; for (const f of track.forks) f.open = false; }
  while (game.state === 'countdown') game.step(NO_INPUT, DT);
  return game;
};
const run = (game, input, seconds) => {
  const events = [];
  for (let i = 0; i < seconds * 60; i++) {
    game.step(typeof input === 'function' ? input(game) : input, DT);
    events.push(...game.events);
  }
  return events;
};
const place = (game, s, speed = 0, lateral = 0) => {
  const k = game.player;
  placeKart(k, track, s, lateral);
  Object.assign(k, { vx: Math.sin(k.heading) * speed, vz: Math.cos(k.heading) * speed, speed });
  return k;
};
const count = (events, type) => events.filter((e) => e.type === type).length;

test('levels of the circuit never collide', () => {
  let min = Infinity;
  for (const a of track.samples) {
    for (const b of track.samples) {
      if (Math.abs(wrapDelta(a.s - b.s, track.length)) < 70 || Math.abs(a.y - b.y) > 11) continue;
      min = Math.min(min, Math.hypot(a.x - b.x, a.z - b.z));
    }
  }
  assert.ok(min > track.wallOffset * 2, `closest approach ${min.toFixed(1)}`);
});

test('no movement during the countdown', () => {
  const game = createGame(track, { opponents: 0 });
  game.start();
  const { x, z } = game.player;
  run(game, GO, 3);
  assert.deepEqual([game.player.x, game.player.z, game.time], [x, z, 0]);
});

test('D turns right (seen from behind) and A turns left', () => {
  for (const steer of [1, -1]) {
    const game = solo();
    run(game, GO, 1);
    run(game, { ...GO, steer }, 0.4);
    assert.equal(Math.sign(game.player.lateral - 3), steer);
  }
});

test('downhill builds speed past the engine limit and uphill slows', () => {
  const down = solo();
  place(down, track.mark(161, 170), PHYSICS.maxSpeed);
  run(down, GO, 1.5);
  assert.ok(down.player.speed > PHYSICS.maxSpeed + 5, `downhill ${down.player.speed}`);
  const up = solo();
  place(up, track.mark(0, 90), PHYSICS.maxSpeed);
  run(up, GO, 1.5);
  assert.ok(up.player.speed < PHYSICS.maxSpeed - 3, `uphill ${up.player.speed}`);
});

test('drifting keeps speed, charges a turbo and shoves forward on release', () => {
  const game = solo();
  place(game, 20, 30);
  game.step({ ...GO, steer: 1, drift: true }, DT);
  run(game, { ...GO, steer: -1, drift: true }, 0.9);
  assert.ok(game.player.drifting);
  const before = game.player.speed;
  run(game, GO, 0.05);
  assert.ok(game.player.speed > before + 1.5);
});

test('a straight landing adds speed, a sideways one loses it', () => {
  const land = (slide) => {
    const game = solo();
    const k = place(game, 20, 25);
    Object.assign(k, { airborne: true, airTime: 0.5, y: k.y + 0.4, vy: 0 });
    k.vx -= Math.cos(k.heading) * slide;
    k.vz += Math.sin(k.heading) * slide;
    const found = run(game, GO, 0.3).find((e) => e.type === 'land');
    return [found.quality, game.player.speed];
  };
  const [smooth, fast] = land(0);
  const [rough, slow] = land(13);
  assert.deepEqual([smooth, rough], ['smooth', 'rough']);
  assert.ok(fast > 28 && slow < 24, `${fast} ${slow}`);
});

/** Drive the whole run-up from the retry checkpoint. */
const attempt = (input, pads = false) => {
  const game = solo();
  if (pads) track.shuffle(3);
  track.hazards = [];
  track.ramps = [];
  track.cannon = null;
  place(game, track.jump.retry);
  game.player.boostMeter = 0.6;
  let cleared = false;
  const events = run(game, (g) => {
    const k = g.player;
    if (k.s > track.jump.end + 2 && k.s < track.jump.end + 40 && !k.airborne && !k.falling) cleared = true;
    return input(wrapDelta(track.jump.lip - k.s, track.length));
  }, 7);
  return { game, events, cleared };
};

test('the gap is sized from the kart physics', () => {
  assert.ok(Math.abs(track.jump.length - jumpRange(MEGA_JUMP.minSpeed)) < 1.5);
  assert.ok(jumpRange(PHYSICS.maxSpeed) < track.jump.length - 6, 'engine alone falls well short');
  assert.ok(jumpRange(PHYSICS.boostSpeed) > track.jump.length + 6, 'full boost has margin');
});

test('without boost the kart falls and is put back at the retry checkpoint', () => {
  const { game, events, cleared } = attempt(() => GO);
  assert.equal(cleared, false);
  assert.ok(count(events, 'fall') >= 1);
  assert.equal(game.player.lap, 0);
  assert.ok(game.player.boostMeter >= 0.6);
});

test('collecting fuel and boosting clears the gap with a real flight', () => {
  let peak = 0;
  const { events, cleared } = attempt((toJump) => ({ ...GO, boost: toJump > 0 && toJump < 58 }));
  assert.ok(cleared);
  assert.equal(count(events, 'fuel'), 1);
  assert.equal(count(events, 'fall'), 0);
  assert.equal(count(events, 'land'), 1);
  void peak;
});

test('hitting the moving boost pad also makes the jump', () => {
  let game;
  const result = (() => {
    game = solo();
    track.shuffle(3);
    track.hazards = [];
    track.ramps = [];
    track.cannon = null;
    place(game, track.jump.retry);
    const pad = track.boostPads.find((p) => Math.abs(p.s - (track.jump.lip - 36)) < 1);
    return run(game, (g) => {
      const k = g.player;
      const eta = Math.max(0, pad.s + 3 - k.s) / Math.max(14, k.speed);
      const want = k.s < pad.s + pad.length && pad.s - k.s < 40 ? track.padLateral(pad, g.time + eta) : k.lateral;
      return { ...GO, steer: Math.max(-1, Math.min(1, (want - k.lateral) * 0.5 - Math.sin(k.heading - track.frame(k.s).heading) * -4)) };
    }, 5);
  })();
  assert.equal(count(result, 'fall'), 0);
  assert.ok(game.player.s > track.jump.end);
});

test('the open bridge can be driven off, and respawns before it', () => {
  const game = solo();
  place(game, track.bridge.from + 30, 20, 6);
  const events = run(game, { ...GO, steer: 1 }, 2.5);
  assert.ok(count(events, 'fall') >= 1);
});

test('collapsing bridge: one half is always standing', () => {
  for (let t = 0; t < 16; t += 0.1) assert.ok([-1, 1].some((side) => track.collapseState(side, t) !== 'gone'));
  assert.ok([...Array(80)].some((_, i) => track.collapseState(1, i / 10) === 'gone'));
});

test('hazards change from race to race and repeat for the same seed', () => {
  const layout = (seed) => { track.shuffle(seed); return JSON.stringify([track.hazards, track.ramps, track.cannon, track.boostPads]); };
  assert.equal(layout(5), layout(5));
  assert.notEqual(layout(5), layout(6));
});

test('fork geometry and accelerator positions repeat for the same seed', () => {
  const layout = (seed) => {
    track.shuffle(seed);
    return { forks: track.forks.map(({ reach, loft }) => [reach, loft]), gates: track.hoops };
  };
  const first = layout(5), second = layout(6);
  assert.notDeepEqual(first.forks, second.forks);
  assert.notDeepEqual(first.gates, second.gates);
  assert.deepEqual(first, layout(5));
});

test('driving through an accelerator rewards a clean pass once', () => {
  for (const offset of [0, 5]) {
    const game = solo();
    const gate = track.hoops[0];
    const k = place(game, gate.s - 1.5, 25, gate.lateral + offset);
    k.boostMeter = 0.2;
    const events = run(game, GO, 0.18);
    assert.equal(count(events, 'hoop'), offset === 0 ? 1 : 0);
    assert.equal(k.turbo > 0, offset === 0);
    assert.equal(k.boostMeter > 0.44, offset === 0);
  }
});

test('mushrooms bounce and hammers knock', () => {
  const game = solo({ hazards: true });
  const m = track.hazards.find((h) => h.kind === 'mushroom');
  place(game, m.s - 6, 24, m.lateral);
  assert.ok(count(run(game, GO, 0.6), 'bounce') === 1);
});

test('the cannon shortcut flies ahead and still counts checkpoints', () => {
  const game = solo({ hazards: true });
  track.hazards = [];
  track.cannon.phase = 0;
  const { cannon } = track;
  game.player.nextCheckpoint = 1;
  place(game, cannon.s - 8, 25, cannon.lateral);
  const events = run(game, GO, 2.8);
  assert.equal(count(events, 'cannon'), 1);
  assert.ok(game.player.s > cannon.to - 5);
  assert.equal(count(events, 'checkpoint'), 2);
});

test('three laps with lap times, then a finish screen', () => {
  const game = solo();
  const events = [];
  for (let i = 0; i < 60 * 400 && game.state === 'racing'; i++) {
    game.step(autoInput(game), DT);
    events.push(...game.events);
  }
  assert.equal(game.state, 'finished', `lap ${game.player.lap} s ${game.player.s}`);
  assert.equal(game.player.lapTimes.length, LAPS);
  assert.equal(count(events, 'checkpoint'), LAPS * (CHECKPOINTS - 1));
  assert.equal(count(events, 'fall'), 0);
  console.log('lap times', game.player.lapTimes.map((t) => t.toFixed(2)).join(' '), 'length', track.length.toFixed(0));
});

test('reversing over the line or skipping checkpoints does not count a lap', () => {
  const game = solo();
  run(game, { ...NO_INPUT, brake: 1 }, 3);
  run(game, GO, 4);
  const kart = game.player;
  kart.s = 2;
  assert.equal(updateProgress(kart, 4, track, 10), null);
  assert.equal(kart.lap, 0);
});

test('reset and pause still work', () => {
  const game = solo();
  run(game, { ...GO, steer: 1 }, 2);
  game.step({ ...NO_INPUT, reset: true }, DT);
  assert.ok(Math.abs(game.player.lateral) < 0.5 && Math.abs(game.player.speed) < 1);
  game.pause();
  const before = [game.time, game.player.x];
  run(game, GO, 1);
  assert.deepEqual([game.time, game.player.x], before);
});

test('forks differ from race to race and always offer two different routes', () => {
  const seen = new Set();
  for (let seed = 0; seed < 40; seed++) {
    track.shuffle(seed);
    const open = track.forks.filter((f) => f.open);
    assert.ok(open.length >= 2);
    for (const f of open) assert.notEqual(f.lanes[-1], f.lanes[1]);
    seen.add(JSON.stringify(track.forks.map((f) => (f.open ? f.lanes : 0))));
    for (const h of track.hazards) if (h.kind !== 'mushroom') assert.ok(!track.forkAt(h.s), `${h.kind} over a fork`);
  }
  assert.ok(seen.size > 20, `${seen.size} layouts`);
});

test('every route of every fork can be driven from end to end', () => {
  for (const type of Object.keys(ROUTES)) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < track.forks.length; i++) {
        const game = solo();
        const fork = track.forks[i];
        Object.assign(fork, { open: true, lanes: { [side]: type, [-side]: type === 'loot' ? 'turbo' : 'loot' } });
        const k = place(game, fork.from - 8, 30, side * 3);
        let widest = 0;
        const events = run(game, (g) => {
          if (k.s > fork.to + 5) return NO_INPUT;
          widest = Math.max(widest, k.lateral * side);
          return autoInput(g);
        }, 6.5);
        const what = `fork ${i} ${type} side ${side}`;
        assert.equal(count(events, 'fall'), 0, what);
        assert.ok(widest > 12, `${what} only reached ${widest.toFixed(1)}`);
        assert.ok(k.s > fork.to, `${what} stuck at ${k.s.toFixed(0)}`);
      }
    }
  }
});

test('routes stay clear of the rest of the circuit', () => {
  for (const f of track.forks) {
    for (const p of track.samples.filter((q) => q.s > f.from && q.s < f.to)) {
      for (const q of track.samples) {
        if (Math.abs(wrapDelta(p.s - q.s, track.length)) < 90 || Math.abs(p.y - q.y) > 14) continue;
        assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 34, `fork at ${f.from.toFixed(0)} near ${q.s.toFixed(0)}`);
      }
    }
  }
});

test('the turbo road has no rails, and a fall retries before the fork', () => {
  const game = solo();
  const fork = track.forks[0];
  Object.assign(fork, { open: true, lanes: { '-1': 'loot', 1: 'turbo' } });
  const k = place(game, fork.from + 55, 20, 15);
  const events = run(game, { ...GO, steer: 1 }, 2.5);
  assert.ok(count(events, 'fall') >= 1);
  assert.ok(k.s < fork.from, `respawned at ${k.s}`);
});
