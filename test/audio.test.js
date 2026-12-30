import test from 'node:test';
import assert from 'node:assert/strict';
import { createSfx, SOUNDS } from '../src/audio/sfx.js';
import { createRaceAudio, soundFor } from '../src/audio/race-audio.js';
import { createTrack } from '../src/game/track.js';
import { createGame } from '../src/game/game.js';
import { createItems, ITEM_TYPES } from '../src/game/items.js';
import { NO_INPUT } from '../src/game/kart.js';

/** Just enough of Web Audio to count what was started and stopped. */
function fakeAudio() {
  const log = { contexts: [], started: 0 };
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime(v) { assert.ok(v > 0, 'ramps need positive targets'); } });
  const node = (extra = {}) => ({ connect() {}, disconnect() {}, ...extra });
  const source = () => node({ frequency: param(), start: () => { log.started++; }, stop() {} });
  class AudioContext {
    currentTime = 0;
    sampleRate = 8000;
    state = 'suspended';
    destination = node();
    constructor() { log.contexts.push(this); }
    resume() { this.state = 'running'; }
    suspend() { this.state = 'suspended'; }
    close() { this.state = 'closed'; }
    createGain() { return node({ gain: param() }); }
    createOscillator() { return source(); }
    createBufferSource() { return source(); }
    createBiquadFilter() { return node({ frequency: param(), Q: param() }); }
    createDynamicsCompressor() { return node({ threshold: param(), knee: param(), ratio: param(), attack: param() }); }
    createBuffer(_, length) { return { getChannelData: () => new Float32Array(length) }; }
  }
  const memory = new Map();
  const storage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
  return { log, AudioContext, storage };
}

const player = { lap: 1 };
const on = (type, more = {}) => soundFor({ type, kart: player, ...more }, player);

test('every race event that should be heard maps to a real sound', () => {
  const names = [
    ...['count', 'go', 'pickup', 'fuel', 'bounce', 'cannon', 'finish', 'wall', 'hit', 'blocked', 'fall', 'reset', 'lap'].map((t) => on(t)),
    ...ITEM_TYPES.map((item) => on('use', { item })),
    ...['smooth', 'ok', 'rough'].map((quality) => on('land', { quality })),
    ...[1, 2].map((level) => on('boost', { level })),
  ];
  for (const name of names) assert.ok(SOUNDS[name], String(name));
  assert.equal(new Set(ITEM_TYPES.map((item) => on('use', { item }))).size, ITEM_TYPES.length);
  assert.equal(soundFor({ type: 'lap', kart: player }, Object.assign(player, { lap: 2 })), 'finalLap');
});

test('rivals are not heard', () => {
  assert.equal(soundFor({ type: 'pickup', kart: {} }, player), null);
});

test('silent until a user action, then every recipe plays', () => {
  const { log, AudioContext, storage } = fakeAudio();
  const sfx = createSfx({ AudioContext, storage });
  assert.equal(sfx.play('pickup'), false);
  assert.equal(log.contexts.length, 0);
  sfx.unlock();
  assert.equal(log.contexts[0].state, 'running');
  for (const name of Object.keys(SOUNDS)) {
    log.contexts[0].currentTime += 5;
    assert.equal(sfx.play(name), true, name);
  }
  assert.ok(log.started > Object.keys(SOUNDS).length);
});

test('rapid repeats are dropped', () => {
  const { log, AudioContext, storage } = fakeAudio();
  const sfx = createSfx({ AudioContext, storage });
  sfx.unlock();
  assert.equal(sfx.play('wall'), true);
  assert.equal(sfx.play('wall'), false);
  log.contexts[0].currentTime = 0.4;
  assert.equal(sfx.play('wall'), true);
});

test('muting is remembered and pausing suspends the sound', () => {
  const { log, AudioContext, storage } = fakeAudio();
  const sfx = createSfx({ AudioContext, storage });
  sfx.unlock();
  sfx.setMuted(true);
  assert.equal(sfx.play('go'), false);
  assert.equal(createSfx({ AudioContext, storage }).muted, true);
  sfx.setMuted(false);
  sfx.setPaused(true);
  assert.equal(log.contexts[0].state, 'suspended');
  assert.equal(sfx.play('go'), false);
  sfx.setPaused(false);
  assert.equal(log.contexts[0].state, 'running');
  assert.equal(sfx.play('go'), true);
});

test('a real race is heard: countdown, go, boost, turbo ready; pause and restart behave', () => {
  const track = createTrack();
  const game = createGame(track, { seed: 4, opponents: 0, items: createItems() });
  const heard = [];
  let stops = 0;
  let paused = false;
  let tune;
  const audio = createRaceAudio({ muted: false, play: (n) => heard.push(n), stop: () => { stops++; }, music: (m) => { tune = m; }, setPaused: (p) => { paused = p; }, unlock() {}, dispose() {} });
  const drive = (input, seconds) => {
    for (let i = 0; i < seconds * 60; i++) { game.step(input, 1 / 60); audio.update(game); }
  };
  game.start();
  drive(NO_INPUT, 3.6);
  assert.deepEqual(heard, ['count', 'count', 'count', 'go']);
  assert.equal(tune, 'race');
  game.player.lap = 2;
  drive(NO_INPUT, 0.1);
  assert.equal(tune, 'final');
  game.player.lap = 0;
  drive({ ...NO_INPUT, throttle: 1 }, 1);
  drive({ ...NO_INPUT, throttle: 1, boost: true }, 0.3);
  assert.equal(heard.filter((n) => n === 'boost').length, 1);
  drive({ ...NO_INPUT, throttle: 1, steer: 1, drift: true }, 1);
  drive({ ...NO_INPUT, throttle: 1 }, 0.1);
  assert.ok(heard.includes('turboReady1'), heard.join());
  assert.ok(heard.includes('turbo1'), heard.join());

  game.pause();
  const before = heard.length;
  drive(NO_INPUT, 0.5);
  assert.equal(paused, true);
  assert.equal(heard.length, before);
  const stopped = stops;
  game.start();
  audio.update(game);
  assert.equal(stops, stopped + 1);
  assert.equal(paused, false);
  assert.equal(tune, null, 'countdown has no music');
  audio.setHidden(true);
  assert.equal(paused, true);
});

test('music keeps playing, goes quiet when muted or paused, and speeds up on the last lap', () => {
  const { log, AudioContext, storage } = fakeAudio();
  const sfx = createSfx({ AudioContext, storage });
  sfx.music('race');
  assert.equal(log.started, 0, 'nothing before a user action');
  sfx.unlock();
  const notesIn = (mode, seconds) => {
    sfx.stop();
    const before = log.started;
    for (let i = 0; i < seconds * 60; i++) { log.contexts[0].currentTime += 1 / 60; sfx.music(mode); }
    return log.started - before;
  };
  const race = notesIn('race', 8);
  assert.ok(race > 100, `${race}`);
  assert.ok(notesIn('menu', 8) < race, 'the menu tune is calmer');
  assert.ok(notesIn('final', 8) > race);
  assert.equal(notesIn(null, 1), 0);
  sfx.setPaused(true);
  assert.equal(notesIn('race', 1), 0);
  sfx.setPaused(false);
  sfx.setMuted(true);
  assert.equal(notesIn('race', 1), 0);
});

test('a long stall does not dump the missed notes at once', () => {
  const { log, AudioContext, storage } = fakeAudio();
  const sfx = createSfx({ AudioContext, storage });
  sfx.unlock();
  sfx.music('race');
  const before = log.started;
  log.contexts[0].currentTime = 60;
  sfx.music('race');
  assert.ok(log.started - before < 30);
});
