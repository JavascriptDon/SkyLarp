import * as THREE from 'three';
import { createCircuit } from './circuit.js';
import { createEffects, createItems } from './effects.js';
import { createFinish } from './finish.js';
import { createReflection } from './reflection.js';
import { createPlanet } from './planet.js';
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
  const planet = createPlanet(track);
  const raceObjects = new THREE.Group();
  raceObjects.add(hazards.group, scenery.group, ghost.group, items.group, effects.group, planet.group);
  scene.add(circuit.group, karts.group, raceObjects);
  return { scene, sky, raceObjects, circuit, scenery, hazards, karts, ghost, effects, items, planet };
}

export function createCameraRig(track) {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 2600);
  const look = new THREE.Vector3();
  let heading = 0;
  let height = 0;
  let fov = 62;
  let distance = 7.4;
  let intro = 1;
  let orbit = 0;
  let shake = 0;
  let air = 0;
  let soar = 0;			   
  let jetBlend = 0;
  let last = { x: 0, z: 0, state: '' };

  function chase(kart, game, dt, size) {
    const teleported = Math.hypot(kart.x - last.x, kart.z - last.z) > 12;
    if (last.state === 'menu' || (game.state === 'countdown' && (last.state !== 'countdown' && last.state !== 'paused'))) {
      heading = kart.heading; height = kart.y; intro = air = soar = jetBlend = shake = 0; distance = 7.4;
    } else if (teleported) { heading = kart.heading; height = kart.y; }
    intro = Math.min(1, intro + dt / 2.3);

    heading += angleDelta(heading, kart.heading) * (1 - Math.exp(-(kart.drifting ? 4.2 : 6.5) * dt));
    const road = track.frame(kart.s);
    const deckY = road.y + track.liftAt(kart.s, kart.lateral);
    // Watch a falling kart from the edge instead of diving after it.
    height = damp(height, Math.max(kart.y, deckY - 1), kart.airborne ? 6 : 12, dt);
    const fast = kart.boosting || kart.turbo > 0;
    const pace = clamp(kart.speed / 54, 0, 1.6);
    // Long flights swing the camera out to the side for the drama shot.
    const jet = kart.flight?.jet;
    jetBlend = damp(jetBlend, jet ? 1 : 0, 10, dt);
    air = damp(air, !jet && (kart.flight || (kart.airborne && kart.airTime > 0.18)) ? 1 : 0, 4, dt);
    distance = damp(distance, 7.1 + pace * 1.05 + (fast ? 1.1 : 0), 4, dt);
    // The golden leap pulls further back, to show the bridge passing underneath.
    soar = damp(soar, kart.flight?.golden ? 1 : 0, 4, dt);									  
    const portrait = clamp(1.25 - size.w / size.h, 0, 0.8);
    fov = damp(fov, 60 + pace * 8 + (fast ? 9 : 0) + air * 8 + portrait * 14 + soar * 9, 5, dt);

    const e = smooth(0, 1, intro);
    const swing = (1 - e) * 2.5;
    const angle = heading + Math.PI - swing + air * 0.55;
    const r = lerp(5.6, lerp(distance + portrait * 2 + air * 3 + soar * 4, 10.6 + portrait * 2, jetBlend), e);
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
    if (jet) {
      // Follow the flight axis so steering stays aligned with the ring openings.
      height = kart.y;
      heading = kart.heading;
      const pitch = kart.flight.pitch;
      const lift = 3.15 + jetBlend * 1.05;
      const back = r * Math.cos(pitch) + lift * Math.sin(pitch);
      camera.position.set(kart.x - Math.sin(heading) * back,
        kart.y + lift * Math.cos(pitch) - r * Math.sin(pitch), kart.z - Math.cos(heading) * back);
      // Circuit distance is compressed in the air. Aim in physical metres.
      const forward = 8 * Math.cos(pitch);
      look.set(kart.x + Math.sin(heading) * forward, kart.y + 1.2 + 8 * Math.sin(pitch),
        kart.z + Math.cos(heading) * forward);
      camera.up.set(0, 1, 0);
    } else if (track.loop && track.inside(kart.s, track.loop)) {
      const back = z - kart.z;
      const lift = lerp(1.5, 3.15, e);
      const forward = Math.cos(heading) * ahead;
      camera.up.set(0, road.upY, road.upZ).normalize();
      camera.position.set(x, kart.y + lift * road.upY - back * road.upZ, kart.z + lift * road.upZ + back * road.upY);
      look.y = kart.y + 1.35 * road.upY - forward * road.upZ;
      look.z = kart.z + 1.35 * road.upZ + forward * road.upY;
      height = kart.y;
    } else camera.up.set(0, 1, 0);
    camera.lookAt(look);
  }

  function celebrate(kart, dt, size) {
    if (last.state !== 'finished') {
      orbit = Math.atan2(camera.position.x - kart.x, camera.position.z - kart.z) - kart.heading;
    }
    orbit += dt * 1.65;
    const a = kart.heading + orbit;
    const r = size.w < size.h ? 8 : 6;
    const x = kart.x + Math.sin(a) * r;
    const z = kart.z + Math.cos(a) * r;
    const k = 1 - Math.exp(-3 * dt);
    camera.position.lerp(look.set(x, kart.y + 2.4, z), k);
    look.set(kart.x, kart.y + 1.1, kart.z);
    camera.lookAt(look);
    fov = damp(fov, 56, 3, dt);
  }

  return {
    camera,
    update(game, kart, dt, size) {
      if (game.state === 'menu') {
        camera.up.set(0, 1, 0);
        const phase = Math.sin(clock.value * 0.12) * 0.047;
        const yaw = kart.heading + 0.76 + phase;
        const aspect = size.w / size.h;
        const wide = size.w > 690 || aspect > 1;
        const radius = wide ? Math.max(5.8, 9.7 / aspect) : 6.65;
        camera.position.set(kart.x + Math.sin(yaw) * radius, kart.y + 1.63, kart.z + Math.cos(yaw) * radius);
        look.set(kart.x, kart.y + 1, kart.z);
        camera.lookAt(look);
        fov = wide ? 45 : Math.max(52, 2 * Math.atan(.43 / aspect) * 180 / Math.PI);
        camera.setViewOffset(size.w, size.h, wide ? -size.w * .205 : -size.w * .02, size.h * (wide ? .02 : .16), size.w, size.h);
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
    renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
  } catch {
    const note = document.createElement('p');
    note.className = 'webgl-missing';
    note.setAttribute('role', 'alert');
    note.textContent = 'The 3D view could not start. Turn on hardware acceleration in your browser settings, then reload this page.';
    document.querySelector('.webgl-missing')?.remove();
    document.body.append(note);
    return null;
  }
  document.querySelector('.webgl-missing')?.remove();
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  let world = createWorld(track, renderer);
  let rig = createCameraRig(track);
  let reflection = createReflection(renderer, world, track);
  const finish = createFinish(renderer);
  const pixels = new THREE.Vector2();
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
    // Cap the multisampled HDR buffer on high-DPI and ultra-wide displays.
    renderer.setPixelRatio(Math.min(ratio, Math.sqrt(3_200_000 / (size.w * size.h))));
    renderer.setSize(size.w, size.h, false);
    renderer.getDrawingBufferSize(pixels);
    reflection.resize(pixels.x, pixels.y);
    finish.resize(pixels.x, pixels.y);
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

  function disposeWorld() {
    reflection.dispose();
    const resources = new Set(world.items.resources);
    world.scene.traverse((o) => {
      if (o.geometry) resources.add(o.geometry);
      for (const m of [o.material].flat()) {
        if (!m) continue;
        for (const value of Object.values(m)) if (value?.isTexture) resources.add(value);
        resources.add(m);
      }
      if (o.isInstancedMesh) o.dispose();
      o.shadow?.dispose?.();
    });
    for (const r of resources) r.dispose();
    world.sky.dispose();
  }
  return {
    setTrack(next) {
      disposeWorld();
      world = createWorld(next, renderer);
      reflection = createReflection(renderer, world, next);
      reflection.resize(pixels.x, pixels.y);
      rig = createCameraRig(next);
      rig.camera.aspect = size.w / size.h;
      seed = null;
      previous = '';
    },
    update(game, dt) {
      const paused = game.state === 'paused';
      if (!paused) clock.value += dt;
      if (seed !== game.seed) { seed = game.seed; world.scenery.shuffle(seed % 1000); }
      const karts = game.karts;
      const player = karts[0];
      if (previous !== game.state && (game.state === 'menu' || (game.state === 'countdown' && previous !== 'paused'))) world.effects.clear();
      previous = game.state;

      const still = paused ? 0 : dt;
      const menu = game.state === 'menu';
      world.raceObjects.visible = !menu;
      world.karts.update(menu ? [player] : karts, still, game.state === 'racing');
      world.circuit.update(game);
      rig.update(game, player, dt, size);
      const { camera } = rig;
      if (!menu) {
        world.ghost.update(game.ghost, player, still, camera);
        world.items.update(game.items, still);
        world.effects.update(game, world.karts.models, still);
        world.hazards.update(game);
        world.scenery.update(clock.value);
        world.planet.update(game);
      }
      world.karts.occlude(camera);
      focus.set(player.x + Math.sin(player.heading) * 22, player.y, player.z + Math.cos(player.heading) * 22);
      world.sky.update(focus, camera);
      world.effects.setScale((pixels.y * 0.5) / Math.tan((camera.fov * Math.PI) / 360));
      reflection.render(camera, player);
      finish.render(world.scene, camera, game, dt);
      adapt(dt);
    },
    resize,
    dispose() {
      disposeWorld();
      finish.dispose();
      renderer.dispose();
    },
  };
}
