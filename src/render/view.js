import * as THREE from 'three';
import { createCircuit } from './circuit.js';
import { createEffects, createItems } from './effects.js';
import { createHazards } from './hazards.js';
import { createGhostKart, createKarts } from './karts.js';
import { createScenery } from './scenery.js';
import { createSky } from './sky.js';
import { angleDelta, clamp, clock, damp, lerp, smooth } from './util.js';

/** Everything visible except the renderer, so it can also be built headless. */
export function createWorld(track, renderer = null) {
  const scene = new THREE.Scene();
  const sky = createSky(scene, renderer);
  const circuit = createCircuit(track);
  const scenery = createScenery(track);
  const karts = createKarts(track);
  const ghost = createGhostKart(track);
  const hazards = createHazards(track);
  const effects = createEffects();
  const items = createItems(track);
  scene.add(hazards.group, circuit.group, scenery.group, karts.group, ghost.group, items.group, effects.group);
  return { scene, sky, circuit, scenery, hazards, karts, ghost, effects, items };
}

// Menu line-up: the player's kart leads an arrowhead just behind the start line.
const SHOWCASE = [[-9, 0.2], [-12.6, -3.1], [-12.9, 3.3], [-16.4, -5], [-16.8, 5.2], [-17, 0.4]];
const CUTS = [16, 12, 12];

export function createCameraRig(track) {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 2600);
  const look = new THREE.Vector3();
  let heading = 0;
  let height = 0;
  let fov = 62;
  let distance = 7.4;
  let intro = 1;
  let orbit = 0;
  let menuTime = 0;
  let shake = 0;
  let air = 0;
  let soar = 0;			   
  let last = { x: 0, z: 0, state: '' };

  function menu(dt, size) {
    menuTime += dt;
    let t = menuTime % CUTS.reduce((a, b) => a + b);
    let shot = 0;
    while (t > CUTS[shot]) t -= CUTS[shot++];
    const k = t / CUTS[shot];
    const portrait = size.w < size.h;
    if (shot === 0) {
      // Low three-quarter view of the grid with the lake and snowy peaks behind.
      const p = track.pointAt(SHOWCASE[0][0], SHOWCASE[0][1]);
      const a = p.heading + lerp(0.62, 0.3, k);
      const r = portrait ? 8.6 : lerp(5.7, 6.4, k);
      camera.position.set(p.x + Math.sin(a) * r, p.y + lerp(1.25, 1.75, k), p.z + Math.cos(a) * r);
      look.set(p.x, p.y + (portrait ? 0.9 : 1.15), p.z);
      fov = portrait ? 62 : 50;
    } else if (shot === 1) {
      const s = lerp(250, 420, k);
      const a = track.pointAt(s, -5);
      const b = track.pointAt(s + 48, 0);
      camera.position.set(a.x, a.y + 15, a.z);
      look.set(b.x, b.y + 5, b.z);
      fov = portrait ? 72 : 58;
    } else {
      const a = lerp(2.5, 3.4, k);
      camera.position.set(20 + Math.sin(a) * 340, 170, 10 + Math.cos(a) * 340);
      look.set(20, 10, 10);
      fov = portrait ? 74 : 54;
    }
    camera.lookAt(look);
  }

  function chase(kart, game, dt, size) {
    const teleported = Math.hypot(kart.x - last.x, kart.z - last.z) > 12;
    if (last.state === 'menu' || (game.state === 'countdown' && (last.state !== 'countdown' && last.state !== 'paused'))) {
      heading = kart.heading; height = kart.y; intro = 0; distance = 7.4;
    } else if (teleported) { heading = kart.heading; height = kart.y; }
    intro = Math.min(1, intro + dt / 2.3);

    heading += angleDelta(heading, kart.heading) * (1 - Math.exp(-(kart.drifting ? 4.2 : 6.5) * dt));
    const deckY = track.frame(kart.s).y + track.liftAt(kart.s, kart.lateral);
    // Watch a falling kart from the edge instead of diving after it.
    height = damp(height, Math.max(kart.y, deckY - 1), kart.airborne ? 6 : 12, dt);
    const fast = kart.boosting || kart.turbo > 0;
    const pace = clamp(kart.speed / 32, 0, 1.6);
    // Long flights swing the camera out to the side for the drama shot.
    air = damp(air, kart.flight || (kart.airborne && kart.airTime > 0.18) ? 1 : 0, 4, dt);
    distance = damp(distance, 6.7 + pace * 0.75 + (fast ? 0.9 : 0), 4, dt);
    // The golden leap pulls further back, to show the bridge passing underneath.
    soar = damp(soar, kart.flight?.golden ? 1 : 0, 4, dt);									  
    const portrait = clamp(1.25 - size.w / size.h, 0, 0.8);
    fov = damp(fov, 60 + pace * 8 + (fast ? 9 : 0) + air * 8 + portrait * 14 + soar * 9, 5, dt);

    const e = smooth(0, 1, intro);
    const swing = (1 - e) * 2.5;
    const angle = heading + Math.PI - swing + air * 0.55;
    const r = lerp(5.6, distance + portrait * 2 + air * 3 + soar * 4, e);
    const x = kart.x + Math.sin(angle) * r;
    const z = kart.z + Math.cos(angle) * r;
    let y = height + lerp(1.5, 3.15, e) + air * 1.6 + soar * 2.5;
    // Stay above the road behind, which may be higher than the kart on the plunges.
    if (!kart.airborne && !kart.falling) y = Math.max(y, track.frame(kart.s - r).y + track.rampHeight(kart.s - r, kart.lateral) + 1.6);

    const bumps = { wall: 0.3, hit: 0.5, land: 0.45, bounce: 0.35, cannon: 0.8, leap: 0.8, fall: 0.4, boost: 0.18 };
    for (const event of game.events) if (event.kart === kart && bumps[event.type]) shake = Math.max(shake, bumps[event.type]);
    shake = damp(shake, 0, 6, dt);
    const t = clock.value;
    const rumble = shake + Math.max(0, kart.speed - 36) * 0.006;
    camera.position.set(x + Math.sin(t * 53) * rumble * 0.5, y + Math.sin(t * 61) * rumble * 0.5, z);
    const ahead = lerp(0, 5.5, e);
    look.set(kart.x + Math.sin(heading) * ahead, lerp(height, kart.y, 0.7) + lerp(0.9, 1.35, e), kart.z + Math.cos(heading) * ahead);
    camera.lookAt(look);
  }

  function celebrate(kart, dt, size) {
    orbit += dt * 0.28;
    const a = kart.heading + 0.5 + orbit;
    const r = size.w < size.h ? 9 : 7;
    const x = kart.x + Math.sin(a) * r;
    const z = kart.z + Math.cos(a) * r;
    const k = 1 - Math.exp(-3 * dt);
    camera.position.lerp(look.set(x, kart.y + 2.4, z), last.state === 'finished' ? k : k * 0.5);
    look.set(kart.x, kart.y + 1.1, kart.z);
    camera.lookAt(look);
    fov = damp(fov, 56, 3, dt);
  }

  return {
    camera,
    update(game, kart, dt, size) {
      if (game.state === 'menu') {
        if (last.state !== 'menu') menuTime = 0;
        menu(dt, size);
        // Slide the picture right of the menu column on wide screens.
        if (size.w > size.h && size.w > 860) camera.setViewOffset(size.w, size.h, -size.w * 0.2, 0, size.w, size.h);
        else camera.setViewOffset(size.w, size.h, 0, size.w < size.h ? size.h * 0.02 : 0, size.w, size.h);
      } else {
        if (camera.view?.enabled) camera.clearViewOffset();
        if (game.state === 'finished') celebrate(kart, dt, size);
        else { orbit = 0; chase(kart, game, game.state === 'paused' ? 0 : dt, size); }
      }
      last = { x: kart.x, z: kart.z, state: game.state };
      camera.fov = fov;
      camera.updateProjectionMatrix();
    },
  };
}

export function createView(canvas, track) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch {
    const note = document.createElement('p');
    note.className = 'webgl-missing';
    note.setAttribute('role', 'alert');
    note.textContent = 'The 3D view could not start. Turn on hardware acceleration in your browser settings, then reload this page.';
    document.body.append(note);
    return { update() {}, resize() {}, dispose() { note.remove(); } };
  }
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const world = createWorld(track, renderer);
  const rig = createCameraRig(track);
  const size = { w: 1, h: 1 };
  const focus = new THREE.Vector3();
  const maxRatio = Math.min(window.devicePixelRatio || 1, 1.75);
  let ratio = maxRatio;
  let slow = 0;
  let frames = 0;
  let previous = '';
  let seed = null;

  function resize() {
    size.w = Math.max(1, canvas.clientWidth || window.innerWidth);
    size.h = Math.max(1, canvas.clientHeight || window.innerHeight);
    renderer.setPixelRatio(ratio);
    renderer.setSize(size.w, size.h, false);
    rig.camera.aspect = size.w / size.h;
    rig.camera.updateProjectionMatrix();
  }
  resize();

  /** Lowers the resolution a notch when the device cannot keep up. */
  function adapt(dt) {
    slow += dt;
    if (++frames < 90) return;
    const average = slow / frames;
    slow = frames = 0;
    if (average > 1 / 42 && ratio > 0.75) { ratio = Math.max(0.75, ratio * 0.82); resize(); }
  }

  return {
    update(game, dt) {
      const paused = game.state === 'paused';
      if (!paused) clock.value += dt;
      // Keep the attract-mode hazards moving.
      if (game.state === 'menu') track.time = clock.value;
      if (seed !== game.seed) { seed = game.seed; world.scenery.shuffle(seed % 1000); }
      let karts = game.karts;
      if (game.state === 'menu') {
        karts = karts.map((k, i) => {
          const [s, l] = SHOWCASE[i % SHOWCASE.length];
          const p = track.pointAt(s, l);
          return { ...k, ...p, s: s + track.length, lateral: l, speed: 0, steer: Math.sin(clock.value * 0.7 + i * 1.8) * 0.6 };
        });
      }
      const player = karts[0];
      if (previous !== game.state && (game.state === 'menu' || (game.state === 'countdown' && previous !== 'paused'))) world.effects.clear();
      previous = game.state;

      const still = paused ? 0 : dt;
      world.karts.update(karts, still, game.state === 'racing');
      world.ghost.update(game.ghost, player, still);
      world.items.update(game.items, still);
      world.effects.update(game, world.karts.models, still);
      world.circuit.update(game);
      world.hazards.update(game);
      world.scenery.update(clock.value);
      rig.update(game, player, dt, size);

      const { camera } = rig;
      focus.set(player.x + Math.sin(player.heading) * 22, player.y, player.z + Math.cos(player.heading) * 22);
      if (game.state === 'menu') focus.set(player.x - 8, player.y, player.z - 6);
      world.sky.update(focus, camera);
      world.effects.setScale((size.h * ratio * 0.5) / Math.tan((camera.fov * Math.PI) / 360));
      renderer.render(world.scene, camera);
      adapt(dt);
    },
    resize,
    dispose() {
      world.scene.traverse((o) => {
        o.geometry?.dispose();
        for (const m of [o.material].flat()) {
          if (!m) continue;
          m.map?.dispose();
          m.dispose();
        }
        if (o.isInstancedMesh) o.dispose();
        o.shadow?.dispose?.();
      });
      for (const r of world.items.resources) r.dispose();
      world.sky.dispose();
      renderer.dispose();
    },
  };
}
