import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, NoColorSpace, RepeatWrapping, SRGBColorSpace, Vector3 } from 'three';
import { createGame } from '../src/game/game.js';
import { COURSES, createTrack } from '../src/game/track.js';
import { runningSurface } from '../src/render/deck.js';
import { createCircuit } from '../src/render/circuit.js';
import { createCameraRig } from '../src/render/view.js';

test('the deck packs linear occlusion, roughness and metalness alongside unit normals', () => {
  const deck = runningSurface();
  assert.equal(deck.map.colorSpace, SRGBColorSpace);
  assert.equal(deck.aoMap, deck.roughnessMap);
  assert.equal(deck.aoMap, deck.metalnessMap);
  for (const map of [deck.aoMap, deck.normalMap]) {
    assert.equal(map.colorSpace, NoColorSpace);
    assert.equal(map.wrapS, RepeatWrapping);
    assert.equal(map.wrapT, RepeatWrapping);
  }
  const { data } = deck.normalMap.image;
  const channels = [new Set(), new Set(), new Set()];
  for (let i = 0; i < data.length; i += 4 * 97) {
    const len = Math.hypot(data[i] - 127.5, data[i + 1] - 127.5, data[i + 2] - 127.5);
    assert.ok(Math.abs(len - 127.5) < 2);
    channels.forEach((values, c) => values.add(deck.aoMap.image.data[i + c]));
  }
  assert.ok(channels.every(values => values.size >= 3));
});

test('Kepler Loop flyovers stay out of the menu and return for countdown', t => {
  // Only the mesh bounds matter here. Skip drawing the canvas textures.
  const context = new Proxy({}, { get: () => () => context });
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  t.after(() => { delete globalThis.document; });
  const game = createGame(createTrack('loop'), { seed: 42 });
  const circuit = createCircuit(game.track);
  function visibleBounds() {
    circuit.update(game);
    const bounds = new Box3();
    circuit.group.traverseVisible(o => { if (o.isMesh) bounds.expandByObject(o); });
    return bounds;
  }
  const grid = visibleBounds();
  assert.ok(grid.containsPoint(new Vector3(game.player.x, 0, game.player.z)));
  assert.ok(grid.max.y < 2);
  game.start();
  assert.ok(visibleBounds().max.y >= 48);
  game.toMenu();
  assert.ok(visibleBounds().equals(grid));
});

test('the grid portrait leaves room for controls and resets the lens when racing', () => {
  for (const id of Object.keys(COURSES)) {
    const track = createTrack(id);
    const game = createGame(track, { seed: 42 });
    const rig = createCameraRig(track);
    const { camera } = rig;
    const { x, y, z } = game.player;
    for (const size of [{ w: 390, h: 844 }, { w: 1280, h: 720 }, { w: 1820, h: 900 }]) {
      rig.update(game, game.player, .016, size);
      camera.updateMatrixWorld();
      const center = new Vector3(x, y + 1, z).project(camera);
      assert.ok(Math.abs(center.z) < 1);
      if (size.w < size.h) assert.ok(center.y > .3 && Math.abs(center.x) < .1);
      else assert.ok(center.x > .3 && Math.abs(center.y) < .1);
    }
    game.start();
    rig.update(game, game.player, .016, { w: 1280, h: 720 });
    assert.equal(camera.view.enabled, false);
    assert.ok(camera.far > 1000);
  }
});
