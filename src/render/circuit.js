import * as THREE from 'three';
import { MEGA_JUMP } from '../game/config.js';
import { ROUTES } from '../game/track.js';
import { PALETTE as P, canvasTexture, clock, instances, merge, paint, put, rng, limb } from './util.js';

/**
 * Sweeps a profile along the track. profile(i) returns [lateral, height] points; going from
 * the driver's left to right makes faces point up. `hard` gives every segment its own colour.
 */
function sweep(track, from, count, profile, { color, uv, hard = false } = {}) {
  const n = track.samples.length;
  const rows = [];
  for (let k = 0; k <= count; k++) {
    const i = (from + k) % n;
    const p = track.samples[i];
    const bank = track.bankAt(p.s);
    const edge = (l) => Math.max(-track.wallOffset, Math.min(track.wallOffset, l));
    rows.push({ i, s: (from + k) * track.step, pts: profile(i).map(([l, h]) =>
      [p.x + p.rx * l, p.y + h * p.upY + bank * edge(l), p.z + p.rz * l + h * p.upZ, l, h]) });
  }
  const pos = [];
  const col = [];
  const uvs = [];
  const idx = [];
  const c = new THREE.Color();
  const push = (row, j, segment, face) => {
    const q = row.pts[j];
    pos.push(q[0], q[1], q[2]);
    c.set('#ffffff');
    color?.(c, { x: q[0], y: q[1], z: q[2], lateral: q[3], h: q[4], s: row.s, k: segment, j: face });
    col.push(c.r, c.g, c.b);
    const t = uv ? uv(row.s, q[3], q[4], j) : [q[0] / 9, q[2] / 9];
    uvs.push(t[0], t[1]);
  };
  const m = rows[0].pts.length;
  if (hard) {
    for (let k = 0; k < count; k++) {
      for (let j = 0; j < m - 1; j++) {
        const b = pos.length / 3;
        push(rows[k], j, k, j); push(rows[k], j + 1, k, j); push(rows[k + 1], j + 1, k, j); push(rows[k + 1], j, k, j);
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    }
  } else {
    rows.forEach((row, k) => { for (let j = 0; j < m; j++) push(row, j, k, j); });
    for (let k = 0; k < count; k++) {
      for (let j = 0; j < m - 1; j++) {
        const a = k * m + j;
        idx.push(a, a + 1, a + m + 1, a, a + m + 1, a + m);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function createGantry(track, group) {
  const f = track.frame(0);
  const gantry = new THREE.Group();
  gantry.position.set(f.x, f.y, f.z);
  gantry.rotation.y = f.heading;
  const parts = [];
  for (const x of [-13.8, 13.8]) {
    for (const dx of [-0.55, 0.55]) for (const dz of [-0.55, 0.55]) parts.push(paint(limb([x + dx, -2, dz], [x + dx, 9.6, dz], 0.14), P.cream));
    for (let y = 0; y < 9; y += 1.5) {
      const flip = (y / 1.5) % 2 ? -0.55 : 0.55;
      for (const dz of [-0.55, 0.55]) parts.push(paint(limb([x - flip, y, dz], [x + flip, y + 1.5, dz], 0.07, 0.07, 6), P.coral));
    }
    parts.push(paint(put(new THREE.BoxGeometry(2, 1.4, 2), x, 0.2, 0), P.ink));
    parts.push(paint(put(new THREE.SphereGeometry(0.75, 18, 12), x, 10.3, 0), P.sun));
  }
  parts.push(paint(put(new THREE.BoxGeometry(28.4, 0.35, 1.5), 0, 9.6, 0), P.cream));
  parts.push(paint(put(new THREE.BoxGeometry(24.6, 0.35, 1.3), 0, 6.6, 0), P.coral));
  parts.push(paint(put(new THREE.BoxGeometry(8, 1.8, 0.7), 0, 5.6, 0), P.ink));
  const frame = new THREE.Mesh(merge(parts), new THREE.MeshLambertMaterial({ vertexColors: true }));
  frame.castShadow = true;
  gantry.add(frame);

  const sign = canvasTexture(2048, 224, (c, w, h) => {
    c.fillStyle = '#172029';
    c.fillRect(0, 0, w, h);
    const s = h / 4;
    for (let x = 0; x < 6; x++) for (let y = 0; y < 4; y++) {
      c.fillStyle = (x + y) % 2 ? P.ink : P.cream;
      c.fillRect(x * s, y * s, s, s);
      c.fillRect(w - (x + 1) * s, y * s, s, s);
    }
    c.font = '900 132px Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = 3;
    c.strokeStyle = P.ink;
    c.strokeText('SKYLARP  /  GRAND PRIX', w / 2, h / 2 + 8, w - 760);
    c.fillStyle = P.cream;
    c.fillText('SKYLARP  /  GRAND PRIX', w / 2, h / 2 + 8, w - 760);
  });
  const board = new THREE.Mesh(merge([
    put(new THREE.PlaneGeometry(24.6, 2.7), 0, 8.1, -0.62, 0, Math.PI), put(new THREE.PlaneGeometry(24.6, 2.7), 0, 8.1, 0.62),
  ]), new THREE.MeshLambertMaterial({ map: sign, emissive: '#ffffff', emissiveMap: sign, emissiveIntensity: 0.25 }));
  gantry.add(board);

  const lamps = [0, 1, 2].map((i) => {
    const material = new THREE.MeshBasicMaterial({ color: '#3a1f33' });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.66, 20, 14).scale(1, 1, 0.5), material);
    lamp.position.set(2.4 - i * 2.4, 5.6, -0.4); // the driver's left is +x here, so lamps fill left to right
    gantry.add(lamp);
    return material;
  });
  group.add(gantry);

  // Chequered line and grid boxes painted on the road.
  const chequer = canvasTexture(448, 64, (c, w, h) => {
    for (let x = 0; x < 14; x++) for (let y = 0; y < 2; y++) { c.fillStyle = (x + y) % 2 ? P.ink : P.cream; c.fillRect(x * 32, y * 32, w, h); }
  });
  const decal = (material) => Object.assign(material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(13.6, 2).rotateX(-Math.PI / 2).translate(0, 0.03, 0), decal(new THREE.MeshLambertMaterial({ map: chequer })));
  line.receiveShadow = true;
  gantry.add(line);
  const boxes = [];
  [-9, -12, -15, -18, -21, -24].forEach((d, i) => {
    const q = track.pointAt(d + 1.9, i % 2 ? 3 : -3);
    for (const [w, l, x, z] of [[2.6, 0.18, 0, 0], [0.18, 1.2, -1.22, -0.55], [0.18, 1.2, 1.22, -0.55]]) {
      boxes.push(paint(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(x, 0.035, z).rotateY(q.heading).translate(q.x, q.y, q.z), P.cream));
    }
  });
  const grid = new THREE.Mesh(merge(boxes), decal(new THREE.MeshLambertMaterial({ vertexColors: true })));
  grid.receiveShadow = true;
  group.add(grid);

  let shown = '';
  return (game) => {
    const counting = game.state === 'countdown' || (game.state === 'paused' && game.countdown > 0);
    const lit = counting ? Math.max(0, 4 - Math.ceil(game.countdown)) : 0;
    const mode = counting ? `r${lit}` : game.state === 'menu' ? 'menu' : 'g';
    if (mode === shown) return;
    shown = mode;
    lamps.forEach((m, i) => m.color.set(mode === 'g' ? '#4dff88' : mode === 'menu' ? ['#ff4636', '#ffc928', '#4dff88'][i] : i < lit ? '#ff3527' : '#3a1f33'));
  };
}


/** Runs of consecutive samples, as [from, count], whose segment midpoint passes the test. */
function runs(track, test) {
  const n = track.samples.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    if (!test((i + 0.5) * track.step)) continue;
    const last = out[out.length - 1];
    if (last && last[0] + last[1] === i) last[1]++;
    else out.push([i, 1]);
  }
  return out;
}

const edgeColor = (c, s, lift = 0.55) => {
  if (lift < 0.4) return c.set('#333b40');
  return c.set(Math.floor(s / 7) % 4 === 0 ? '#bd9559' : '#a2a7a6');
};

// The relief and roughness maps share a texture. Rubber is smoother along the
// racing lines, while recessed joints and worn paint break up specular highlights.
function runningSurface() {
  const w = 512, h = 1024, random = rng(207);
  const albedo = new Uint8Array(w * h * 4), relief = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const bend = 0.013 * Math.sin(y / h * Math.PI * 2);
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const rubber = Math.exp(-((Math.abs(u - 0.5 - bend) - 0.205) ** 2) / 0.003);
      const noise = random(), grain = (noise - 0.5) * 29;
      const joint = y % 256 < 3 || (Math.abs(x - (y < 512 ? 153 : 355)) < 1);
      const paintLine = (x > 9 && x < 15) || (x > w - 16 && x < w - 10) || (Math.abs(x - w / 2) < 2 && y % 512 < 120);
      const level = (joint ? 28 : 73 - rubber * 16) + grain + (paintLine && noise > 0.17 ? 104 : 0);
      const i = (y * w + x) * 4;
      albedo[i] = level; albedo[i + 1] = level + 2; albedo[i + 2] = level + 3; albedo[i + 3] = 255;
      relief[i] = joint ? 14 : 132 + grain * 2;
      relief[i + 1] = 214 - rubber * 85 + grain;
      relief[i + 3] = 255;
    }
  }
  const texture = (data, colorSpace) => {
    const t = new THREE.DataTexture(data, w, h);
    t.colorSpace = colorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  const detail = texture(relief, THREE.NoColorSpace);
  return new THREE.MeshStandardMaterial({ map: texture(albedo, THREE.SRGBColorSpace), bumpMap: detail,
    bumpScale: 0.055, roughnessMap: detail, roughness: 0.98, metalness: 0.18, side: THREE.DoubleSide });
}

function roadTexture(base, dots) {
  const random = rng(3);
  return canvasTexture(512, 1024, (c, w, h) => {
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2200; i++) {
      c.fillStyle = dots[i % dots.length];
      const r = random() * random() * 3.4 + 0.35;
      c.beginPath(); c.arc(random() * w, random() * h, r, 0, 7); c.fill();
    }
    c.fillStyle = 'rgba(225,225,215,.35)';
    for (let i = 0; i < 4; i++) c.fillRect(w / 2 - 3, i * 256 + 48, 6, 82);
  }, { repeat: true });
}

/**
 * A ribbon whose vertices are recomputed every frame, for road that moves. cols lists
 * [lateral, lift, hueOffset] across the ribbon.
 */
function ribbon(track, from, to, cols, material, { uv = true } = {}) {
  const rows = Math.max(2, Math.ceil((to - from) / 1.5) + 1);
  const g = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(rows * cols.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const col = new Float32Array(rows * cols.length * 3);
  const uvs = new Float32Array(rows * cols.length * 2);
  const idx = [];
  const c = new THREE.Color();
  for (let i = 0; i < rows; i++) {
    const s = from + ((to - from) * i) / (rows - 1);
    cols.forEach(([col0], j) => {
      const l = typeof col0 === 'function' ? col0(s) : col0;
      const k = i * cols.length + j;
      edgeColor(c, s + (cols[j][2] ?? 0)).toArray(col, k * 3);
      uvs.set([uv ? (l + 7) / 14 : j / (cols.length - 1), s / 40], k * 2);
      if (i < rows - 1 && j < cols.length - 1) idx.push(k, k + 1, k + cols.length + 1, k, k + cols.length + 1, k + cols.length);
    });
  }
  g.setAttribute('position', pos);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  const update = (shift = 0, height = (s, l) => track.rampHeight(s, l)) => {
    for (let i = 0; i < rows; i++) {
      const s = from + ((to - from) * i) / (rows - 1);
      const f = track.frame(s);
      cols.forEach(([l, lift], j) => {
        const q = (typeof l === 'function' ? l(s) : l) + shift;
        pos.setXYZ(i * cols.length + j, f.x + f.rx * q, f.y + height(s, q, (s - from) / (to - from)) + lift, f.z + f.rz * q);
      });
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
  };
  update();
  return { mesh, update };
}

function signBoard(text, colour, width = 16) {
  const map = canvasTexture(1024, 160, (c, w, h) => {
    c.fillStyle = colour;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = P.sun;
    c.lineWidth = 14;
    c.strokeRect(7, 7, w - 14, h - 14);
    c.fillStyle = P.cream;
    c.font = '900 84px Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, w / 2, h / 2 + 6, w - 60);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(width, width * 0.156).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
}

export function createCircuit(track) {
  const group = new THREE.Group();
  const add = (geometry, material, cast = false) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.castShadow = cast;
    group.add(mesh);
    return mesh;
  };
  const W = track.halfWidth;
  const B = track.wallOffset;
  const { jump, bridge, collapse, wave } = track;
  const moving = (s) => [bridge, collapse, wave].some((z) => track.inside(s, z));
  const gap = (s) => track.inside(s, { from: jump.lip, to: jump.end });
  const forked = (s) => track.forks.some((f) => track.inside(s, f));
  const solid = runs(track, (s) => !moving(s) && !gap(s) && !forked(s));

  const road = runningSurface();
  const iceMap = roadTexture('#aabec0', ['#f2f5ef', '#d6e2e1', '#8eaaad']);
  const ice = new THREE.MeshStandardMaterial({ map: iceMap, color: '#dce7e4', roughness: 0.28, metalness: 0.08 });
  const glow = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.46, roughness: 0.48, side: THREE.DoubleSide });
  const rail = new THREE.MeshStandardMaterial({ color: '#67737a', metalness: 0.8, roughness: 0.32, side: THREE.DoubleSide });
  const dust = new THREE.MeshStandardMaterial({ color: '#444a4c', roughness: 0.69, metalness: 0.45, side: THREE.DoubleSide });

  const roadProfile = () => [[-W, 0], [-W / 2, 0], [0, 0], [W / 2, 0], [W, 0]];
  const neon = (lift, offset = 0) => ({ hard: true, color: (c, v) => {
    if (lift >= 0.4 && track.loop && track.inside(v.s, track.loop)) c.set(Math.floor(v.s / 4) % 2 ? '#bd3329' : '#f4ecd9');
    else edgeColor(c, v.s + offset, lift);
  } });
  /** Ordinary road with its shoulders and rails, over the samples that pass the test. */
  function paved(test, parent) {
    const put_ = (geometry, material) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.receiveShadow = true;
      parent.add(mesh);
    };
    for (const [type, material] of [['road', road], ['ice', ice]]) {
      for (const [from, count] of runs(track, (s) => test(s) && track.surfaceAt(s) === type)) {
        put_(sweep(track, from, count, roadProfile, { uv: (s, l) => [(l + W) / (2 * W), s / 40] }), material);
      }
    }
    for (const [from, count] of runs(track, test)) {
      for (const side of [-1, 1]) {
        const strip = (list) => { const pts = list.map(([l, h]) => [l * side, h]); return side < 0 ? pts.reverse() : pts; };
        put_(sweep(track, from, count, () => strip([[W, -0.02], [B, -0.02]])), dust);
        put_(sweep(track, from, count, () => strip([[W - 0.25, 0.03], [W + 0.45, 0.06]]), neon(0.6)), glow);
        put_(sweep(track, from, count, () => strip([[B, -0.3], [B, 0.95]]), neon(0.5, 45)), rail);
        put_(sweep(track, from, count, () => strip([[B, 0.95], [B + 0.35, 1.05]]), neon(0.65, 45)), glow);
        // Underside glow so the floating road reads from below.
        put_(sweep(track, from, count, () => strip([[B + 0.35, 1.05], [B - 0.4, -1.1]]), neon(0.3, 90)), glow);
      }
      put_(sweep(track, from, count, () => [[B - 0.4, -1.1], [0, -1.6], [-B + 0.4, -1.1]], { color: (c, v) => edgeColor(c, v.s, 0.12) }), glow);
    }
  }
  const fixed = (s) => !moving(s) && !gap(s) && !forked(s);
  paved(fixed, group);
  const uprights = [], reflectors = [], crossmembers = [];
  for (let s = 0; s < track.length; s += 8) {
    if (!fixed(s)) continue;
    const f = track.frame(s);
    const rx = Math.atan2(f.upZ, f.upY);
    crossmembers.push({ x: f.x, y: f.y - 1.35 * f.upY, z: f.z - 1.35 * f.upZ, rx, ry: f.heading, rz: -track.bankAt(s), sx: B * 2, sy: 0.63, sz: 0.52 });
    for (const side of [-1, 1]) {
      const p = track.pointAt(s, side * B);
      uprights.push({ x: p.x, y: p.y - 0.05 * f.upY, z: p.z - 0.05 * f.upZ, rx, ry: f.heading, sx: 0.38, sy: 2.5, sz: 0.34 });
      reflectors.push({ x: p.x, y: p.y + 1.14 * f.upY, z: p.z + 1.14 * f.upZ, rx, ry: f.heading, sx: 0.17, sy: 0.075, sz: 0.55 });
    }
  }
  const billet = new THREE.BoxGeometry();
  group.add(instances(billet, rail, [...uprights, ...crossmembers], { cast: true, receive: true }),
    instances(billet, new THREE.MeshStandardMaterial({ color: '#f5d59e', emissive: '#ffc783', emissiveIntensity: 1.55 }), reflectors));

  // Road that moves: the wobbly bridge (no rails), the wave road and the collapsing halves.
  const dynamic = [];
  const live = (from, to, cols, material, options) => {
    const r = ribbon(track, from, to, cols, material, options);
    group.add(r.mesh);
    return r;
  };
  const deck = (from, to, a, b) => live(from, to, [[a, 0], [(a * 2 + b) / 3, 0], [(a + b * 2) / 3, 0], [b, 0]], road);
  const edge = (from, to, l, height) => live(from, to, [[l, -0.3, 40], [l, height, 40]], glow);
  dynamic.push(deck(bridge.from, bridge.to, -W - 0.5, W + 0.5), edge(bridge.from, bridge.to, -W - 0.5, 0.25), edge(bridge.from, bridge.to, W + 0.5, 0.25));
  dynamic.push(deck(wave.from, wave.to, -B, B), edge(wave.from, wave.to, -B, 1), edge(wave.from, wave.to, B, 1), edge(wave.from, wave.to, -W, 0.08), edge(wave.from, wave.to, W, 0.08));
  const halves = [-1, 1].map((side) => {
    const [a, b] = side < 0 ? [-B, -0.2] : [0.2, B];
    const half = new THREE.Group();
    const parts = [
      ribbon(track, collapse.from, collapse.to, [[a, 0], [(a + b) / 2, 0], [b, 0]], road),
      ribbon(track, collapse.from, collapse.to, [[side * B, -0.3], [side * B, 1]], glow),
      ribbon(track, collapse.from, collapse.to, [[side * 0.2, 0.04], [side * 0.8, 0.04]], glow),
    ];
    // Flashing red sheet: this half is about to drop.
    const alarm = ribbon(track, collapse.from, collapse.to, [[a, 0.09], [(a + b) / 2, 0.09], [b, 0.09]],
      new THREE.MeshBasicMaterial({ color: '#cf6140', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    half.add(...parts.map((p) => p.mesh), alarm.mesh);
    group.add(half);
    return { side, half, alarm: alarm.mesh };
  });

  // The broken road: ramp up to the lip, then nothing.
  const rampMap = canvasTexture(256, 256, (c) => {
    c.fillStyle = P.sun;
    c.fillRect(0, 0, 256, 256);
    c.strokeStyle = '#323434';
    c.lineWidth = 32;
    for (let y = -60; y < 340; y += 84) { c.beginPath(); c.moveTo(20, y + 70); c.lineTo(128, y); c.lineTo(236, y + 70); c.stroke(); }
  }, { repeat: true });
  const rampMaterial = new THREE.MeshBasicMaterial({ map: rampMap, side: THREE.DoubleSide });
  const big = live(jump.lip - MEGA_JUMP.rampLength, jump.lip - 0.05, [-B, -5.75, 0, 5.75, B].map((l) => [l, 0.03]), rampMaterial, { uv: false });
  big.update();
  // Snapped-off chunks drifting in the gap.
  const random = rng(99);
  const chunks = [];
  for (let i = 0; i < 16; i++) {
    const s = jump.lip + (i < 8 ? random() * 7 : jump.length - random() * 7);
    const q = track.pointAt(s, (random() - 0.5) * 2 * W);
    const chunk = add(new THREE.DodecahedronGeometry(0.5 + random() * 1.3, 0), dust);
    chunk.position.set(q.x, q.y - 3 - random() * 10, q.z);
    chunks.push({ chunk, y: chunk.position.y, phase: random() * 6 });
  }
  for (const s of [jump.lip, jump.end]) {
    const f = track.frame(s);
    const lift = s === jump.lip ? MEGA_JUMP.rampHeight : 0;
    const bar = add(new THREE.BoxGeometry(B * 2, 0.35, 0.5), new THREE.MeshBasicMaterial({ color: '#cf6140', toneMapped: false }));
    bar.position.set(f.x, f.y + lift - 0.15, f.z);
    bar.rotation.y = f.heading;
  }
  const arch = (s, text, colour) => {
    const f = track.frame(s);
    const node = new THREE.Group();
    const posts = [-1, 1].map((k) => paint(put(new THREE.CylinderGeometry(0.22, 0.28, 10, 8), k * (B + 0.7), 4.5, 0), '#68747c'));
    posts.push(paint(put(new THREE.BoxGeometry(B * 2 + 2, 0.25, 0.25), 0, 9.6, 0.1), P.cream));
    const face = signBoard(text, colour);
    face.position.y = 8.3;
    node.add(face, new THREE.Mesh(merge(posts), new THREE.MeshLambertMaterial({ vertexColors: true })));
    node.position.set(f.x, f.y, f.z);
    node.rotation.y = f.heading;
    group.add(node);
  };
  arch(jump.fuel, 'BOOST FUEL', '#424e55');
  arch(jump.lip - 30, 'MEGA JUMP - BOOST NOW', '#856642');
  arch(bridge.from - 14, 'ZERO-G CAUSEWAY', '#48545c');
  arch(collapse.from - 14, 'ROAD COLLAPSES', '#856642');
  arch(track.finishSector.from + 3, track.finishSector.name, track.finishSector.colour);
  if (track.id === 'velocity') {
    const lights = [];
    for (let s = track.mark(0, -140); s < track.length - 24; s += 9) {
      for (const side of [-1, 1]) {
        const p = track.pointAt(s, side * (B - 0.5));
        lights.push({ ...p, y: p.y + 0.12, ry: p.heading, sx: 0.55, sy: 0.18, sz: 3.5 });
      }
    }
    group.add(instances(billet, new THREE.MeshBasicMaterial({ color: '#82efff' }), lights));
  }
  if (track.id === 'loop') {
    const girders = [];
    const start = track.mark(-34, -95, 17), end = track.mark(33, -139, 26);
    for (const side of [-1, 1]) {
      for (let s = start; s < end; s += 10) {
        const a = track.pointAt(s, side * B), b = track.pointAt(Math.min(s + 10, end), side * B);
        const foot = [a.x, a.y - 4.5, a.z];
        girders.push(limb(foot, [b.x, b.y - 4.5, b.z], 0.25), limb(foot, [a.x, a.y, a.z], 0.22),
          limb(foot, [b.x, b.y, b.z], 0.22));
      }
    }
    add(merge(girders), new THREE.MeshStandardMaterial({ color: '#bd91d2', metalness: 0.5, roughness: 0.4 }), true);
  }
  const fuelRing = add(new THREE.TorusGeometry(5.5, 0.35, 10, 40), new THREE.MeshBasicMaterial({ color: '#c7d8df', toneMapped: false }));
  const fuelFrame = track.frame(jump.fuel);
  fuelRing.position.set(fuelFrame.x, fuelFrame.y + 1.5, fuelFrame.z);
  fuelRing.rotation.y = fuelFrame.heading;

  // Boost pads and surprise ramps are re-rolled each race.
  const padMaterial = new THREE.ShaderMaterial({
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uTime: clock }, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `
      varying vec2 vUv; uniform float uTime;
      void main(){
        float x = abs(vUv.x - .5) * 2.;
        float f = fract(vUv.y * 60. + x * .62 - uTime * 2.4);
        float a = smoothstep(.3, .4, f) * (1. - smoothstep(.82, .92, f));
        vec3 c = mix(vec3(.05, .063, .065), vec3(.84, .57, .22), a);
        c = mix(c, vec3(.62, .66, .65), smoothstep(.82, .9, x));
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  // The two sides of an open fork, each edged in its own colour, with a sign before the split.
  const routeLooks = Object.fromEntries(Object.entries(ROUTES).map(([type, r]) => [type, {
    edge: new THREE.MeshStandardMaterial({ color: r.colour, metalness: 0.25, roughness: 0.6, side: THREE.DoubleSide }),
    wall: rail,
    sign: signBoard(r.name, '#293237', 10.5),
  }]));
  const arrow = signBoard('ROUTE SPLIT', '#293237', 12);
  const postMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  function buildFork(fork) {
    if (!fork.open) { paved((s) => track.inside(s, fork), extras); return; }
    for (const side of [-1, 1]) {
      const type = fork.lanes[side];
      const look = routeLooks[type];
      const probe = (s) => track.lane(Math.max(fork.from + 0.01, Math.min(fork.to - 0.01, s)), side);
      const at = (u, extra = 0) => (s) => { const l = probe(s); return l.centre + u * (l.half + extra); };
      const part = (cols, material) => extras.add(ribbon(track, fork.from + 0.01, fork.to - 0.01, cols, material, { uv: false }).mesh);
      part([-1, -0.33, 0.33, 1].map((u) => [at(u), 0]), road);
      for (const u of [-1, 1]) {
        part([[at(u, -0.6), 0.04], [at(u, 0.15), 0.07]], look.edge);
        const railed = ROUTES[type].rails ? [[fork.from, fork.to]] : [[fork.from, fork.from + 33], [fork.to - 33, fork.to]];
        for (const [a, b] of railed) extras.add(ribbon(track, a + 0.01, b - 0.01, [[at(u), -0.3], [at(u), 0.95]], look.wall, { uv: false }).mesh);
      }
      part([[at(-1), -0.05], [at(0), -1.5]], look.wall);
      part([[at(0), -1.5], [at(1), -0.05]], look.wall);
    }
    const f = track.frame(fork.from - 16);
    const node = new THREE.Group();
    node.position.set(f.x, f.y, f.z);
    node.rotation.y = f.heading;
    const posts = [-1, 1].map((k) => paint(put(new THREE.CylinderGeometry(0.22, 0.28, 11, 8), k * (B + 0.7), 5, 0), '#68747c'));
    posts.push(paint(put(new THREE.BoxGeometry(B * 2 + 2, 0.25, 0.25), 0, 10.6, 0.1), P.cream));
    node.add(new THREE.Mesh(merge(posts), postMaterial));
    for (const side of [-1, 1]) {
      const board = routeLooks[fork.lanes[side]].sign.clone();
      board.position.set(-side * 5.6, 7.4, 0); // local +x is the driver's left
      node.add(board);
    }
    const title = arrow.clone();
    title.position.set(0, 9.5, 0);
    node.add(title);
    extras.add(node);
  }
  const extras = new THREE.Group();
  group.add(extras);
  let built = null;
  let pads = [];
  let ramps = [];
  function rebuild() {
    // Sign geometry is shared between races; road and posts are rebuilt.
    const shared = new Set([arrow.geometry, ...Object.values(routeLooks).map((l) => l.sign.geometry)]);
    extras.traverse((o) => { if (o.geometry && !shared.has(o.geometry)) o.geometry.dispose(); });
    extras.clear();
    built = track.boostPads;
    track.forks.forEach(buildFork);
    pads = track.boostPads.map((pad) => {
      const r = ribbon(track, pad.s, pad.s + pad.length, [[-pad.halfWidth, 0.06], [0, 0.06], [pad.halfWidth, 0.06]].map(([l, h]) => [l + pad.lateral, h]), padMaterial, { uv: false });
      extras.add(r.mesh);
      return { ...r, pad };
    });
    ramps = track.ramps.map((ramp) => {
      const r = ribbon(track, ramp.start, ramp.start + ramp.length, [-ramp.halfWidth, 0, ramp.halfWidth].map((l) => [l + ramp.lateral, 0.05]), rampMaterial, { uv: false });
      extras.add(r.mesh);
      return { ...r, ramp };
    });
  }

  const gantry = createGantry(track, group);

  return {
    group,
    update(game) {
      if (built !== track.boostPads) rebuild();
      for (const r of dynamic) r.update();
      for (const { side, half, alarm } of halves) {
        const state = track.collapseState(side);
        const drop = state === 'gone' ? Math.max(-22, half.position.y - 0.9) : 0;
        half.position.y = state === 'warn' ? Math.sin(clock.value * 40) * 0.14 : drop;
        alarm.visible = state === 'warn' && Math.sin(clock.value * 16) > -0.3;
      }
      for (const p of pads) if (p.pad.sway) p.update(track.padLateral(p.pad) - p.pad.lateral);
      for (const r of ramps) r.update(0, (s, l, k) => track.bankAt(s) * l + k * track.rampAt(r.ramp));
      for (const { chunk, y, phase } of chunks) {
        chunk.position.y = y + Math.sin(clock.value * 0.8 + phase) * 0.8;
        chunk.rotation.set(clock.value * 0.2 + phase, phase, clock.value * 0.15);
      }
      fuelRing.rotation.z = clock.value * 2;
      gantry(game);
    },
  };
}
