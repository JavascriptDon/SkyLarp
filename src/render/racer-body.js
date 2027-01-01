import * as THREE from 'three';
import { canvasTexture, limb, loft, merge, paint, put } from './util.js';

const white = '#f2f8ff', carbon = '#10192b', alloy = '#617083', silver = '#c7d3e0';
const sides = [-1, 1];
const numbers = ['07', '12', '23', '31', '48', '64'];
const halfPi = Math.PI / 2;

const box = (w, h, d, ...pose) => put(new THREE.BoxGeometry(w, h, d), ...pose);
const disc = (radius, depth, ...pose) => put(new THREE.CylinderGeometry(radius, radius, depth, 24), ...pose);
const oval = (w, h, d, ...pose) => put(new THREE.SphereGeometry(1, 16, 10).scale(w, h, d), ...pose);
const ring = (r, t, ...pose) => put(new THREE.TorusGeometry(r, t, 6, 28), ...pose);
// Cross sections, from tail to nose: longitudinal position, height, half-width, half-depth, offset.
const panel = (...rows) => loft(rows.map(([z, y, w, h, x = 0]) => ({ z, y, w, h, x, e: 4.5 })), 16);

// Batch fixed details by surface finish. Helmet and chassis have separate pivots.
function surfaces() {
  const enamel = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.3, metalness: 0.24, clearcoat: 0.85, clearcoatRoughness: 0.16,
  });
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.66 });
  const diode = new THREE.MeshBasicMaterial({ vertexColors: true });
  return { enamel, metal, diode };
}

function batch(parent, material) {
  const parts = [];
  return {
    add(tint, ...shapes) { for (const g of shapes) parts.push(paint(g, tint)); },
    finish() {
      const mesh = new THREE.Mesh(merge(parts), material);
      mesh.castShadow = mesh.receiveShadow = !material.isMeshBasicMaterial;
      parent.add(mesh);
      return mesh;
    },
  };
}

// Thin translucent silicone covering the pressure suit. Approximate single scattering
// with wrapped diffuse and a forward lobe, evaluated per shadowed light in view space.
function suitMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66 });
  mat.onBeforeCompile = (shader) => {
    const lights = THREE.ShaderChunk.lights_fragment_begin.replaceAll(
      /RE_Direct\( directLight,[^;]+;/g, `$&
      {
        float nl = dot(geometryNormal, directLight.direction);
        float wrap = max((nl + 0.38) / 1.38, 0.0) - max(nl, 0.0);
        vec3 bent = normalize(directLight.direction + 0.45 * geometryNormal);
        float through = pow(max(0.0, dot(geometryViewDir, -bent)), 5.0);
        vec3 scatter = (0.55 * wrap + 0.34 * through) * vec3(1.0, 0.68, 0.51);
        reflectedLight.directDiffuse += scatter * directLight.color * BRDF_Lambert(material.diffuseColor);
      }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', lights);
  };
  return mat;
}

function pilot(chassis, kart, finish, neon) {
  const { id, color } = kart;
  const suit = batch(chassis, suitMaterial());
  const gear = batch(chassis, finish.metal);
  suit.add(white, oval(0.36, 0.45, 0.29, 0, 0.92, -0.31), ring(0.265, 0.065, 0, 1.22, -0.29, halfPi));
  gear.add(carbon,
    panel([-0.77, 0.83, 0.28, 0.34], [-0.64, 0.87, 0.39, 0.4], [-0.49, 0.83, 0.39, 0.35]),
    limb([0, 0.49, 0.55], [0, 1, 0.28], 0.055),
    ring(0.245, 0.04, 0, 1, 0.26, -0.6),
    panel([0.15, 0.956, 0.11, 0.072], [0.32, 0.965, 0.126, 0.06]));
  gear.add(alloy, box(0.162, 0.064, 0.04, 0, 0.98, 0.322));
  suit.add(color, box(0.059, 0.024, 0.042, 0, 0.98, 0.33));
  for (const s of sides) {
    const shoulder = [s * 0.31, 1.08, -0.25];
    const elbow = [s * 0.43, 0.91, 0.015];
    const glove = [s * 0.24, 1.02, 0.26];
    gear.add(carbon, limb([s * 0.22, 1.17, -0.11], [s * 0.12, 0.77, 0], 0.052, 0.046, 8),
      oval(0.109, 0.097, 0.108, ...glove), oval(0.052, 0.054, 0.075, s * 0.17, 1.055, 0.28));
    gear.add(alloy, limb([s * 0.085, 0.969, 0.262], [s * 0.245, 1, 0.26], 0.027));
    // Meet the cuff and shoulder at transverse seams instead of interpenetrating cylinders.
    const arm = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    const upper = t => arm(shoulder, elbow, t);
    const lower = t => arm(elbow, glove, t);
    suit.add(white, oval(0.121, 0.121, 0.121, ...elbow),
      limb(upper(0.42), elbow, 0.128, 0.12, 24), limb(elbow, lower(0.39), 0.12, 0.113, 24),
      oval(0.07, 0.053, 0.068, s * 0.262, 1.076, 0.297));
    suit.add(color, oval(0.153, 0.148, 0.15, ...shoulder), limb(shoulder, upper(0.38), 0.151, 0.14, 24),
      limb(lower(0.39), lower(0.57), 0.113, 0.11, 24));
    gear.add(carbon, limb(upper(0.38), upper(0.42), 0.14, 0.129, 24),
      limb(lower(0.57), lower(0.72), 0.111, 0.098, 24),
      disc(0.074, 0.028, s * 0.548, 0.91, 0.015, 0, 0, halfPi));
    gear.add(silver, disc(0.04, 0.031, s * 0.552, 0.91, 0.015, 0, 0, halfPi),
      limb(lower(0.605), lower(0.643), 0.113, 0.11, 24));
  }
  suit.finish();
  gear.finish();

  const head = new THREE.Group();
  head.position.set(0, 1.64, -0.26);
  chassis.add(head);
  const shell = batch(head, finish.enamel), hardware = batch(head, finish.metal), leds = batch(head, finish.diode);
  // Adjacent spherical segments share their boundary positions and normals.
  const bands = [[0, 0.28, 0.34, 0.41], [-0.485, -0.255, 0.255, 0.485], [-0.31, 0.31]][id % 3];
  let start = -halfPi;
  [...bands, halfPi].forEach((end, i) => {
    const arc = end - start;
    shell.add(i % 2 ? white : color, new THREE.SphereGeometry(0.49, 40, Math.ceil(arc * 10),
      0, Math.PI * 2, halfPi + start, arc).rotateZ(halfPi));
    start = end;
  });
  hardware.add(carbon, ring(0.293, 0.045, 0, -0.37, 0, halfPi),
    panel([-0.506, -0.04, 0.19, 0.065], [-0.43, -0.04, 0.245, 0.103]));
  leds.add(neon, box(0.29, 0.028, 0.012, 0, -0.04, -0.51));

  // A curved panoramic faceplate, recessed inside a dark gasket and a pale ceramic brow.
  const glass = (r, arc, height, theta) =>
    new THREE.SphereGeometry(r, 36, 14, halfPi - arc, arc * 2, theta, height).scale(1, 1, 1.095);
  hardware.add(carbon, glass(0.506, 1.44, 1.19, 0.946));
  shell.add(white, glass(0.514, 1.365, 0.095, 0.935));
  const visor = new THREE.Mesh(glass(0.517, 1.325, 1.005, 1.035),
    new THREE.MeshPhysicalMaterial({
      color: ['#06213a', '#39220f', '#351333', '#082d2c', '#22173e', '#0f2245'][id],
      metalness: 0.47, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.095, envMapIntensity: 0.55,
    }));
  head.add(visor);
  const eyes = batch(head, finish.diode);
  for (const s of sides) {
    const x = s * 0.485;
    hardware.add(carbon, disc(0.17, 0.09, x, 0, 0.005, 0, 0, halfPi),
      limb([s * 0.104, -0.301, 0.376], [s * 0.213, -0.272, 0.349], 0.021, 0.014));
    shell.add(white, disc(0.133, 0.05, s * 0.541, 0, 0.005, 0, 0, halfPi));
    hardware.add(alloy, disc(0.082, 0.014, s * 0.57, 0, 0.005, 0, 0, halfPi));
    leds.add(neon, ring(0.092, 0.013, s * 0.571, 0, 0.005, 0, halfPi));
    const slant = [0.16, -0.32, 0, 0.35, 0.48, -0.16][id];
    eyes.add(neon, oval(0.038, 0.092, 0.022, s * 0.147, 0.014, 0.549, 0, s * 0.3, -s * slant));
    if (id === 2 || id === 4) shell.add(color, panel(
      [-0.24, 0.428, 0.026, 0.115, s * 0.315], [0.12, 0.317, 0.089, 0.052, s * 0.28]));
  }
  if (id === 1 || id === 5) {
    hardware.add(alloy, limb([-0.5, 0.01, 0], [-0.53, 0.44, -0.16], 0.02, 0.012));
    leds.add(neon, oval(0.046, 0.046, 0.046, -0.53, 0.44, -0.16));
  }
  shell.finish();
  hardware.finish();
  leds.finish();
  return { head, eyes: eyes.finish() };
}

// Project one livery atlas directly onto the curved panels. The paint stays flush
// through the changes in slope of the nose and wraps over the aerofoil leading edge.
function livery(chassis, id, color) {
  const resolution = id === 0 ? 1024 : 512;
  const map = canvasTexture(resolution, resolution, c => {
    c.scale(resolution / 1024, resolution / 1024);
    c.fillStyle = color;
    c.fillRect(0, 0, 1024, 1024);
    c.fillStyle = white;
    c.fillRect(394, 273, 236, 339);
    c.fillRect(370, 273, 10, 280);
    c.fillRect(644, 273, 10, 280);
    c.fillStyle = carbon;
    c.textAlign = 'center';
    c.font = 'italic 900 140px Arial, sans-serif';
    c.fillText(numbers[id], 506, 391, 210);
    c.font = '900 25px Arial, sans-serif';
    c.fillText('ORBITAL', 512, 426);
    c.fillRect(394, 453, 236, 13);
    c.fillRect(394, 474, 236, 6);
    for (const s of sides) {
      c.save();
      c.translate(512, 736);
      c.transform(s, 0, -0.38 * s, 1, 0, 0);
      c.fillStyle = carbon;
      c.fillRect(176, -100, 96, 200);
      c.fillStyle = white;
      c.fillRect(272, -100, 73, 200);
      c.fillRect(368, -100, 20, 200);
      c.restore();
    }
    c.fillStyle = carbon;
    c.fillRect(0, 860, 1024, 164);
    c.fillStyle = white;
    c.font = 'italic 900 118px Arial, sans-serif';
    c.fillText('SKYLARP', 512, 982, 600);
  });
  function project(g, uvAt) {
    const p = g.attributes.position;
    const uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
    for (let i = 0; i < p.count; i++) {
      const [x, y] = uvAt(p.getX(i), p.getY(i), p.getZ(i));
      uv.setXY(i, x / 1024, 1 - y / 1024);
    }
    g.setAttribute('uv', uv);
    return g;
  }
  const nose = panel([0.12, 0.515, 0.52, 0.25], [0.48, 0.565, 0.6, 0.29], [0.76, 0.55, 0.54, 0.29],
    [1.36, 0.402, 0.392, 0.198], [1.69, 0.322, 0.349, 0.116], [1.788, 0.3, 0.198, 0.068]);
  const foil = panel([-1.72, 1.216, 1.095, 0.066], [-1.25, 1.06, 1.095, 0.066]);
  const brand = box(0.856, 0.17, 0.067, 0, 1.188, -1.705);
  const mesh = new THREE.Mesh(merge([
    project(nose, (x, y, z) => [512 + 658 * x, 12 + 324 * z]),
    project(foil, (x, y, z) => [512 + 410 * x, 736 + 365 * (z + 1.485)]),
    project(brand, (x, y) => [512 - 840 * x, 942 - 760 * (y - 1.188)]),
  ]), new THREE.MeshPhysicalMaterial({
    map, roughness: 0.3, metalness: 0.24, clearcoat: 0.85, clearcoatRoughness: 0.16,
  }));
  mesh.castShadow = mesh.receiveShadow = true;
  chassis.add(mesh);
}

export function racerBody(chassis, kart, neon) {
  const { color, id } = kart;
  const finish = surfaces();
  const paintwork = batch(chassis, finish.enamel), frame = batch(chassis, finish.metal), lights = batch(chassis, finish.diode);
  const lamp = new THREE.Color('#befbff').multiplyScalar(3.8);
  const tail = new THREE.Color('#ff1b06').multiplyScalar(4.2);
  frame.add(carbon,
    panel([-1.49, 0.285, 0.63, 0.1], [-0.4, 0.245, 0.89, 0.085], [0.44, 0.245, 1.01, 0.085], [1.46, 0.218, 0.55, 0.064]),
    panel([1.375, 0.205, 0.54, 0.038], [1.49, 0.192, 1.16, 0.05], [1.68, 0.16, 1.03, 0.045], [1.87, 0.155, 0.53, 0.038]),
    panel([-1.56, 0.6, 0.55, 0.29], [-1.05, 0.61, 0.66, 0.37], [-0.53, 0.58, 0.62, 0.31]),
    limb([-1, 0.42, -0.95], [1, 0.42, -0.95], 0.075));
  paintwork.add(color, panel([-1.51, 0.845, 0.42, 0.07], [-1.08, 0.746, 0.6, 0.28], [-0.68, 0.72, 0.49, 0.305]));
  for (const s of sides) {
    lights.add(tail, box(0.542, 0.046, 0.017, s * 0.735, 1.22, -1.723));
    frame.add(alloy,
      limb([s * 0.37, 0.48, 0.69], [s * 0.947, 0.38, 1.02], 0.042),
      limb([s * 0.31, 0.27, 1.32], [s * 0.947, 0.38, 1.02], 0.042),
      limb([s * 0.38, 0.83, -1.21], [s * 0.58, 1.13, -1.53], 0.048));
    paintwork.add(color,
      panel([-1.79, 1.205, 0.047, 0.165, s * 1.084], [-1.43, 1.145, 0.066, 0.193, s * 1.084],
        [-1.145, 1.068, 0.038, 0.065, s * 1.084]),
      panel([1.424, 0.298, 0.105, 0.143, s * 1.071], [1.65, 0.27, 0.118, 0.094, s * 1.004], [1.8, 0.219, 0.075, 0.039, s * 0.91]),
      panel([1.418, 0.316, 0.375, 0.11, s * 0.66], [1.62, 0.284, 0.432, 0.081, s * 0.649], [1.819, 0.215, 0.295, 0.031, s * 0.52]),
      panel([-0.59, 0.481, 0.132, 0.18, s * 0.582], [-0.355, 0.522, 0.28, 0.252, s * 0.674],
        [0.215, 0.531, 0.32, 0.252, s * 0.735], [0.55, 0.49, 0.238, 0.17, s * 0.736]),
      panel([0.595, 0.65, 0.102, 0.05, s * 0.55], [0.97, 0.61, 0.144, 0.111, s * 0.534],
        [1.414, 0.452, 0.175, 0.09, s * 0.482], [1.66, 0.366, 0.102, 0.048, s * 0.42]));
    paintwork.add(white,
      panel([-0.39, 0.44, 0.121, 0.068, s * 0.83], [0.222, 0.48, 0.157, 0.073, s * 0.906], [0.52, 0.498, 0.11, 0.065, s * 0.87]));
    // Each sidepod feeds the rear turbine. Segmented headlights flank the prow.
    frame.add(carbon, box(0.4, 0.174, 0.052, s * 0.732, 0.468, 0.546, -0.12),
      box(0.645, 0.092, 0.169, s * 0.663, 0.338, 1.623, 0.29, s * 0.206));
    lights.add(neon, limb([s * 0.859, 0.27, -0.4], [s * 1.013, 0.27, 0.436], 0.023),
      box(0.062, 0.129, 0.023, s * 1.078, 1.202, -1.79));
    for (let i = 0; i < 3; i++) {
      frame.add(carbon, box(0.23, 0.033, 0.054, s * 0.722, 0.776, -0.18 + 0.108 * i, -0.21, s * 0.24));
      lights.add(lamp, box(0.158, 0.046, 0.045, s * (0.492 + i * 0.183), 0.33, 1.755 - i * 0.038, 0.29, s * 0.206));
    }
    const x = s * 0.3;
    frame.add(alloy, limb([x, 0.6, -1.39], [x, 0.6, -1.68], 0.255, 0.216, 20));
    frame.add(carbon, disc(0.203, 0.04, x, 0.6, -1.69, halfPi));
    frame.add(silver, ring(0.201, 0.013, x, 0.6, -1.706));
    lights.add(neon, ring(0.157, 0.023, x, 0.6, -1.713));
    lights.add(lamp, disc(0.094, 0.017, x, 0.6, -1.713, halfPi));
    for (let i = 0; i < 3; i++) frame.add(carbon, box(0.035, 0.159, 0.46, s * (0.078 + 0.193 * i), 0.212, -1.404, 0.14));
  }
  frame.finish();
  paintwork.finish();
  lights.finish();
  livery(chassis, id, color);
  return pilot(chassis, kart, finish, neon);
}
