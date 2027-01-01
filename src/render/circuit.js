import * as THREE from 'three';
import { runningSurface } from './deck.js';
import { MEGA_JUMP } from '../game/config.js';
import { ROUTES } from '../game/track.js';
import { PALETTE as P, angleDelta, canvasTexture, clock, instances, merge, paint, put, rng, limb } from './util.js';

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

function createGantry(track, group, gridParent) {
  const f = track.frame(0);
  const gantry = new THREE.Group();
  gantry.position.set(f.x, f.y, f.z);
  gantry.rotation.y = f.heading;
  const metal = [], light = [];
  // Die-cut structural plates with bevels that catch the sun and reflected sky.
  const panel = (points, z, depth, colour, lit = false) => {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(shape, {
      depth, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 2,
    }).translate(0, 0, z - depth / 2);
    (lit ? light : metal).push(paint(g, colour));
  };
  const plate = (x, y, z, w, h, depth, colour, lit = false) => {
    (lit ? light : metal).push(paint(put(new THREE.BoxGeometry(w, h, depth), x, y, z), colour));
  };
  const white = '#d2e3ef', cyan = '#49f3ff', ink = '#162236', silver = '#647c93';
  for (const side of [-1, 1]) {
    const wing = (points, ...args) => panel(points.map(([x, y]) => [side * x, y]), ...args);
    wing([[11.7,-1.2],[13.8,-1.2],[13.8,5.2],[9.1,10.6],[7,10.6],[7,7.2],[9.2,6.7],[11.7,3.8]], 0, 2.1, ink);
    wing([[12.3,1],[13.9,1],[13.9,5.5],[9.4,10.7],[8.1,10.7],[12.3,5.4]], 0, 2.3, white);
    wing([[11.7,1.3],[11.93,1.3],[11.93,5.1],[10.3,7.1],[9.9,7.1],[11.7,4.9]], 0, 2.4, cyan, true);
    plate(side * 12.94, 0.1, 0, 2.6, 2.5, 3.1, silver);
    plate(side * 12.94, 1.12, 0, 2.67, 0.16, 3.18, cyan, true);
    for (let j = 0; j < 4; j++) {
      plate(side * 13.13, 1.8 + j * 0.36, 0, 1.12, 0.18, 2.43, ink);
    }
    for (let j = 0; j < 3; j++) {
      const x = 10.1 + j * 0.92, y = 10.5 - j * 1.08;
      wing([[x,y],[x+0.7,y-0.82],[x+1.2,y-0.82],[x+0.5,y]], 0, 1.25, '#ff652e', true);
    }
  }
  panel([[-10.4,7.2],[-8.2,10.2],[8.2,10.2],[10.4,7.2],[10,6.62],[-10,6.62]], 0, 2.42, ink);
  panel([[-7.6,10.25],[-7.1,10.72],[7.1,10.72],[7.6,10.25]], 0, 1.86, silver);
  plate(0, 10.22, 0, 16.25, 0.105, 2.39, cyan, true);
  plate(0, 6.64, 0, 19.8, 0.11, 2.54, cyan, true);
  panel([[-4.1,6.58],[-3.1,4.84],[3.1,4.84],[4.1,6.58]], 0, 1.68, ink);
  for (const x of [-2.1, 0, 2.1]) {
    metal.push(paint(put(new THREE.TorusGeometry(0.68, 0.075, 8, 32), x, 5.7, -0.9), silver));
  }
  const frame = new THREE.Mesh(merge(metal), new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: 0.63, roughness: 0.31,
  }));
  frame.castShadow = frame.receiveShadow = true;
  gantry.add(frame, new THREE.Mesh(merge(light), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));

  const sign = canvasTexture(2048, 320, (c, w, h) => {
    c.fillStyle = '#0b1628';
    c.fillRect(0, 0, w, h);
    c.translate(w / 2, h / 2);
    c.transform(1, 0, -0.22, 1, 0, 0);
    for (const side of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        c.fillStyle = ['#ff6739', '#dffaff', '#5cedff'][j];
        c.fillRect(side * (714 + j * 71) - 24, -90, 48, 180);
      }
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '900 239px Arial, sans-serif';
    c.fillStyle = '#f4fcff';
    c.fillText('SKYLARP', -139, 12, 1000);
    c.fillStyle = '#46e9ff';
    c.fillText('GP', 511, 12, 263);
  });
  const board = new THREE.Mesh(merge([
    put(new THREE.PlaneGeometry(16.6, 2.59), 0, 8.41, -1.27, 0, Math.PI), put(new THREE.PlaneGeometry(16.6, 2.59), 0, 8.41, 1.27),
  ]), new THREE.MeshBasicMaterial({ map: sign, toneMapped: false }));
  gantry.add(board);

  const lamps = [0, 1, 2].map((i) => {
    const material = new THREE.MeshBasicMaterial({ color: '#3a1f33', toneMapped: false });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.61, 20, 14).scale(1, 1, 0.5), material);
    lamp.position.set(2.1 - i * 2.1, 5.7, -0.95); // the driver's left is +x here, so lamps fill left to right
    gantry.add(lamp);
    return material;
  });
  group.add(gantry);

  // Chequered line and grid boxes painted on the road.
  const chequer = canvasTexture(448, 64, (c) => {
    for (let x = 0; x < 14; x++) for (let y = 0; y < 2; y++) { c.fillStyle = (x + y) % 2 ? P.ink : P.cream; c.fillRect(x * 32, y * 32, 32, 32); }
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
  gridParent.add(grid);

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

const edgeColor = (c, s) => c.set(Math.floor(s / 6) % 4 === 0 ? '#ff823c' : '#67e9ff');
const deckV = (track, s) => s / track.length * Math.round(track.length / 28);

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
function ribbon(track, from, to, cols, material, { uv = true, decal = false } = {}) {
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
      const u = uv ? (l / track.halfWidth + 1) / 2 : j / (cols.length - 1);
      uvs.set([u, decal ? i / (rows - 1) : deckV(track, s)], k * 2);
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
    c.fillStyle = '#101f34';
    c.fillRect(0, 0, w, h);
    c.fillStyle = colour;
    c.fillRect(0, 0, 20, h);
    c.fillRect(w - 20, 0, 20, h);
    c.fillRect(0, h - 10, w, 10);
    c.fillStyle = '#effbff';
    c.font = 'italic 900 87px Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, w / 2, h / 2 + 6, w - 60);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(width, width * 0.156).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
}

export function createCircuit(track) {
  const root = new THREE.Group();
  const menuDeck = new THREE.Group();
  const group = new THREE.Group();
  root.add(group, menuDeck);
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
  const road = runningSurface();
  const iceMap = roadTexture('#92c5dc', ['#f2f5ef', '#d6e2e1', '#8eaaad']);
  const ice = new THREE.MeshStandardMaterial({ map: iceMap, color: '#dce7ff', roughness: 0.19, metalness: 0.08 });
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 2, 2), vertexColors: true, side: THREE.DoubleSide, toneMapped: false });
  const rail = new THREE.MeshStandardMaterial({ color: '#65778e', metalness: 0.74, roughness: 0.35, side: THREE.DoubleSide });
  const hull = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.53, roughness: 0.43, side: THREE.DoubleSide });
  const shoulderMap = canvasTexture(256, 512, (c, w, h) => {
    c.fillStyle = '#192331';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#46586c';
    c.fillRect(39, 2, 208, 508);
    c.fillStyle = '#23303f';
    c.fillRect(64, 14, 155, 484);
    c.fillStyle = '#121d2c';
    for (let i = 0; i < 24; i++) c.fillRect(76, 21 + i * 20, 131, 12);
    c.fillStyle = '#bad1dd';
    c.fillRect(45, 5, 5, h - 10);
    c.fillRect(228, 5, 5, h - 10);
    // Baked cyan spill from the edge light.
    const wash = c.createLinearGradient(0, 0, 128, 0);
    wash.addColorStop(0, '#2ecbff');
    wash.addColorStop(1, 'rgba(9,152,225,0)');
    c.fillStyle = wash;
    c.fillRect(0, 0, 128, h);
  }, { repeat: true });
  const shoulder = new THREE.MeshStandardMaterial({ map: shoulderMap, roughness: 0.51, metalness: 0.4, side: THREE.DoubleSide });

  const roadProfile = () => [[-W, 0], [-W / 2, 0], [0, 0], [W / 2, 0], [W, 0]];
  /** Batch all static runs by material, leaving the re-rolled forks independent. */
  function paved(test, parent) {
    const batches = new Map();
    const batch = (material, geometry) => {
      if (!batches.has(material)) batches.set(material, []);
      batches.get(material).push(geometry);
    };
    for (const [type, material] of [['road', road], ['ice', ice]]) {
      for (const [from, count] of runs(track, (s) => test(s) && track.surfaceAt(s) === type)) {
        batch(material, sweep(track, from, count, roadProfile, { uv: (s, l) => [(l + W) / (2 * W), deckV(track, s)] }));
      }
    }
    for (const [from, count] of runs(track, test)) {
      for (const side of [-1, 1]) {
        const strip = (material, list, options) => {
          const pts = list.map(([l, h]) => [l * side, h]);
          if (side < 0) pts.reverse();
          batch(material, sweep(track, from, count, () => pts, options));
        };
        strip(shoulder, [[W, -0.02], [B, -0.02]], { uv: (s, l) => [(Math.abs(l) - W) / (B - W), s / 9] });
        strip(glow, [[W - 0.1, 0.035], [W + 0.15, 0.06]], { color: (c) => c.set('#61eeff') });
        strip(hull, [[W + 0.19, 0.055], [W + 0.58, 0.09]], {
          hard: true, color: (c, v) => c.set(v.k % 4 < 2 ? '#e0f0ff' : '#293a4f'),
        });
        strip(hull, [[B, -0.3], [B, 0.72], [B + 0.36, 1.19], [B + 0.66, 1.19], [B + 0.28, -1.2]], {
          hard: true, color: (c, v) => {
            const face = side > 0 ? v.j : 3 - v.j;
            const stripe = v.k % 8 === 0;
            c.set([stripe ? '#ff6530' : '#344762', stripe ? '#ff9134' : '#bdcfdf', '#72889a', '#29354a'][face]);
          },
        });
        strip(glow, [[B - 0.025, 0.43], [B - 0.025, 0.65]], {
          hard: true, color: (c, v) => c.set(v.k % 8 === 0 ? '#ff7338' : '#35d6ff'),
        });
        strip(glow, [[B + 0.36, -1.19], [B + 0.46, -0.98]], { color: (c) => c.set('#31aaff') });
      }
      batch(hull, sweep(track, from, count, () => [[B + 0.28, -1.2], [0, -1.8], [-B - 0.28, -1.2]],
        { color: (c) => c.set('#253248') }));
    }
    for (const [material, geometries] of batches) {
      const mesh = new THREE.Mesh(merge(geometries), material);
      mesh.receiveShadow = material !== glow;
      parent.add(mesh);
    }
  }
  const fixed = (s) => !moving(s) && !gap(s) && !forked(s);
  paved(fixed, group);
  // A depth cutoff can slice through a nearby flyover. Select only the
  // continuous grid approach by track distance for the menu camera.
  const onGrid = s => s < 18 || s > track.length - 96;
  paved(s => onGrid(s) && fixed(s), menuDeck);
  const uprights = [], reflectors = [], crossmembers = [], markers = [];
  for (let s = 0; s < track.length; s += 8) {
    if (!fixed(s)) continue;
    const f = track.frame(s);
    const rx = Math.atan2(f.upZ, f.upY);
    // Face chevrons into the apex from the outer rail of tight turns.
    const turn = angleDelta(track.frame(s - 7).heading, track.frame(s + 7).heading);
    if (Math.abs(turn) > 0.28 && s % 16 === 0 && !(track.loop && track.inside(s, track.loop))) {
      const side = Math.sign(turn);
      const p = track.pointAt(s, side * (B + 1.1));
      const ry = f.heading - side * 0.68;
      const mount = track.pointAt(s, side * (B + 0.7));
      uprights.push({ ...mount, ry: f.heading, y: mount.y + 0.2, sx: 1.36, sy: 0.4, sz: 0.4 });
      uprights.push({ ...p, ry, y: p.y + 0.7, sx: 0.29, sy: 3.3, sz: 0.29 });
      markers.push({ ...p, ry, y: p.y + 2.36, rz: side > 0 ? Math.PI : 0 });
    }
    crossmembers.push({ x: f.x, y: f.y - 1.35 * f.upY, z: f.z - 1.35 * f.upZ, rx, ry: f.heading, rz: -track.bankAt(s), sx: B * 2, sy: 0.63, sz: 0.52 });
    for (const side of [-1, 1]) {
      const p = track.pointAt(s, side * B);
      uprights.push({ grid: onGrid(s), x: p.x, y: p.y - 0.05 * f.upY, z: p.z - 0.05 * f.upZ, rx, ry: f.heading, sx: 0.38, sy: 2.5, sz: 0.34 });
      reflectors.push({ grid: onGrid(s), x: p.x, y: p.y + 1.14 * f.upY, z: p.z + 1.14 * f.upZ, rx, ry: f.heading, sx: 0.35, sy: 0.22, sz: 0.9 });
    }
  }
  const billet = new THREE.BoxGeometry();
  const beacon = new THREE.MeshStandardMaterial({ color: '#85edff', emissive: '#26bcff', emissiveIntensity: 3.5 });
  group.add(instances(billet, rail, [...uprights, ...crossmembers], { cast: true, receive: true }),
    instances(billet, beacon, reflectors));
  menuDeck.add(instances(billet, rail, uprights.filter(p => p.grid), { cast: true, receive: true }),
    instances(billet, beacon, reflectors.filter(p => p.grid)));
  const marker = canvasTexture(512, 224, (c, w, h) => {
    c.fillStyle = '#0d1528';
    c.fillRect(0, 0, w, h);
    c.lineWidth = 44;
    c.strokeStyle = '#ff942c';
    for (const x of [47, 204, 361]) {
      c.beginPath();
      c.moveTo(x, 32); c.lineTo(x + 80, 112); c.lineTo(x, 192);
      c.stroke();
    }
  });
  group.add(instances(new THREE.BoxGeometry(4.3, 1.88, 0.4), new THREE.MeshBasicMaterial({
    map: marker, color: new THREE.Color(2, 2, 2),
  }), markers));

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
    c.fillStyle = '#ff8d25';
    c.fillRect(0, 0, 256, 256);
    c.strokeStyle = '#192030';
    c.lineWidth = 32;
    for (let y = -60; y < 340; y += 84) { c.beginPath(); c.moveTo(20, y + 70); c.lineTo(128, y); c.lineTo(236, y + 70); c.stroke(); }
  }, { repeat: true });
  const rampMaterial = new THREE.MeshBasicMaterial({ map: rampMap, side: THREE.DoubleSide, toneMapped: false });
  const decalUV = { uv: false, decal: true };
  live(jump.lip - MEGA_JUMP.rampLength, jump.lip - 0.05, [-B, -5.75, 0, 5.75, B].map((l) => [l, 0.03]), rampMaterial, decalUV);
  // Snapped-off chunks drifting in the gap.
  const random = rng(99);
  const chunks = [];
  for (let i = 0; i < 16; i++) {
    const s = jump.lip + (i < 8 ? random() * 7 : jump.length - random() * 7);
    const q = track.pointAt(s, (random() - 0.5) * 2 * W);
    const chunk = add(new THREE.DodecahedronGeometry(0.5 + random() * 1.3, 0), rail);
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
  arch(jump.fuel, 'BOOST FUEL', '#ffad24');
  arch(jump.lip - 30, 'MEGA JUMP - BOOST NOW', '#ff702b');
  arch(bridge.from - 14, 'ZERO-G CAUSEWAY', '#31daff');
  arch(collapse.from - 14, 'ROAD COLLAPSES', '#ff702b');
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
    add(merge(girders), new THREE.MeshStandardMaterial({ color: '#9aa9c9', metalness: 0.5, roughness: 0.4 }), true);
  }
  const fuelRing = add(new THREE.TorusGeometry(5.5, 0.35, 10, 40), new THREE.MeshBasicMaterial({ color: '#5afffa', toneMapped: false }));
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
        float f = fract(vUv.y * 3. + x * .62 - uTime * 2.4);
        float a = smoothstep(.3, .4, f) * (1. - smoothstep(.82, .92, f));
        vec3 c = mix(vec3(.017, .027, .075), vec3(1.9, .4, .025), a);
        c = mix(c, vec3(1.2, .84, .35), smoothstep(.82, .9, x));
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  // The two sides of an open fork, each edged in its own colour, with a sign before the split.
  const routeLooks = Object.fromEntries(Object.entries(ROUTES).map(([type, r]) => [type, {
    edge: new THREE.MeshStandardMaterial({ color: r.colour, emissive: { turbo: '#ff7a15', loot: '#09cdfa', bouncy: '#de6bff' }[type], metalness: 0.25, roughness: 0.6, side: THREE.DoubleSide }),
    wall: rail,
    sign: signBoard(r.name, '#31daff', 10.5),
  }]));
  const arrow = signBoard('ROUTE SPLIT', '#31daff', 12);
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
      const r = ribbon(track, pad.s, pad.s + pad.length, [[-pad.halfWidth, 0.06], [0, 0.06], [pad.halfWidth, 0.06]].map(([l, h]) => [l + pad.lateral, h]), padMaterial, decalUV);
      extras.add(r.mesh);
      return { ...r, pad };
    });
    ramps = track.ramps.map((ramp) => {
      const r = ribbon(track, ramp.start, ramp.start + ramp.length, [-ramp.halfWidth, 0, ramp.halfWidth].map((l) => [l + ramp.lateral, 0.05]), rampMaterial, decalUV);
      extras.add(r.mesh);
      return { ...r, ramp };
    });
  }

  const gantry = createGantry(track, group, root);

  return {
    group: root,
    roadMaterials: [road, ice],
    update(game) {
      menuDeck.visible = game.state === 'menu';
      group.visible = !menuDeck.visible;
      if (menuDeck.visible) return;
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
