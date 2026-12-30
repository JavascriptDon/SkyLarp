import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrack } from '../src/game/track.js';
import { createGame } from '../src/game/game.js';
import { collideHazards, createKart, placeKart, updateKart, NO_INPUT } from '../src/game/kart.js';
import { updateProgress } from '../src/game/race.js';
import { CHECKPOINTS, LAPS, RACERS } from '../src/game/config.js';
import { wrapDelta } from '../src/game/math.js';
import { autoInput } from './drive.js';

const track = createTrack();
const DT = 1 / 60;

/** A kart about to drive into the lucky mushroom. */
function atMushroom(golden, offset = 0, speed = 25) {
  const h = track.lucky;
  const kart = createKart(track, 0, RACERS[0], 0, 0);
  placeKart(kart, track, h.s - 2, h.lateral + offset);
  kart.vx = Math.sin(kart.heading) * speed;
  kart.vz = Math.cos(kart.heading) * speed;
  track.golden = golden;
  return kart;
}

test('every race has the mushroom, with at least one golden lap and a mix of luck', () => {
  let golden = 0;
  for (let seed = 0; seed < 400; seed++) {
    track.shuffle(seed);
    assert.ok(track.lucky, `seed ${seed}`);
    assert.equal(track.luck.length, LAPS);
    assert.ok(track.luck.includes(true));
    golden += track.luck.filter(Boolean).length;
    // Nothing waits where the leap comes down.
    for (const h of track.hazards) assert.ok((h.s + (h.run ?? 0) < track.leapTo - 8) || h.s > track.leapTo + 35, `seed ${seed} ${h.kind}`);
    for (const r of track.ramps) assert.ok(r.start + r.length < track.leapTo - 8 || r.start > track.leapTo + 35);
    for (let d = -2; d < 30; d++) assert.ok(track.hasDeck(track.leapTo + d, 0));
  }
  const share = golden / (400 * LAPS);
  assert.ok(share > 0.45 && share < 0.65, `${share}`);
  const first = [...track.luck];
  track.shuffle(399);
  assert.deepEqual(track.luck, first, 'the same seed rolls the same luck');
});

test('a golden hit leaps the bridge and keeps every checkpoint', () => {
  track.shuffle(1);
  const kart = atMushroom(true);
  kart.nextCheckpoint = track.checkpoints.filter((c) => c < kart.s).length;
  const before = kart.nextCheckpoint;
  assert.ok(before < CHECKPOINTS);
  assert.ok(collideHazards([kart], track).some((e) => e.type === 'leap'));
  let top = 0;
  let landed;
  for (let i = 0; i < 600 && !landed; i++) {
    const result = updateKart(kart, NO_INPUT, DT, track);
    updateProgress(kart, result.travelled, track, i * DT);
    top = Math.max(top, kart.y - track.frame(kart.s).y);
    landed = result.leapt && result.landed;
  }
  assert.equal(landed, 'smooth');
  assert.ok(top > 20, `${top}`);
  assert.ok(kart.s > track.bridge.to + 20 && Math.abs(wrapDelta(kart.s - track.leapTo, track.length)) < 1);
  const passed = track.checkpoints.filter((c) => c < kart.s).length;
  assert.equal(kart.nextCheckpoint, passed);
  assert.ok(passed >= before + 2);
  // It drives on normally afterwards.
  for (let i = 0; i < 60; i++) updateKart(kart, { ...NO_INPUT, throttle: 1 }, DT, track);
  assert.ok(!kart.airborne && !kart.falling);
});

test('a plain mushroom only bounces, and a miss or a wrong-way hit does not leap', () => {
  track.shuffle(1);
  const plain = atMushroom(false);
  assert.deepEqual(collideHazards([plain], track).map((e) => e.type), ['bounce']);
  assert.equal(plain.flight, null);
  const miss = atMushroom(true, 6);
  assert.deepEqual(collideHazards([miss], track), []);
  const backwards = atMushroom(true, 0, -10);
  assert.ok(!collideHazards([backwards], track).some((e) => e.type === 'leap'));
});

test('in a real race the player is warned, can leap, and laps still count', () => {
  const game = createGame(track, { seed: 3, opponents: 0 });
  game.start();
  while (game.state === 'countdown') game.step(NO_INPUT, DT);
  const seen = { golden: 0, leap: 0 };
  for (let i = 0; i < 60 * 600 && game.state === 'racing'; i++) {
    const input = autoInput(game);
    const { player } = game;
    const ahead = wrapDelta(track.lucky.s - player.s, track.length);
    // Steer at the mushroom whenever it is golden.
    if (track.golden && ahead > 0 && ahead < 45 && !player.flight) {
      const p = track.pointAt(track.lucky.s, track.lucky.lateral);
      const turn = Math.atan2(Math.sin(Math.atan2(p.x - player.x, p.z - player.z) - player.heading), Math.cos(Math.atan2(p.x - player.x, p.z - player.z) - player.heading));
      input.steer = Math.abs(turn) < 0.04 ? 0 : -Math.sign(turn);
    }
    game.step(input, DT);
    for (const e of game.events) if (e.type in seen) seen[e.type]++;
  }
  assert.equal(game.state, 'finished');
  assert.equal(game.player.lap, LAPS);
  const lucky = track.luck.filter(Boolean).length;
  assert.equal(seen.golden, lucky);
  assert.equal(seen.leap, lucky);
});
