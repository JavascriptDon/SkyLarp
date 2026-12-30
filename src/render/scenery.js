import * as THREE from 'three';
import { animateVertices, instances, limb, merge, paint, put, rng } from './util.js';

const lambert = () => new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#2b1650' });

function duck() {
  return merge([
    paint(new THREE.SphereGeometry(2, 18, 12).scale(1, 0.75, 1.25), '#ffd91f'),
    paint(new THREE.SphereGeometry(1.15, 16, 12).translate(0, 2, 1.3), '#ffd91f'),
    paint(new THREE.ConeGeometry(0.55, 1.2, 10).rotateX(Math.PI / 2).translate(0, 1.85, 2.8), '#ff7a1a'),
    ...[-0.5, 0.5].map((x) => paint(new THREE.SphereGeometry(0.2, 8, 6).translate(x, 2.4, 2.25), '#14304f')),
    paint(new THREE.ConeGeometry(0.8, 1.6, 8).rotateX(-1).translate(0, 0.8, -2.4), '#ffd91f'),
  ]);
}

function donut() {
  const parts = [paint(new THREE.TorusGeometry(2.4, 1.1, 14, 30), '#e7a35a'), paint(new THREE.TorusGeometry(2.4, 0.95, 12, 30).translate(0, 0, 0.35), '#ff66b3')];
  const colours = ['#4ff2ff', '#fff37a', '#ffffff', '#6dff9c'];
  for (let i = 0; i < 24; i++) {
    const a = i * 2.4;
    const r = 2.4 + Math.sin(i * 7) * 0.55;
    parts.push(paint(put(new THREE.BoxGeometry(0.5, 0.14, 0.14), Math.cos(a) * r, Math.sin(a) * r, 1.28, 0, 0, i), colours[i % 4]));
  }
  return merge(parts);
}

function iceCream() {
  return merge([
    paint(new THREE.ConeGeometry(1.6, 5, 16).rotateX(Math.PI).translate(0, -2.5, 0), '#e0a45e'),
    paint(new THREE.SphereGeometry(1.75, 16, 12).translate(0, 0.6, 0), '#ff8fc7'),
    paint(new THREE.SphereGeometry(1.35, 16, 12).translate(0, 2.6, 0), '#9dffd9'),
    paint(new THREE.SphereGeometry(0.55, 12, 8).translate(0, 4.2, 0), '#ff3050'),
  ]);
}

function planet() {
  return merge([
    paint(new THREE.SphereGeometry(3, 24, 18), (x, y, z, c) => c.setHSL(0.55 + Math.sin(y * 2) * 0.12, 0.9, 0.6)),
    paint(new THREE.TorusGeometry(4.6, 0.45, 6, 48).scale(1, 1, 0.18).rotateX(1.25), '#ffd25e'),
  ]);
}

function dice() {
  const parts = [paint(new THREE.BoxGeometry(3, 3, 3), '#ffffff')];
  for (const [x, y] of [[-0.8, 0.8], [0, 0], [0.8, -0.8]]) parts.push(paint(new THREE.SphereGeometry(0.3, 10, 8).translate(x, y, 1.5), '#d81e5b'), paint(new THREE.SphereGeometry(0.3, 10, 8).translate(1.5, y, x), '#2b50ff'));
  return merge(parts);
}

function teapot() {
  return merge([
    paint(new THREE.SphereGeometry(2.3, 20, 14).scale(1, 0.8, 1), '#4fd9ff'),
    paint(new THREE.TorusGeometry(1.2, 0.3, 8, 20).translate(-2.4, 0, 0), '#4fd9ff'),
    paint(limb([1.8, -0.3, 0], [3.8, 1.5, 0], 0.55, 0.25, 10), '#4fd9ff'),
    paint(new THREE.SphereGeometry(0.55, 12, 8).translate(0, 2.1, 0), '#ffd91f'),
  ]);
}

/** Oversized toys floating in a sea of sparkles. Their places are re-rolled each race. */
export function createScenery(track) {
  const group = new THREE.Group();
  const bob = 'transformed.y += sin(uTime * .8 + instanceMatrix[3].x * .07) * .5;';
  const material = animateVertices(lambert(), bob);
  const kinds = [duck(), donut(), iceCream(), planet(), dice(), teapot()];
  let meshes = [];

  // Keep clear of the widest the road can get where it forks.
  const wide = track.forks.flatMap((f) => track.samples.filter((p) => p.s > f.from && p.s < f.to)
    .flatMap((p) => [-15, 15].map((l) => ({ x: p.x + p.rx * l, y: p.y, z: p.z + p.rz * l }))));
  const road = [...track.samples, ...wide];
  const room = (x, y, z, r) => road.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 + ((p.y - y) * 1.3) ** 2 > (track.wallOffset + 5 + r) ** 2);

  function shuffle(seed) {
    for (const m of meshes) { group.remove(m); m.dispose(); }
    const random = rng(seed * 31 + 5);
    const lists = kinds.map(() => []);
    let placed = 0;
    for (let i = 0; i < 900 && placed < 130; i++) {
      const near = track.samples[Math.floor(random() * track.samples.length)];
      const side = random() < 0.5 ? -1 : 1;
      const off = 22 + random() * random() * 80;
      const x = near.x + near.rx * off * side;
      const z = near.z + near.rz * off * side;
      const y = near.y - 14 + random() * 32;
      const s = 0.8 + random() * random() * 2.6;
      if (!room(x, y, z, s * 5)) continue;
      // Turn toys to face the road they were placed beside.
      lists[placed % kinds.length].push({ x, y, z, s, ry: near.heading + Math.PI - side * 1.2 + (random() - 0.5) });
      placed++;
    }
    meshes = kinds.map((g, i) => instances(g, material, lists[i]));
    group.add(...meshes);
  }
  shuffle(1);

  const random = rng(77);
  const points = [];
  const colours = [];
  const c = new THREE.Color();
  for (let i = 0; i < 2600; i++) {
    const s = random() * track.length;
    const near = random() < 0.55;
    const l = (random() < 0.5 ? -1 : 1) * (near ? track.wallOffset + random() * 4 : track.wallOffset + random() * 60);
    if (track.forks.some((f) => s > f.from - 4 && s < f.to + 4) && Math.abs(l) < 24) continue;
    const p = track.pointAt(s, l);
    points.push(p.x, p.y + (near ? random() * 2 - 1 : random() * 40 - 25), p.z);
    c.setHSL(random(), 1, 0.7);
    colours.push(c.r, c.g, c.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  const sparkles = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 0.55, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  group.add(sparkles);

  return {
    group, shuffle,
    update(time) { sparkles.material.size = 0.55 + Math.sin(time * 3) * 0.12; },
  };
}
