import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrack } from '../src/game/track.js';
import { createGame } from '../src/game/game.js';
import { createGhostStore, ghostAt } from '../src/game/ghost.js';
import { NO_INPUT } from '../src/game/kart.js';
import { autoInput } from './drive.js';

const track = createTrack();
const DT = 1 / 60;
const memory = (data = new Map()) => () => ({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) });

function race(game, { delay = 0 } = {}) {
  game.start();
  while (game.state === 'countdown') game.step(NO_INPUT, DT);
  for (let i = 0; i < 60 * 600 && game.state === 'racing'; i++) game.step(i < delay * 60 ? NO_INPUT : autoInput(game), DT);
  assert.equal(game.state, 'finished');
  return game.player.finishTime;
}

test('the fastest finished race is kept, saved and replayed', () => {
  const data = new Map();
  const make = () => createGame(track, { seed: 7, opponents: 0, ghosts: createGhostStore(memory(data)) });
  const game = make();
  assert.equal(game.best, null);

  const slow = race(game, { delay: 5 });
  assert.deepEqual(game.record, { isNew: true, previous: null });
  const fast = race(game);
  assert.ok(fast < slow);
  assert.deepEqual(game.record, { isNew: true, previous: slow });
  race(game, { delay: 5 });
  assert.equal(game.record.isNew, false);
  assert.equal(game.best.time, fast);

  // A fresh page load finds the record, and on the same course the ghost matches the drive it came from.
  const again = make();
  assert.equal(again.best.time, fast);
  again.start();
  assert.ok(again.ghost);
  while (again.state === 'countdown') again.step(NO_INPUT, DT);
  let apart = 0;
  while (again.state === 'racing' && again.time < fast - 0.1) {
    again.step(autoInput(again), DT);
    if (Math.hypot(again.ghost.x - again.player.x, again.ghost.z - again.player.z) > 3) apart += 1;
  }
  // A respawn teleports the kart between two recorded frames, so allow those single instants.
  assert.ok(apart <= 6, `ghost strayed for ${apart} frames`);
  assert.equal(ghostAt(again.best, fast + 1, track.length), null);
});

test('quitting a race leaves the record alone', () => {
  const game = createGame(track, { seed: 7, opponents: 0 });
  game.start();
  for (let i = 0; i < 600; i++) game.step(autoInput(game), DT);
  game.toMenu();
  assert.equal(game.best, null);
  assert.equal(game.ghost, null);
});

test('the original Ring record and Velocity record can coexist', () => {
  const frames = [Array(9).fill(0), Array(9).fill(1)];
  const ringRun = { length: track.length, time: 121, frames };
  const velocityRun = { length: createTrack('velocity').length, time: 170, frames };
  const storage = memory(new Map([['skylarp.ghost.v1', JSON.stringify(ringRun)]]));
  const ring = createGhostStore(storage, 'ring');
  const velocity = createGhostStore(storage, 'velocity');
  assert.equal(velocity.load(ringRun.length), null);
  velocity.save(velocityRun);
  assert.deepEqual(ring.load(ringRun.length), ringRun);
  assert.deepEqual(velocity.load(velocityRun.length), velocityRun);
});

test('broken or blocked storage is ignored', () => {
  const broken = createGhostStore(() => { throw new Error('blocked'); });
  assert.equal(broken.load(track.length), null);
  assert.doesNotThrow(() => broken.save({}));
  for (const junk of ['nope', 'null', '{"time":1}', JSON.stringify({ length: track.length, time: 1, frames: [[0], [1]] })]) {
    assert.equal(createGhostStore(memory(new Map([['skylarp.ghost.v1', junk]]))).load(track.length), null);
  }
});
