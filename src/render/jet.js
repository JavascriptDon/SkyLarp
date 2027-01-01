import * as THREE from 'three';
import { clock, limb, loft, merge, paint, smooth } from './util.js';

const white = '#f1f8ff', dark = '#101a2e', titanium = '#58728e';
const plate = (rows) => loft(rows.map(([z, y, w, h, x = 0]) => ({ z, y, w, h, x, e: 3.5 })), 12);

// Lay out the skin along the span. Paint bands share the same mesh edges
// as the airfoil, including at the tapered ailerons and swept tips.
function airfoil(color) {
  const positions = [], colors = [];
  const sections = [
    // distance from hinge, rise, leading and trailing z, thickness
    [0, 0, 1.26, -1.44, .145],
    [.64, .04, .66, -1.48, .12],
    [1.28, .08, -.06, -1.63, .095],
    [1.46, .10, -.26, -1.68, .09],
    [1.54, .11, -.35, -1.7, .08],
    [1.59, .12, -.407, -1.71, .077],
    [2.12, .22, -1, -1.84, .06],
    [2.32, .29, -1.23, -1.9, .05],
  ];
  // Closed loop around the chord, starting at the trailing edge.
  const contour = [[0, -.3], [0, .3], [.23, .46], [.26, .58], [.79, 1],
    [.92, .8], [1, 0], [.91, -.7], [.76, -.85], [.26, -.55]];
  const rings = sections.map(([x, y, front, back, h]) =>
    contour.map(([u, v]) => [x, y + v * h, back + (front - back) * u]));
  const tint = new THREE.Color();
  for (let i = 0; i < rings.length - 1; i++) {
    const paintBand = [color, color, white, dark, white, color, dark][i];
    const a = rings[i], b = rings[i + 1];
    for (let j = 0; j < contour.length; j++) {
      const k = (j + 1) % contour.length;
      tint.set([dark, titanium, dark, paintBand, paintBand, white, titanium, dark, paintBand, dark][j]);
      for (const v of [a[j], a[k], b[k], a[j], b[k], b[j]]) {
        positions.push(...v);
        colors.push(tint.r, tint.g, tint.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

export function createJet(chassis, kart) {
  const { color, accent } = kart;
  const hot = new THREE.Color(3.8, 4.9, 5.4);
  const neon = new THREE.Color(accent).multiplyScalar(3.4);
  const enamel = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .32, roughness: .29 });
  const led = new THREE.MeshBasicMaterial({ vertexColors: true });
  const jet = new THREE.Group();
  jet.visible = false;
  chassis.add(jet);
  const nose = new THREE.Mesh(merge([
    paint(plate([[0, .37, .41, .21], [.64, .38, .32, .165], [1.58, .365, .054, .055]]), color),
    paint(plate([[.24, .535, .135, .035], [.7, .524, .104, .02], [1.48, .425, .02, .012]]), white),
    paint(limb([0, .365, 1.54], [0, .365, 1.82], .064, .012), titanium),
  ]), enamel);
  nose.position.z = 1.21;
  jet.add(nose);

  // Both halves share geometry. The negative scale mirrors the entire hinge
  // assembly, including the canted stabilizer and the wingtip fairing.
  const wing = new THREE.Group();
  const x = .42;
  const disc = (radius, z) => limb([x, .085, z], [x, .085, z + .048], radius, radius, 24);
  const ring = (radius, z, thickness) =>
    new THREE.TorusGeometry(radius, thickness, 6, 28).translate(x, .085, z);
  const skin = new THREE.Mesh(merge([
    airfoil(color),
    paint(plate([[-2.1, .085, .27, .27, x], [-1.64, .085, .37, .36, x],
      [-.85, .085, .35, .34, x], [.42, .06, .29, .27, x], [1.25, .025, .18, .17, x]]), color),
    paint(disc(.273, -2.14), dark), paint(ring(.263, -2.13, .034), titanium),
    paint(plate([[-2.03, 1.02, .036, .28, .925], [-1.82, .82, .071, .64, .865],
      [-1.45, .77, .065, .63, .835], [-.62, .28, .107, .19, .72]]), color),
    paint(plate([[-2.05, 1.32, .043, .092, .93], [-1.85, 1.46, .084, .075, .87],
      [-1.45, 1.405, .078, .08, .835], [-.62, .46, .106, .055, .72]]), white),
    paint(plate([[-2.12, .39, .044, .105, 2.34], [-1.78, .31, .086, .122, 2.30],
      [-1.19, .30, .061, .08, 2.30], [-.95, .32, .025, .02, 2.29]]), white),
  ]), enamel);
  skin.castShadow = skin.receiveShadow = true;
  const lights = new THREE.Mesh(merge([
    paint(ring(.209, -2.15, .022), neon), paint(disc(.153, -2.165), hot),
    paint(limb([.90, .047, -1.56], [2.24, .265, -1.889], .022, .02, 6), neon),
    paint(limb([.929, .82, -2.035], [.929, 1.25, -2.035], .028, .03, 6), neon),
    paint(limb([2.34, .39, -2.15], [2.34, .39, -2.095], .069), hot),
  ]), led);
  wing.add(skin, lights);
  const other = wing.clone();
  jet.add(wing, other);

  const flame = new THREE.Mesh(paint(
    new THREE.ConeGeometry(.177, 1, 14, 8, true).rotateX(-Math.PI / 2).translate(0, 0, -.5),
    (x, y, z, c) => c.copy(hot).lerp(neon, Math.min(1, -z * 4)).multiplyScalar((1 + z) ** 1.5)),
  new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  flame.position.set(x, .085, -2.166);
  const otherFlame = flame.clone();
  wing.add(flame);
  other.add(otherFlame);

  return function deploy(amount, boost, steer) {
    jet.visible = amount > 0;
    if (!jet.visible) return;
    const span = smooth(.1, 1, amount);
    nose.scale.z = Math.max(.001, smooth(.22, .95, amount));
    const plume = smooth(.43, 1, amount) * (1.42 + .67 * boost + .13 * Math.sin(clock.value * 43 + kart.id));
    flame.scale.z = otherFlame.scale.z = Math.max(.001, plume);
    for (const half of [wing, other]) {
      const side = half === wing ? 1 : -1;
      half.position.set(side * (.35 + .31 * span), .54, -.04);
      half.rotation.set(0, side * (.88 * (1 - span) + .06 * boost), side * .47 * (1 - span) + .038 * steer);
      half.scale.set(side * (.05 + .95 * span), Math.max(.001, span), Math.max(.001, smooth(.08, .8, amount)));
    }
  };
}
