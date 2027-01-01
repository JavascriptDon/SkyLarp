import * as THREE from 'three';
import { clock, merge, paint, put, rng } from './util.js';
import { SUN } from './sky.js';

const RADIUS = 63;
const BORE = 18;
const HALF = Math.sqrt(RADIUS ** 2 - BORE ** 2);
const TAU = Math.PI * 2;
const cores = {
  ring: [3.9, .38, .022],
  velocity: [.028, 2.46, .68],
  loop: [2.26, .11, 2.58],
};

// Cut matching polar openings in the crust and connect them with an inward
// facing rock surface. The bore widens into a cavern in the middle.
function rock(heat) {
  const cut = Math.asin(BORE / RADIUS);
  const outer = new THREE.SphereGeometry(RADIUS, 128, 80, 0, TAU, cut, Math.PI - 2 * cut);
  const inner = new THREE.CylinderGeometry(BORE, BORE, 2 * HALF, 128, 80, true);
  for (const g of [outer, inner]) {
    g.rotateX(Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const gap = HALF - Math.abs(z);
      const rough = Math.cos(.23*x + .66*y) * Math.sin(.67*z + .21*x)
        + .46 * Math.cos(x*1.7 + .75*z) * Math.sin(y*1.84);
      const scale = g === outer ? 1 + rough * .008 * Math.min(1, gap / 5)
        : 1 + (3 + rough * 1.6) * Math.sin(Math.PI * gap / 30) ** 2 / BORE
          + .48 * Math.exp(-z*z / 130) * Math.min(1, gap);
      p.setXYZ(i, x * scale, y * scale, g === outer ? z * scale : z);
    }
    g.computeVertexNormals();
  }
  const random = rng(81346);
  const field = new THREE.Data3DTexture(Uint8Array.from({ length: 64 ** 3 }, () => random() * 256), 64, 64, 64);
  field.wrapS = field.wrapT = field.wrapR = THREE.RepeatWrapping;
  field.format = THREE.RedFormat;
  field.minFilter = field.magFilter = THREE.LinearFilter;
  field.needsUpdate = true;
  const material = new THREE.ShaderMaterial({
    uniforms: { field: { value: field }, heat: { value: heat }, time: clock, sun: { value: SUN } },
    vertexShader: `
      varying vec3 p, n, eye;
      void main() {
        p = position;
        vec4 world = modelMatrix * vec4(position, 1.);
        eye = cameraPosition - world.xyz;
        n = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      varying vec3 p, n, eye;
      uniform sampler3D field;
      uniform vec3 heat, sun;
      uniform float time;
      float noiseAt(vec3 q) { return texture(field, q / 64.).x - .5; }
      float relief(vec3 q) {
        return noiseAt(q) + .52*noiseAt(2.17*q) + .29*noiseAt(4.7*q)
          + .16*noiseAt(9.81*q) + .075*noiseAt(22.2*q);
      }
      void main() {
        #ifdef BORE_INTERIOR
          vec3 N = -normalize(n);
          float core = exp(-.006*p.z*p.z);
          vec3 q = p * vec3(.26,.26,.104);
        #else
          vec3 N = normalize(n);
          float core = .0;
          vec3 q = p * .092;
        #endif
        float ridge = relief(q);
        float rock = relief(q * 4.7 + ridge);
        float strata = .56 + .39*ridge + .34*rock + .11*noiseAt(p*3.);
        float seam = abs(ridge + .17*rock + .07);
        float flow = exp(-seam * (47. - 32.*core));
        float pulse = .86 + .14*sin(time*2.5 + p.z*.26 + rock*6.);
        vec3 color = vec3(.24,.28,.37) * strata*strata;
        #ifdef BORE_INTERIOR
          color *= .59;
          color += heat * (.035 + .19*core + flow*pulse) * (.46 + strata);
          color += vec3(1.,.78,.42) * flow*flow * (.49 + core);
        #else
          float day = max(.0, dot(N,sun));
          float rim = 1. - max(.0, dot(N, normalize(eye)));
          color *= vec3(.13,.21,.43) + 1.76*day;
          color += heat * (.014 + .68*flow*pulse) * (.23 + strata);
          color += vec3(.29,.63,1.48) * pow(rim,3.5) * (.32 + day);
          color += heat * .28*pow(rim,8.);
        #endif
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const cavern = new THREE.ShaderMaterial({
    uniforms: material.uniforms, vertexShader: material.vertexShader, fragmentShader: material.fragmentShader,
    side: THREE.BackSide, defines: { BORE_INTERIOR: 1 },
  });
  material.addEventListener('dispose', () => field.dispose());
  return [new THREE.Mesh(outer, material), new THREE.Mesh(inner, cavern)];
}

// Segmented pressure collars, radial locks and illuminated spines mark the
// boundaries of the navigable cylinder without touching the slalom course.
function collars(heat) {
  const metal = [], emit = [];
  const ice = new THREE.Color(.31, 1.76, 3.8);
  const steel = '#42506a', silver = '#abbac9';
  for (const z of [-HALF, -30, 0, 30, HALF]) {
    const end = Math.abs(z) === HALF;
    const ring = (r, width, offset = 0) => new THREE.TorusGeometry(r, width, 8, 96).translate(0, 0, z + offset);
    metal.push(paint(ring(18, .81), steel));
    emit.push(paint(ring(17.15, .085), end ? ice : heat));
    if (end) {
      metal.push(paint(ring(20.4, .34), silver));
      emit.push(paint(ring(19.84, .18), heat));
    }
    for (let j = 0; j < 32; j++) {
      const a = TAU * j / 32;
      const block = (r, w, h, d) => put(new THREE.BoxGeometry(w, h, d), 0, r, z).rotateZ(a);
      if (end) {
        metal.push(paint(block(19.2, 2.62, 3.7, 2.14), j % 4 ? steel : silver));
        emit.push(paint(block(18.49, 2.09, .28, 2.3), ice));
        if (j % 4 === 0) metal.push(paint(block(23, 1.35, 6, 1.12), steel));
      } else {
        metal.push(paint(block(17.82, 2.9, 1.18, 2.85), j % 4 ? steel : silver));
        emit.push(paint(block(17.16, 2.38, .16, 2.04), j % 4 ? heat : ice));
      }
    }
  }
  for (let j = 0; j < 8; j++) {
    const angle = TAU * (j + .5) / 8;
    metal.push(paint(new THREE.BoxGeometry(.65,.55,2*HALF).translate(0,17.8,0).rotateZ(angle), steel));
    for (let z = -57; z <= 57; z += 6) {
      emit.push(paint(new THREE.BoxGeometry(.18,.14,2.8).translate(0,17.48,z).rotateZ(angle), ice));
    }
  }
  return [
    new THREE.Mesh(merge(metal), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .55, roughness: .41 })),
    new THREE.Mesh(merge(emit), new THREE.MeshBasicMaterial({ vertexColors: true })),
  ];
}

function launchTowers(track) {
  const towers = new THREE.Group();
  const metal = [], lights = [];
  const cyan = new THREE.Color(.08, 2.9, 5.5);
  for (const side of [-1, 1]) {
    // Leave room for a wide approach while the wings are deploying.
    const x = side * (track.wallOffset + 2.4);
    metal.push(paint(put(new THREE.BoxGeometry(1.6, 12, 2.9), x, 4.7, 0), '#394460'));
    metal.push(paint(put(new THREE.BoxGeometry(3.1, 1.15, 3.3), x - side, -.72, 0), '#667993'));
    for (let j = 0; j < 5; j++) {
      metal.push(paint(put(new THREE.BoxGeometry(1.85, 1.8, 3), x, 1.4 + 2*j, 0), '#bed0e0'));
      lights.push(paint(put(new THREE.BoxGeometry(.86, 1.42, 3.08), x, 1.4 + 2*j, 0), cyan));
    }
    metal.push(paint(put(new THREE.BoxGeometry(2.2, 1.2, 3.4), x, 10.75, 0), '#ff6120'));
    for (let j = 0; j < 3; j++) {
      lights.push(paint(put(new THREE.BoxGeometry(4.48, .04, .68), side * 2, .08, -1.95*j - 2, 0, side * .45), cyan));
    }
  }
  const f = track.frame(track.jet.from);
  towers.position.set(f.x, f.y, f.z);
  towers.rotation.set(-Math.atan(f.slope), f.heading, 0, 'YXZ');
  towers.add(
    new THREE.Mesh(merge(metal), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .5, roughness: .37 })),
    new THREE.Mesh(merge(lights), new THREE.MeshBasicMaterial({ vertexColors: true })),
  );
  return towers;
}

function gateMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { time: clock, focus: { value: 0 }, opacity: { value: 1 } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `
      varying vec2 p;
      void main() {
        p = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float time, focus, opacity;
      void main() {
        float r = length(p);
        if (r < .65 || r > 1.46) discard;
        float a = atan(p.y,p.x);
        float tick = abs(fract((a - .34*time)*5.093 + .5) - .5);
        float px = min(.05, fwidth(r));
        float core = 1. - smoothstep(.025, .035+px, abs(r-1.));
        float band = (1. - smoothstep(.039, .044+px, abs(r-1.11)))
                   * (1. - smoothstep(.33, .4, tick));
        vec2 quadrant = vec2(max(abs(p.x),abs(p.y)),min(abs(p.x),abs(p.y)));
        float pointer = step(.82,quadrant.x) * step(quadrant.x,.96)
                      * step(quadrant.y,(quadrant.x-.82)*.78);
        float glow = exp(-10. * abs(r-1.));
        vec3 tint = mix(vec3(.17,.51,1.74), vec3(.05,3.5,3.2), focus);
        vec3 color = tint * (.48 + glow + .7 * pointer) + vec3(.8) * core;
        float alpha = max(max(core, band), max(pointer, .6 * glow));
        gl_FragColor = vec4(color, alpha * opacity * (.65 + .35*focus));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// A short trail of lights under the flight path leads the eye around blind
// turns. Smooth interpolation through the actual gate centres keeps it in
// sync with both the lateral slalom and each course's vertical profile.
function flightLine(track) {
  const { from, to, gates } = track.jet;
  const path = [{ s: from, lateral: 0 }, ...gates, { s: to, lateral: 0 }];
  const steps = 150;
  const lights = [];
  const dot = new THREE.BoxGeometry(.28, .11, 1.44);
  const stride = dot.index.count;
  let segment = 1;
  for (let i = 0; i < steps; i++) {
    const s = from + (to - from) * i / steps;
    while (path[segment].s < s) segment++;
    const a = path[segment - 1], b = path[segment];
    const k = THREE.MathUtils.smoothstep(s, a.s, b.s);
    const p = track.jetPoint(s, THREE.MathUtils.lerp(a.lateral, b.lateral, k));
    lights.push(dot.clone().rotateX(-p.pitch).rotateY(p.heading).translate(p.x, p.y - 1.14, p.z));
  }
  dot.dispose();
  const mesh = new THREE.Mesh(merge(lights), new THREE.MeshBasicMaterial({
    color: new THREE.Color(.14, 1.82, 3.32), transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, opacity: .77,
  }));
  return {
    mesh,
    update(flight) {
      mesh.visible = !!flight?.jet;
      if (!mesh.visible) return;
      const i = Math.floor(flight.progress * steps);
      const first = Math.max(6, i - 1);
      mesh.geometry.setDrawRange(first * stride, Math.max(0, Math.min(steps - 7, i + 23) - first) * stride);
    },
  };
}

export function createPlanet(track) {
  const group = new THREE.Group();
  const { from, to, gates } = track.jet;
  const heat = new THREE.Color(...cores[track.id]);
  const moon = new THREE.Group();
  const center = track.jetPoint((from + to) / 2);
  moon.position.set(center.x, center.y + .7, center.z);
  moon.rotation.y = center.heading;
  moon.add(...rock(heat), ...collars(heat));
  const line = flightLine(track);
  group.add(moon, launchTowers(track), line.mesh);

  const plane = new THREE.PlaneGeometry(3, 3);
  const rings = gates.map(gate => {
    const f = track.jetPoint(gate.s, gate.lateral);
    const mesh = new THREE.Mesh(plane, gateMaterial());
    mesh.position.set(f.x, f.y + .7, f.z);
    mesh.rotation.set(-f.pitch, f.heading, 0, 'YXZ');
    mesh.scale.setScalar(gate.radius);
    group.add(mesh);
    return mesh;
  });
  return {
    group,
    update(game) {
      const { player } = game;
      line.update(player.flight);
      const flying = player.flight?.jet;
      const s = flying ? player.s : from;
      const next = gates.findIndex(g => g.s > s);
      rings.forEach((ring, i) => {
        // Fade the hologram just before the cockpit passes through it. A missed
        // ring must not cover the trailing camera as it crosses the gate plane.
        const d = (gates[i].s - s) / (to - from);
        ring.visible = d > 0;
        ring.material.uniforms.opacity.value = Math.min(1, Math.max(0, d * 180));
        ring.material.uniforms.focus.value = i === next ? 1 : 0;
      });
    },
  };
}
