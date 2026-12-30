import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const PALETTE = {
  ink: '#14304f', cream: '#fff6df', coral: '#ff5a4a', sun: '#ffc928', sea: '#12b5cf', mint: '#58e0c0', pink: '#ff7fb0',
};

/** Uniform shared by everything that moves with the wind or water. */
export const clock = { value: 0 };

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const lerp = (a, b, k) => a + (b - a) * k;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const angleDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Bakes a colour (or a colour function of position) into vertices so parts can share one material. */
export function paint(geometry, color) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.deleteAttribute('uv');
  const p = g.attributes.position;
  const out = new Float32Array(p.count * 3);
  const flat = typeof color === 'function' ? null : new THREE.Color(color);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    if (flat) c.copy(flat); else color(p.getX(i), p.getY(i), p.getZ(i), c);
    c.toArray(out, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return g;
}

export function merge(parts) {
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;
}

export function put(geometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  if (rx) geometry.rotateX(rx);
  if (ry) geometry.rotateY(ry);
  if (rz) geometry.rotateZ(rz);
  return geometry.translate(x, y, z);
}

/** Smooth body made from superellipse cross-sections ordered by increasing z. */
export function loft(sections, seg = 20) {
  const pos = [];
  const idx = [];
  const pow = (v, e) => Math.sign(v) * Math.abs(v) ** e;
  const ring = (s) => {
    const e = 2 / (s.e ?? 2.6);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      pos.push((s.x ?? 0) + pow(Math.cos(a), e) * s.w, s.y + pow(Math.sin(a), e) * s.h, s.z);
    }
  };
  sections.forEach(ring);
  const row = seg + 1;
  for (let i = 0; i < sections.length - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * row + j;
      idx.push(a, a + 1, a + row + 1, a, a + row + 1, a + row);
    }
  }
  for (const [s, end] of [[sections[0], false], [sections[sections.length - 1], true]]) {
    const c = pos.length / 3;
    pos.push(s.x ?? 0, s.y, s.z);
    ring(s);
    for (let j = 1; j <= seg; j++) idx.push(c, end ? c + j : c + j + 1, end ? c + j + 1 : c + j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const UP = new THREE.Vector3(0, 1, 0);
/** Rounded cylinder between two points. */
export function limb(a, b, r, r2 = r, seg = 10) {
  const from = new THREE.Vector3(...a);
  const dir = new THREE.Vector3(...b).sub(from);
  const g = new THREE.CylinderGeometry(r2, r, dir.length(), seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()));
  const m = from.addScaledVector(dir, 0.5);
  return g.translate(m.x, m.y, m.z);
}

export function canvasTexture(w, h, draw, { repeat = false, text = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  // Lettering is redrawn once the display font has arrived.
  if (text) document.fonts?.load('40px "Bowlby One"', 'SKYLARP 0123').then(() => { ctx.clearRect(0, 0, w, h); draw(ctx, w, h); t.needsUpdate = true; }).catch(() => {});
  return t;
}

let softDot;
export function glowTexture() {
  softDot ??= canvasTexture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  return softDot;
}

/** InstancedMesh from a list of { x, y, z, s | sx,sy,sz, ry, rx, rz, color }. */
export function instances(geometry, material, list, { cast = false, receive = false } = {}) {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, list.length));
  mesh.count = list.length;
  const o = new THREE.Object3D();
  o.rotation.order = 'YXZ';
  const c = new THREE.Color();
  list.forEach((p, i) => {
    o.position.set(p.x, p.y, p.z);
    o.rotation.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0);
    const s = p.s ?? 1;
    o.scale.set(p.sx ?? s, p.sy ?? s, p.sz ?? s);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    if (p.color) mesh.setColorAt(i, c.set(p.color));
  });
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  mesh.computeBoundingSphere();
  return mesh;
}

/** Adds a vertex displacement driven by the shared clock to a built-in material. */
export function animateVertices(material, glsl) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = clock;
    shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${glsl}`);
  };
  material.customProgramCacheKey = () => glsl;
  return material;
}
