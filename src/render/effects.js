import * as THREE from 'three';
import { PALETTE as P, clock, glowTexture, limb, merge, paint, put, rng } from './util.js';

class Particles {
  constructor(max, additive, square = false) {
    this.max = max;
    this.next = 0;
    this.live = Array.from({ length: max }, () => ({ life: 0, total: 1, vx: 0, vy: 0, vz: 0, size: 0, grow: 0, gravity: 0, drag: 0, alpha: 1 }));
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.color = new THREE.BufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.size = new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('tint', this.color);
    g.setAttribute('size', this.size);
    this.scale = { value: 600 };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uMap: { value: glowTexture() }, uScale: this.scale },
      vertexShader: 'attribute vec4 tint; attribute float size; uniform float uScale; varying vec4 vTint; void main(){ vTint = tint; vec4 m = modelViewMatrix * vec4(position,1.); gl_PointSize = min(size * uScale / max(-m.z, .3), 220.); gl_Position = projectionMatrix * m; }',
      fragmentShader: `uniform sampler2D uMap; varying vec4 vTint; void main(){ gl_FragColor = vec4(vTint.rgb, vTint.a * ${square ? '1.' : 'texture2D(uMap, gl_PointCoord).a'}); if (gl_FragColor.a < .01) discard;\n#include <colorspace_fragment>\n}`,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    this.tmp = new THREE.Color();
  }

  emit(x, y, z, vx, vy, vz, color, { life = 0.5, size = 0.3, grow = 0, gravity = 0, drag = 0, alpha = 1 } = {}) {
    const i = this.next;
    this.next = (i + 1) % this.max;
    Object.assign(this.live[i], { life, total: life, vx, vy, vz, size, grow, gravity, drag, alpha });
    this.pos.setXYZ(i, x, y, z);
    this.tmp.set(color);
    if (this.points.material.blending === THREE.AdditiveBlending) this.tmp.multiplyScalar(2.6);
    this.color.setXYZW(i, this.tmp.r, this.tmp.g, this.tmp.b, alpha);
    this.size.setX(i, size);
  }

  update(dt) {
    for (let i = 0; i < this.max; i++) {
      const p = this.live[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { this.size.setX(i, 0); this.color.setW(i, 0); continue; }
      p.vy -= p.gravity * dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy *= k; p.vz *= k;
      this.pos.setXYZ(i, this.pos.getX(i) + p.vx * dt, this.pos.getY(i) + p.vy * dt, this.pos.getZ(i) + p.vz * dt);
      const t = p.life / p.total;
      this.color.setW(i, p.alpha * Math.min(1, t * 2));
      this.size.setX(i, p.size + p.grow * (1 - t));
    }
    this.pos.needsUpdate = this.color.needsUpdate = this.size.needsUpdate = true;
  }

  clear() { for (let i = 0; i < this.max; i++) { this.live[i].life = 0; this.size.setX(i, 0); this.color.setW(i, 0); } }
}

const TRAIL = 26;
/** Two light ribbons left on the road by the rear wheels while boosting. */
class Trail {
  constructor(color) {
    this.color = new THREE.Color(color);
    this.points = Array.from({ length: TRAIL }, () => ({
      center: new THREE.Vector3(), axle: new THREE.Vector3(), power: 0,
    }));
    this.clock = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(TRAIL * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.BufferAttribute(new Float32Array(TRAIL * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('color', this.col);
    const idx = [];
    for (let i = 0; i < TRAIL - 1; i++) for (const o of [0, 2]) { const a = i * 4 + o; idx.push(a, a + 1, a + 5, a, a + 5, a + 4); }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.clear();
  }

  clear() {
    this.length = 0;
    this.mesh.visible = false;
  }

  update(root, power, dt) {
    const head = this.points[0];
    if (head.center.distanceToSquared(root.position) > 14 ** 2) this.clear();
    this.clock += dt;
    if (this.clock >= 1 / 60 || !this.length) {
      this.clock = 0;
      this.points.unshift(this.points.pop());
      this.length = Math.min(TRAIL, this.length + 1);
      this.mesh.geometry.setDrawRange(0, (this.length - 1) * 12);
    }
    // Follow the local rear axle even on banked turns and inverted sections.
    const p = this.points[0];
    p.center.set(0, .12, -1.1).applyQuaternion(root.quaternion).add(root.position);
    p.axle.set(1, 0, 0).applyQuaternion(root.quaternion);
    p.power = power;
    let any = false;
    for (let i = 0; i < this.length; i++) {
      const s = this.points[i];
      if (s.power > 0.02) any = true;
      const fade = (1 - i / TRAIL) ** 1.5 * s.power;
      const w = 0.24 * (1 - (i / TRAIL) * 0.55);
      for (let j = 0; j < 2; j++) {
        for (let e = 0; e < 2; e++) {
          const v = i * 4 + j * 2 + e;
          const d = (j ? .95 : -.95) + (e ? w : -w);
          const { center, axle } = s;
          this.pos.setXYZ(v, center.x + axle.x * d, center.y + axle.y * d, center.z + axle.z * d);
          this.col.setXYZ(v, this.color.r * fade, this.color.g * fade, this.color.b * fade);
        }
      }
    }
    this.mesh.visible = any;
    this.pos.needsUpdate = this.col.needsUpdate = true;
  }
}

const SPARKS = ['#ffc177', '#ffb15a', '#fff3c5'];
const CONFETTI = ['#ff6228', '#ffc14a', '#29cdff', '#ff4595', '#4affeb', '#f6fbff'];
const rand = (v) => (Math.random() - 0.5) * 2 * v;

// Particles in the slipstream. The bright leading edge recedes from the
// camera's vanishing point as the kart accelerates through the cloud.
function slipstream() {
  const geometry = new THREE.BufferGeometry();
  const seeds = [], colors = [];
  const random = rng(146);
  for (let i = 0; i < 100; i++) {
    const a = random() * Math.PI * 2, r = 3 + random() * 8;
    const x = r * Math.cos(a), y = 1.9 + r * Math.sin(a), z = random();
    seeds.push(x, y, z, x, y, z);
    colors.push(.44, 1.35, 1.9, .0, .0, .0);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(seeds, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.LineSegments(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending,
    uniforms: { time: clock, power: { value: 0 } },
    vertexShader: `
      uniform float time, power;
      varying vec3 tint;
      void main() {
        float t = fract(position.z + time * 2.45);
        float z = 33. - t * 40. + float(gl_VertexID % 2) * (1. + 3. * power);
        tint = color * power * smoothstep(.0, .45, t);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, z, 1.);
      }`,
    fragmentShader: `
      varying vec3 tint;
      void main() { gl_FragColor = vec4(tint, 1.); }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

export function createEffects() {
  const group = new THREE.Group();
  const light = new Particles(700, true);
  const dust = new Particles(420, false);
  const paper = new Particles(420, false, true);
  const streaks = slipstream();
  group.add(dust.points, paper.points, light.points, streaks);
  const trails = [];
  let budget = 0;

  const burst = (k, colors, n, speed, options, target = light) => {
    for (let i = 0; i < n; i++) target.emit(k.x + rand(0.6), k.y + 0.6 + Math.random() * 0.6, k.z + rand(0.6), (k.vx ?? 0) * 0.6 + rand(speed), Math.random() * speed, (k.vz ?? 0) * 0.6 + rand(speed), colors[i % colors.length], options);
  };

  return {
    group,
    setScale(v) { light.scale.value = dust.scale.value = paper.scale.value = v; },
    clear() { light.clear(); dust.clear(); paper.clear(); for (const trail of trails) trail.clear(); },
    update(game, models, dt) {
      const running = game.state === 'racing';
      const player = game.player;
      streaks.visible = running && (player.boosting || player.turbo > 0 || !!player.flight);
      if (streaks.visible) {
        streaks.position.copy(models[0].root.position);
        streaks.quaternion.copy(models[0].root.quaternion);
        streaks.material.uniforms.power.value = Math.min(1, Math.abs(player.speed) / 68);
      }
      budget = Math.min(4, budget + dt * 75);
      const ticks = running ? Math.floor(budget) : 0;
      budget -= Math.floor(budget);
      if (game.state !== 'menu') game.karts.forEach((k, i) => {
        const m = models[i];
        if (!trails[i]) { trails[i] = new Trail(k.accent); group.add(trails[i].mesh); }
        const fast = k.boosting || k.turbo > 0;
        trails[i].update(m.root, fast ? 0.68 : 0, dt);
        const yaw = m.root.rotation.y;
        const fx = Math.sin(yaw);
        const fz = Math.cos(yaw);
        for (let n = 0; n < ticks; n++) {
          const side = n % 2 ? 1 : -1;
          const wx = k.x - fx * 1.15 - fz * side;
          const wz = k.z - fz * 1.15 + fx * side;
          if (k.drifting && !k.airborne) {
            const level = k.driftCharge >= 1.7 ? 2 : k.driftCharge >= 0.75 ? 1 : 0;
            for (let q = 0; q <= level; q++) light.emit(wx + rand(0.15), k.y + 0.12, wz + rand(0.15), k.vx * 0.35 + rand(3) - fx * 3, 1.5 + Math.random() * (3 + level * 1.4), k.vz * 0.35 + rand(3) - fz * 3, SPARKS[level], { life: 0.28 + level * 0.07, size: 0.22 + level * 0.11, gravity: 15 });
            if (n % 2) dust.emit(wx, k.y + 0.2, wz, k.vx * 0.2 + rand(1), 0.8, k.vz * 0.2 + rand(1), '#ffffff', { life: 0.5, size: 0.5, grow: 1.2, alpha: 0.28, drag: 2 });
          }
          if (!k.airborne && !k.falling && (k.offroad || k.surface === 'ice') && Math.abs(k.speed) > 5) light.emit(wx, k.y + 0.15, wz, k.vx * 0.3 + rand(1.6), 1.2 + Math.random() * 2, k.vz * 0.3 + rand(1.6), k.surface === 'ice' ? '#c9f6ff' : CONFETTI[n % 6], { life: 0.5, size: 0.4, gravity: 3, drag: 1.5 });
          if (fast) light.emit(k.x - fx * 2 - fz * side * 0.3, k.y + 0.6 + rand(0.1), k.z - fz * 2 + fx * side * 0.3, k.vx * 0.55 + rand(1.2), rand(1), k.vz * 0.55 + rand(1.2), n % 3 ? k.accent : '#fff3b0', { life: 0.3, size: 0.5, grow: -0.35 });
		 // A golden comet tail for the mushroom leap.
          if (k.flight?.golden) for (let q = 0; q < 3; q++) light.emit(k.x + rand(1.1), k.y + 0.5 + rand(0.7), k.z + rand(1.1), rand(2), rand(2), rand(2), q ? '#ffd23f' : '#fff7c2', { life: 0.8, size: 0.75, grow: -0.6 });			 
          if (k.spin > 0) light.emit(k.x + rand(0.9), k.y + 1.9, k.z + rand(0.9), k.vx, 0.6, k.vz, P.sun, { life: 0.35, size: 0.28 });
        }
      });
      for (const e of game.events) {
        const k = e.kart;
        if (!k) continue;
        if (e.type === 'jet' || e.type === 'ring') burst(k, ['#42eaff', '#ccfffa'], 32, 8, { life: .35, size: .46, grow: -.35 });
        if (e.type === 'miss') burst(k, ['#ff591e', '#ffc34a'], 14, 6, { life: .25, size: .38, grow: -.24 });
        if (e.type === 'boost') burst(k, [k.accent, '#ffffff'], 18, 5, { life: 0.4, size: 0.42, drag: 2 });
        if (e.type === 'bounce') burst(k, ['#ff3d6e', '#ffffff', P.sun], 30, 9, { life: 0.7, size: 0.45, gravity: 10 });
        if (e.type === 'land') burst(k, e.quality === 'smooth' ? [P.mint, '#ffffff', P.sun] : ['#cdbcff'], e.quality === 'smooth' ? 40 : 18, 9, { life: 0.5, size: 0.4, gravity: 8, drag: 1 });
        if (e.type === 'cannon') { burst(k, [P.sun, P.coral, '#ffffff'], 90, 14, { life: 0.9, size: 0.8, drag: 1.5 }); burst(k, ['#cdbcff'], 20, 5, { life: 1.1, size: 1.5, grow: 3, alpha: 0.7, drag: 2 }, dust); }
		if (e.type === 'leap') burst(k, ['#ffd23f', '#ffffff', '#ff5fc0'], 90, 13, { life: 0.9, size: 0.7, gravity: 6, drag: 1.2 });																															
        if (e.type === 'fuel') burst(k, ['#4ff2ff', '#ffffff'], 40, 8, { life: 0.6, size: 0.4 });
        if (e.type === 'wall') burst(k, ['#fff1c9', P.sun], 14, 6, { life: 0.35, size: 0.22, gravity: 14 });
        if (e.type === 'pickup') burst(k, [P.sun, P.mint, P.pink], 24, 6, { life: 0.55, size: 0.36, gravity: 5 });
        if (e.type === 'hit') { burst(k, [P.sun, P.coral, '#ffffff'], 30, 8, { life: 0.55, size: 0.55, gravity: 8 }); burst(k, ['#ffffff'], 10, 3, { life: 0.8, size: 1, grow: 2, alpha: 0.6, drag: 2 }, dust); }
        if (e.type === 'blocked') burst(k, ['#7dfff0', '#ffffff'], 26, 7, { life: 0.5, size: 0.4 });
        if (e.type === 'reset') burst(k, ['#7dfff0', '#ffffff'], 20, 4, { life: 0.6, size: 0.4 });
        if ((e.type === 'lap' || e.type === 'finish') && k.isPlayer) burst(k, CONFETTI, e.type === 'finish' ? 220 : 90, 11, { life: 2.4, size: 0.17, gravity: 7, drag: 1.1 }, paper);
      }
      if (game.state === 'finished' && Math.random() < dt * 40) {
        const k = game.player;
        paper.emit(k.x + rand(9), k.y + 9, k.z + rand(9), rand(1.5), -1, rand(1.5), CONFETTI[Math.floor(Math.random() * 6)], { life: 3.4, size: 0.17, gravity: 1.6, drag: 0.5 });
      }
      const step = game.state === 'paused' ? 0 : dt;
      light.update(step); dust.update(step); paper.update(step);
    },
  };
}

/** Item boxes, rockets and slicks. Meshes are created and removed as the arrays change. */
export function createItems(track) {
  const group = new THREE.Group();
  const starGeo = new THREE.CylinderGeometry(0.33, 0.33, 1.08, 12);
  const starMat = new THREE.MeshStandardMaterial({ color: '#c39e63', metalness: 0.65, roughness: 0.29, emissive: '#ae732e', emissiveIntensity: 0.35 });
  const gemGeo = new THREE.BoxGeometry(1.16, 1.32, 1.16);
  const gemMats = [new THREE.MeshPhysicalMaterial({ color: '#7f9caa', transparent: true, opacity: 0.39, roughness: 0.24, metalness: 0.4, clearcoat: 0.8, depthWrite: false })];
  const edgeGeo = new THREE.EdgesGeometry(gemGeo);
  const edgeMat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 });
  const haloGeo = new THREE.PlaneGeometry(3.2, 3.2).rotateX(-Math.PI / 2);
  const haloMat = new THREE.MeshBasicMaterial({ map: glowTexture(), color: '#8ffcff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

  const rocketGeo = merge([
    paint(new THREE.CapsuleGeometry(0.24, 0.8, 6, 14).rotateX(Math.PI / 2), P.cream), paint(put(new THREE.ConeGeometry(0.25, 0.5, 14), 0, 0, 0.78, Math.PI / 2), P.coral),
    paint(put(new THREE.TorusGeometry(0.25, 0.05, 8, 18), 0, 0, 0.12), P.sea),
    ...[0, 1, 2].map((i) => paint(put(new THREE.BoxGeometry(0.06, 0.46, 0.44), 0, 0.35, -0.5).rotateZ((i * Math.PI * 2) / 3), P.coral)),
  ]);
  const rocketMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 });
  const jetGeo = paint(new THREE.ConeGeometry(0.22, 1.7, 12, 4, true).rotateX(-Math.PI / 2).translate(0, 0, -1.5), (x, y, z, c) => c.set('#ffd35c').multiplyScalar(Math.max(0, 1 + (z + 0.65) / 1.7)));
  const jetMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

  const blob = new THREE.Shape();
  for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2; const r = 1.25 + Math.sin(a * 3) * 0.16 + Math.sin(a * 5 + 1) * 0.13; blob[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const slickGeo = merge([
    paint(new THREE.ShapeGeometry(blob).rotateX(-Math.PI / 2), '#252a2b'), paint(new THREE.ShapeGeometry(blob).scale(0.72, 0.72, 1).rotateX(-Math.PI / 2).translate(-0.08, 0.012, 0.06), '#45565c'),
    ...[[0.4, 0.3, 0.2], [-0.5, 0.1, 0.27], [0.1, -0.55, 0.16]].map(([x, z, r]) => paint(new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, 0.01, z), '#556361')),
    ...[[0.95, 0.75], [-0.95, 0.75], [0, -1.2]].map(([x, z]) => paint(limb([x, 0, z], [x * 1.1, 0.42, z * 1.1], 0.05, 0.02, 6), P.sun)),
  ]);
  const slickMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.1 });

  const makers = {
    box: (i) => {
      const g = new THREE.Group();
      const gem = new THREE.Mesh(gemGeo, gemMats[i % gemMats.length]);
      gem.add(new THREE.LineSegments(edgeGeo, edgeMat));
      const s = new THREE.Mesh(starGeo, starMat);
      const halo = new THREE.Mesh(haloGeo, haloMat);
      gem.castShadow = true;
      halo.position.y = -1.18;
      g.add(s, gem, halo);
      g.userData = { gem, star: s };
      return g;
    },
    rocket: () => { const g = new THREE.Group(); const b = new THREE.Mesh(rocketGeo, rocketMat); b.castShadow = true; g.add(b, new THREE.Mesh(jetGeo, jetMat)); g.scale.setScalar(1.35); return g; },
    trap: () => { const m = new THREE.Mesh(slickGeo, slickMat); m.receiveShadow = true; return m; },
  };
  const boxes = [];
  const rockets = new Map();
  const traps = new Map();
  const seen = new Set();
  const floorAt = (o) => track.frame(o.s).y + track.rampHeight(o.s, o.lateral);

  function sync(map, list, maker, pose) {
    seen.clear();
    list.forEach((item) => {
      seen.add(item.id);
      let mesh = map.get(item.id);
      if (!mesh) { mesh = maker(); map.set(item.id, mesh); group.add(mesh); mesh.userData.floor = floorAt(item); }
      pose(mesh, item);
    });
    // Geometry and materials are shared, so removal from the scene frees the item completely.
    for (const [id, mesh] of map) if (!seen.has(id)) { group.remove(mesh); map.delete(id); }
  }

  return {
    group,
    // Shared resources that may not be in the scene graph when the view is disposed.
    resources: [starGeo, starMat, gemGeo, ...gemMats, edgeGeo, edgeMat, haloGeo, haloMat, rocketGeo, rocketMat, jetGeo, jetMat, slickGeo, slickMat],
    update(items, dt) {
      const t = clock.value;
      items.boxes.forEach((b, i) => {
        let m = boxes[i];
        if (!m) { m = boxes[i] = makers.box(i); group.add(m); m.scale.setScalar(b.active ? 1 : 0.01); }
        m.userData.floor = floorAt(b);
        const target = b.active ? 1 : 0.01;
        const s = b.active ? m.scale.x + (target - m.scale.x) * (1 - Math.exp(-9 * dt)) : target;
        m.visible = b.active;
        m.scale.setScalar(s);
        m.position.set(b.x, m.userData.floor + 1.25 + Math.sin(t * 2.2 + i) * 0.13, b.z);
        m.userData.gem.rotation.set(t * 0.5 + i, t * 0.9, 0);
        m.userData.star.rotation.y = t * 2.2 + i;
      });
      while (boxes.length > items.boxes.length) group.remove(boxes.pop());
      sync(rockets, items.projectiles, makers.rocket, (m, p) => {
        m.position.set(p.x, Math.max(p.y, floorAt(p)) + 0.75, p.z);
        m.rotation.y = p.heading;
        m.children[0].rotation.z = t * 9;
        m.children[1].scale.z = 0.8 + Math.sin(t * 50) * 0.2;
      });
      sync(traps, items.traps, makers.trap, (m, p) => {
        m.position.set(p.x, m.userData.floor + 0.05, p.z);
        const s = 1 + Math.sin(t * 4 + p.x) * 0.04;
        m.scale.set(s, 1, s);
      });
    },
  };
}
