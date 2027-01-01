import assert from 'node:assert/strict';
import test from 'node:test';
import { createTrack, COURSES } from '../src/game/track.js';
import { createGame } from '../src/game/game.js';
import { ghostAt, ghostFrame } from '../src/game/ghost.js';
import { NO_INPUT, placeKart } from '../src/game/kart.js';
import { autoInput } from './drive.js';

function flySector(track, steer) {
  const game = createGame(track, { seed: 7, opponents: 0 });
  game.start();
  const dt = 1 / 60;
  while (game.state === 'countdown') game.step(NO_INPUT, dt);
  const pilot = game.player, { from, to, gates } = track.jet;
  placeKart(pilot, track, from - 4);
  const events = [], frames = [];
  let previous = pilot.s;
  for (let i = 0; i < 60 * 20; i++) {
    game.step(steer ? autoInput(game) : { ...NO_INPUT, throttle: 1 }, dt);
    for (const e of game.events) if (e.kart === pilot) events.push(e.type);
    assert.ok(pilot.s >= previous);
    previous = pilot.s;
    if (pilot.flight?.jet) {
      assert.ok(Number.isFinite(pilot.heading + pilot.flight.pitch + pilot.x + pilot.y + pilot.z));
      if (pilot.flight.next === 3 && frames.length < 2) frames.push(ghostFrame(pilot, game.time));
    }
    if (events.includes('touchdown')) break;
  }
  assert.equal(events.filter(e => e === 'jet').length, 1);
  assert.equal(events.filter(e => e === 'touchdown').length, 1);
  assert.equal(events.filter(e => e === 'miss' || e === 'ring').length, gates.length);
  assert.equal(pilot.flight, null);
  assert.equal(pilot.airborne, false);
  assert.ok(Math.abs(pilot.s - to) < .001);
  assert.ok(Math.abs(pilot.lateral) < 1);
  const ghost = ghostAt({ frames, time: game.time }, frames[0][0], track.length, track);
  assert.ok(ghost.flight.jet && ghost.flight.progress > .42 && ghost.flight.progress < .57);
  return { rings: pilot.rings, time: game.time, speed: pilot.speed };
}

for (const id of Object.keys(COURSES)) {
  test(id + ' jet slalom rewards accurate piloting, then rejoins the road', () => {
    const track = createTrack(id);
    const guided = flySector(track, true);
    const straight = flySector(track, false);
    assert.equal(guided.rings, track.jet.gates.length);
    assert.ok(straight.rings < guided.rings);
    assert.ok(straight.time > guided.time && straight.speed < guided.speed);
  });
}
