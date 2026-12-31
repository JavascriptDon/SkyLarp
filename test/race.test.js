import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrack } from '../src/game/track.js';
import { createGame } from '../src/game/game.js';
import { createAI } from '../src/game/ai.js';
import { createItems } from '../src/game/items.js';
import { NO_INPUT } from '../src/game/kart.js';
import { LAPS } from '../src/game/config.js';
import { autoInput } from './drive.js';

const track = createTrack();
const DT = 1 / 60;
const start = (seed = 7) => {
  const game = createGame(track, { seed, controller: createAI(), items: createItems() });
  game.start();
  while (game.state === 'countdown') game.step(NO_INPUT, DT);
  return game;
};

test('five AI racers complete laps while the player races, using items', () => {
  for (const seed of [1, 7, 42]) {
    const game = start(seed);
    const count = {};
    const trouble = {};
    for (let i = 0; i < 60 * 420 && game.state === 'racing'; i++) {
      game.step({ ...autoInput(game), useItem: i % 90 === 0 }, DT);
      for (const e of game.events) {
        count[e.type] = (count[e.type] ?? 0) + 1;
        if (!e.kart?.isPlayer && (e.type === 'fall' || e.type === 'reset')) trouble[e.kart.name] = (trouble[e.kart.name] ?? 0) + 1;
      }
      for (const k of game.karts) assert.ok(Number.isFinite(k.x + k.z + k.y), 'finite positions');
    }
    assert.equal(game.state, 'finished');
    assert.equal(game.results.length, 6);
    assert.deepEqual(game.results.map((r) => r.position), [1, 2, 3, 4, 5, 6]);
    for (const k of game.karts) assert.ok(k.lap >= LAPS - 1, `${k.name} only reached lap ${k.lap}`);
    console.log('AI falls', JSON.stringify(trouble), 'player falls', count.fall ?? 0);
    for (const type of ['pickup', 'use', 'hit']) assert.ok(count[type] > 0, type);
    console.log(seed, 'place', game.player.position, game.results.map((r) => `${r.name}:${r.time.toFixed(1)}`).join(' '), JSON.stringify(count));
  }
});

test('a shield absorbs one hit and a trap spins an unshielded kart', () => {
  const game = start();
  const kart = game.player;
  const items = createItems();
  const drop = () => game.items.traps.push({ id: 99, owner: 1, s: kart.s, lateral: kart.lateral, life: 5, age: 2 });
  kart.item = 'shield';
  items.use(game, kart);
  drop();
  items.update(game, DT, Math.random);
  assert.deepEqual([kart.spin, kart.shield], [0, 0]);
  drop();
  items.update(game, DT, Math.random);
  assert.ok(kart.spin > 0);
});

test('restart clears the previous race', () => {
  const game = start();
  for (let i = 0; i < 600; i++) game.step(autoInput(game), DT);
  game.start();
  assert.equal(game.state, 'countdown');
  assert.equal(game.time, 0);
  assert.equal(game.items.projectiles.length + game.items.traps.length, 0);
  assert.ok(game.karts.every((k) => k.lap === 0 && k.speed === 0 && !k.item));
});

test('Velocity keeps its opening straight clear and races three laps with five opponents', () => {
  const velocity = createTrack('velocity');
  assert.ok(velocity.length > track.length);
  assert.ok(velocity.forks[0].from >= 250);
  for (let s = 0; s <= 250; s += 5) assert.ok(Math.abs(velocity.frame(s).x) < 0.1);
  const game = createGame(velocity, { seed: 7, controller: createAI(), items: createItems() });
  game.start();
  for (let i = 0; i < 60 * 420 && game.state !== 'finished'; i++) game.step(autoInput(game), DT);
  assert.equal(game.player.lapTimes.length, LAPS);
  assert.equal(game.results.length, 6);
  assert.ok(game.karts.every(k => k.lap >= LAPS - 1));
  game.start();
  assert.equal(game.track.id, 'velocity');
  assert.equal(game.state, 'countdown');
});
