import * as THREE from 'three';
import { PALETTE as P, angleDelta, canvasTexture, clock, damp, glowTexture, lerp, limb, loft, merge, paint, put } from './util.js';

const WHEELS = [[0.98, 0.37, 1.02, 0.3, true], [-0.98, 0.37, 1.02, 0.3, true], [1, 0.45, -0.95, 0.42, false], [-1, 0.45, -0.95, 0.42, false]];

/** Feathered wing outline used for the tail, the family trait of every Skylarp kart. */
function feather(side, scale = 1) {
  const pts = [[0.12, 0], [0.5, 0.02], [0.86, 0.22], [1.22, 0.62], [0.98, 0.56], [1.02, 0.78], [0.78, 0.64], [0.74, 0.82], [0.5, 0.56], [0.12, 0.36]];
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * side * scale, y * scale)));
  return new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2 });
}

function wheelGeometry(r, w, accent) {
  const h = w / 2;
  const tyre = [[r * 0.62, -h * 0.8], [r * 0.7, -h], [r * 0.9, -h], [r, -h * 0.62], [r, h * 0.62], [r * 0.9, h], [r * 0.7, h], [r * 0.62, h * 0.8]].map((p) => new THREE.Vector2(...p));
  const parts = [
    paint(new THREE.LatheGeometry(tyre, 26), (x, y, z, c) => c.set(Math.abs(y) > h * 0.9 && Math.hypot(x, z) > r * 0.8 ? accent : '#262a3a')),
    paint(new THREE.CylinderGeometry(r * 0.64, r * 0.64, w * 0.5, 22), '#3b4157'),
    paint(new THREE.CylinderGeometry(r * 0.2, r * 0.2, w * 0.98, 12), P.sun),
  ];
  for (let i = 0; i < 5; i++) parts.push(paint(put(new THREE.BoxGeometry(r * 0.17, w * 0.86, r * 0.52), 0, 0, r * 0.36).rotateY((i / 5) * Math.PI * 2), '#f4f7ff'));
  for (let i = 0; i < 14; i++) parts.push(paint(put(new THREE.BoxGeometry(r * 0.16, w * 0.62, 0.035), 0, 0, r).rotateY((i / 14) * Math.PI * 2), '#3d4358'));
  return merge(parts).rotateZ(Math.PI / 2);
}

/** Each driver has their own helmet topper. Positions are relative to the head centre. */
function crest(id, accent) {
  const parts = [];
  if (id === 0) {
    for (const s of [1, -1]) parts.push(paint(put(feather(s, 0.5).rotateY(s * 0.5), s * 0.27, 0.08, -0.08), P.cream));
  } else if (id === 1) {
    for (let i = 0; i < 3; i++) parts.push(paint(put(new THREE.ConeGeometry(0.09, 0.42, 8), 0, 0.46 - i * 0.05, 0.02 - i * 0.13, -0.35 - i * 0.45), P.sun));
    parts.push(paint(put(new THREE.ConeGeometry(0.1, 0.26, 4), 0, -0.12, 0.44, Math.PI / 2), '#ff9d2e'));
  } else if (id === 2) {
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; parts.push(paint(new THREE.SphereGeometry(0.13, 10, 8).scale(1, 0.5, 1).translate(Math.cos(a) * 0.24, 0.36, Math.sin(a) * 0.24), accent)); }
    parts.push(paint(put(new THREE.SphereGeometry(0.14, 12, 8), 0, 0.4, 0), '#fff0b0'));
  } else if (id === 3) {
    for (const s of [1, -1]) {
      parts.push(paint(put(new THREE.SphereGeometry(0.17, 10, 8).scale(0.55, 1.7, 0.35), s * 0.24, 0.45, 0, 0, 0, -s * 0.5), '#d7ff4a'));
      parts.push(paint(put(new THREE.SphereGeometry(0.1, 10, 8), s * 0.05, 0.4, 0.12), P.coral));
    }
  } else if (id === 4) {
    const star = new THREE.Shape(Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2 + Math.PI / 2; const r = i % 2 ? 0.09 : 0.21; return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r); }));
    parts.push(paint(limb([0, 0.3, 0], [0, 0.58, 0], 0.03), P.cream), paint(put(new THREE.ExtrudeGeometry(star, { depth: 0.08, bevelEnabled: false }), 0, 0.72, -0.04), '#ffe45e'));
  } else {
    const fin = new THREE.Shape([[-0.32, 0], [0.22, 0], [0.12, 0.12], [-0.12, 0.42], [-0.3, 0.46], [-0.22, 0.2]].map((p) => new THREE.Vector2(...p)));
    parts.push(paint(put(new THREE.ExtrudeGeometry(fin, { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 }), 0.04, 0.28, 0, 0, -Math.PI / 2), accent));
  }
  return parts;
}

function buildModel(kart) {
  const { id, color, accent } = kart;
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const chassis = new THREE.Group(); // leans and bobs above the wheels
  chassis.rotation.order = 'YXZ';
  root.add(chassis);

  const paintwork = [
    loft([{ z: 0.12, y: 0.46, w: 0.43, h: 0.2 }, { z: 0.6, y: 0.47, w: 0.42, h: 0.22 }, { z: 1.05, y: 0.42, w: 0.33, h: 0.18 }, { z: 1.45, y: 0.33, w: 0.25, h: 0.12 }, { z: 1.72, y: 0.27, w: 0.17, h: 0.07 }, { z: 1.82, y: 0.25, w: 0.07, h: 0.03 }]),
    loft([{ z: -1.5, y: 0.66, w: 0.12, h: 0.08 }, { z: -1.35, y: 0.66, w: 0.34, h: 0.2 }, { z: -0.95, y: 0.7, w: 0.42, h: 0.3 }, { z: -0.62, y: 0.68, w: 0.4, h: 0.3 }]),
  ];
  for (const s of [1, -1]) {
    paintwork.push(loft([{ x: s * 0.66, z: -0.52, y: 0.4, w: 0.2, h: 0.13 }, { x: s * 0.68, z: -0.2, y: 0.42, w: 0.27, h: 0.2 }, { x: s * 0.68, z: 0.25, y: 0.4, w: 0.25, h: 0.18 }, { x: s * 0.62, z: 0.56, y: 0.33, w: 0.12, h: 0.09 }]));
    paintwork.push(put(feather(s, 1), s * 0.02, 0.98, -1.42, -0.16));
    paintwork.push(loft([{ x: s * 1.02, z: 1.28, y: 0.27, w: 0.05, h: 0.1 }, { x: s * 1.02, z: 1.55, y: 0.27, w: 0.06, h: 0.15 }, { x: s * 1.0, z: 1.86, y: 0.23, w: 0.04, h: 0.08 }]));
    // front mudguards hint at folded wings
    paintwork.push(loft([{ x: s * 0.52, z: 0.62, y: 0.6, w: 0.07, h: 0.03 }, { x: s * 0.55, z: 0.95, y: 0.7, w: 0.17, h: 0.04 }, { x: s * 0.5, z: 1.3, y: 0.55, w: 0.08, h: 0.03 }]));
  }
  const body = new THREE.Mesh(merge(paintwork.map((g) => paint(g, '#ffffff'))), new THREE.MeshPhysicalMaterial({
    color, roughness: 0.32, metalness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08,
  }));

  const suit = new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.12);
  const trim = [
    paint(loft([{ z: -1.3, y: 0.24, w: 0.5, h: 0.05, e: 5 }, { z: -0.5, y: 0.24, w: 0.86, h: 0.06, e: 5 }, { z: 0.55, y: 0.24, w: 0.8, h: 0.06, e: 5 }, { z: 1.25, y: 0.22, w: 0.4, h: 0.05, e: 5 }]), '#22273a'),
    paint(loft([{ z: 1.42, y: 0.18, w: 0.6, h: 0.025, e: 5 }, { z: 1.56, y: 0.18, w: 1.03, h: 0.035, e: 5 }, { z: 1.86, y: 0.16, w: 1, h: 0.03, e: 5 }, { z: 1.95, y: 0.15, w: 0.55, h: 0.02, e: 5 }]), accent),
    paint(limb([-1, 0.4, -0.95], [1, 0.4, -0.95], 0.07), '#5a6280'), paint(limb([-0.95, 0.35, 1.02], [0.95, 0.35, 1.02], 0.055), '#5a6280'),
    paint(limb([0, 0.5, 0.55], [0, 0.86, 0.22], 0.04), '#3b4157'),
    paint(put(new THREE.TorusGeometry(0.2, 0.035, 8, 20), 0, 0.9, 0.2, -0.65), '#1d2233'),
    paint(loft([{ z: -0.64, y: 0.92, w: 0.33, h: 0.42 }, { z: -0.5, y: 0.86, w: 0.36, h: 0.42 }]), '#1d2233'),
    // nose stripe
    paint(loft([{ z: 0.5, y: 0.685, w: 0.1, h: 0.018 }, { z: 1.05, y: 0.6, w: 0.09, h: 0.014 }, { z: 1.5, y: 0.45, w: 0.06, h: 0.012 }]), P.cream),
  ];
  for (const s of [1, -1]) {
    trim.push(paint(limb([s * 0.26, 0.5, -1.2], [s * 0.3, 0.6, -1.72], 0.1, 0.135, 14), '#c9d2ea'), paint(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 14).rotateX(Math.PI / 2).translate(s * 0.3, 0.6, -1.71), '#ff8a2b'));
    trim.push(paint(limb([s * 0.12, 0.7, -1.38], [s * 0.2, 1.1, -1.42], 0.04), '#3b4157'));
    // arms and gloves
    trim.push(paint(limb([s * 0.29, 1.0, -0.34], [s * 0.37, 0.84, -0.06], 0.1, 0.09), suit), paint(limb([s * 0.37, 0.84, -0.06], [s * 0.2, 0.92, 0.17], 0.09, 0.075), suit));
    trim.push(paint(new THREE.SphereGeometry(0.1, 12, 8).translate(s * 0.2, 0.93, 0.19), P.cream), paint(new THREE.SphereGeometry(0.13, 12, 8).translate(s * 0.29, 1.0, -0.34), suit));
  }
  trim.push(paint(new THREE.SphereGeometry(0.33, 18, 14).scale(1, 1.15, 0.85).translate(0, 0.86, -0.34), suit));
  trim.push(paint(put(new THREE.TorusGeometry(0.2, 0.06, 8, 18), 0, 1.13, -0.32, Math.PI / 2), accent));
  const trimMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.08 });
  const trimMesh = new THREE.Mesh(merge(trim), trimMat);

  const head = new THREE.Group();
  head.position.set(0, 1.44, -0.3);
  const visor = new THREE.SphereGeometry(0.385, 22, 12, Math.PI / 2 - 1.02, 2.04, 1.12, 0.86);
  const helmet = [
    paint(new THREE.SphereGeometry(0.37, 26, 20), (x, y, z, c) => c.set(Math.abs(x) < 0.075 && y > 0 ? P.cream : color)),
    paint(visor, '#132036'), paint(put(new THREE.TorusGeometry(0.365, 0.035, 8, 26), 0, -0.13, 0, Math.PI / 2), accent), ...crest(id, accent),
  ];
  const helmetMesh = new THREE.Mesh(merge(helmet), new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 }));
  const eyes = [1, -1].map((s) => new THREE.SphereGeometry(0.07, 12, 10).scale(0.8, 1.35, 0.4).rotateY(s * 0.36).translate(s * 0.135, 0.01, 0.365));
  head.add(helmetMesh, new THREE.Mesh(merge(eyes), new THREE.MeshBasicMaterial({ color: '#dffcff' })));

  const glowParts = [];
  for (const s of [1, -1]) {
    glowParts.push(put(new THREE.BoxGeometry(0.05, 0.05, 1.1), s * 0.9, 0.25, 0), put(new THREE.BoxGeometry(0.86, 0.035, 0.04), s * 0.55, 0.2, 1.9, 0, s * 0.12));
    glowParts.push(put(new THREE.BoxGeometry(0.07, 0.05, 0.03), s * 0.56, 0.62, -1.48), put(new THREE.BoxGeometry(0.03, 0.14, 0.26), s * 1.07, 0.27, 1.58));
  }
  glowParts.push(put(new THREE.BoxGeometry(0.5, 0.045, 0.04), 0, 0.34, -1.33));
  const neon = new THREE.Color(accent).lerp(new THREE.Color('#ffffff'), 0.2);
  chassis.add(body, trimMesh, head, new THREE.Mesh(merge(glowParts), new THREE.MeshBasicMaterial({ color: neon })));

  // Number roundels on the tail and nose
  const plate = canvasTexture(128, 128, (c) => {
    c.fillStyle = P.cream;
    c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill();
    c.strokeStyle = P.ink; c.lineWidth = 7; c.beginPath(); c.arc(64, 64, 55, 0, 7); c.stroke();
    c.fillStyle = P.ink; c.font = '58px "Bowlby One", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String([7, 12, 23, 31, 48, 64][id] ?? id + 1), 64, 68, 92);
  }, { text: true });
  chassis.add(new THREE.Mesh(merge([
    put(new THREE.CircleGeometry(0.24, 26), 0, 1.13, -1.49, 0, Math.PI), put(new THREE.CircleGeometry(0.17, 22).rotateX(-Math.PI / 2).rotateY(Math.PI), 0, 0.645, 0.92, 0.13),
  ]), new THREE.MeshLambertMaterial({ map: plate, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));

  const wheelMeshes = WHEELS.map(([x, r, z, w, front]) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, r, z);
    const mesh = new THREE.Mesh(wheelGeometry(r, w, accent), trimMat);
    mesh.castShadow = true;
    pivot.add(mesh);
    root.add(pivot);
    return { pivot, mesh, r, front };
  });
  chassis.traverse((o) => { if (o.isMesh && (o === body || o === trimMesh || o === helmetMesh)) { o.castShadow = true; o.receiveShadow = true; } });

  // Light pooled on the road, plus a soft contact shadow; both stay on the ground during jumps.
  const flat = (w, l) => new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2);
  const decal = { map: glowTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 };
  const shadow = new THREE.Mesh(flat(3, 4.4), new THREE.MeshBasicMaterial({ ...decal, color: '#1b1d44', opacity: 0.62 }));
  const under = new THREE.Mesh(flat(4.6, 6.4), new THREE.MeshBasicMaterial({ ...decal, color: neon, blending: THREE.AdditiveBlending, opacity: 0.7 }));
  shadow.renderOrder = 2;
  under.renderOrder = 3;
  const floor = new THREE.Group();
  floor.rotation.order = 'YXZ';
  floor.add(shadow, under);

  const hot = new THREE.Color('#fff6c8');
  const cool = new THREE.Color(accent);
  const cone = (r, l) => {
    const g = new THREE.ConeGeometry(r, l, 14, 6, true).rotateX(-Math.PI / 2).translate(0, 0, -l / 2);
    return paint(g, (x, y, z, c) => { const k = -z / l; c.copy(hot).lerp(cool, Math.min(1, k * 2.2)).multiplyScalar(1 - k); });
  };
  const flames = new THREE.Mesh(merge([-0.3, 0.3].flatMap((x) => [cone(0.17, 1.5).translate(x, 0.6, -1.7), cone(0.08, 0.9).translate(x, 0.6, -1.7)])), new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
  }));
  flames.visible = false;
  chassis.add(flames);

  const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.95, 30, 20), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: clock, uPower: { value: 0 } },
    vertexShader: 'varying vec3 vN, vV, vP; void main(){ vec4 m = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-m.xyz); vP = position; gl_Position = projectionMatrix * m; }',
    fragmentShader: `varying vec3 vN, vV, vP; uniform float uTime, uPower;
      void main(){ float f = pow(1. - max(dot(normalize(vN), normalize(vV)), 0.), 2.2);
        vec3 c = mix(vec3(.2,.9,1.), vec3(1.,.5,.85), sin(vP.y * 2.4 + uTime * 3. + vP.x) * .5 + .5);
        gl_FragColor = vec4(c, (f + .07 + .12 * smoothstep(.93, 1., sin(vP.y * 7. - uTime * 6.))) * uPower);
        #include <colorspace_fragment>
      }`,
  }));
  bubble.position.y = 0.85;
  bubble.visible = false;
  root.add(bubble);

  return { root, chassis, head, wheels: wheelMeshes, floor, under, flames, bubble, spinAngle: 0, driftYaw: 0, pitch: 0, roll: 0, lean: 0, squash: 0, power: 0, lastY: kart.y, wasAirborne: false };
}

function createPose(track) {
  return function pose(m, k, dt, moving) {
    const speed = moving ? k.speed : 0;
    const level = track.frame(k.s);
    const facing = Math.cos(k.heading - level.heading);
    const lateral = k.lateral ?? 0;
    const onRamp = (track.rampHeight(k.s + 0.4, lateral) - track.rampHeight(k.s - 0.4, lateral)) / 0.8;
    const slope = k.airborne ? Math.max(-0.35, Math.min(0.35, (k.vy ?? 0) * 0.025)) : (level.slope + (Math.abs(onRamp) < 0.3 ? onRamp : 0)) * facing;
    m.pitch = damp(m.pitch, -Math.atan(slope), 11, dt);
    m.driftYaw = damp(m.driftYaw, k.drifting ? -k.driftDir * 0.36 : 0, 8, dt);
    if (k.spin > 0) m.spinAngle += dt * 13;
    else m.spinAngle = damp(angleDelta(0, m.spinAngle), 0, 9, dt);

    m.root.position.set(k.x, k.y, k.z);
    const bankRoll = -Math.atan(track.bankAt(k.s)) * facing;
    m.root.rotation.set(m.pitch, k.heading + m.driftYaw + m.spinAngle, bankRoll);

    const fast = k.boosting || k.turbo > 0;
    const pace = Math.min(1, Math.abs(speed) / 32);
    m.roll = damp(m.roll, -k.steer * 0.085 * pace - (k.drifting ? k.driftDir * 0.07 : 0), 9, dt);
    m.lean = damp(m.lean, fast ? -0.055 : 0, 7, dt);
    if (m.wasAirborne && !k.airborne) m.squash = 0.34;
    m.wasAirborne = k.airborne;
    m.squash = damp(m.squash, 0, 4.5, dt);
    const t = clock.value;
    const rough = k.offroad ? 0.05 * pace : 0.008;
    m.chassis.rotation.set(m.lean, 0, m.roll);
    m.chassis.position.y = Math.sin(t * 31 + k.id) * rough + Math.sin(t * 19) * rough * 0.6 - m.squash * Math.cos(m.squash * 34);
    m.head.rotation.y = damp(m.head.rotation.y, -k.steer * 0.42, 9, dt);
    m.head.rotation.z = -m.roll * 1.5;

    for (const w of m.wheels) {
      w.mesh.rotation.x = (w.mesh.rotation.x + (speed / w.r) * dt) % (Math.PI * 2);
      if (w.front) w.pivot.rotation.y = -k.steer * 0.42 + (k.drifting ? k.driftDir * 0.3 : 0);
    }

    m.power = damp(m.power, fast ? 1 : 0, fast ? 18 : 7, dt);
    m.flames.visible = m.power > 0.05;
    m.flames.scale.set(1, 1, m.power * (0.95 + Math.sin(t * 63 + k.id) * 0.2 + Math.sin(t * 41) * 0.12));
    // Scaling happens about the exhaust tips rather than the kart's centre.
    m.flames.position.z = -1.7 * (1 - m.flames.scale.z);
    m.under.material.opacity = lerp(0.6, 1, m.power) + Math.sin(t * 4 + k.id) * 0.06;
    m.bubble.visible = k.shield > 0;
    if (m.bubble.visible) {
      m.bubble.material.uniforms.uPower.value = Math.min(1, k.shield * 1.4);
      m.bubble.scale.setScalar(1 + Math.sin(t * 5) * 0.025);
    }

    const ground = level.y + track.rampHeight(k.s, lateral);
    const lift = Math.max(0, k.y - ground);
    m.floor.position.set(k.x, ground + 0.045, k.z);
    m.floor.rotation.set(lift > 0.05 ? -Math.atan(level.slope * facing) : m.pitch, m.root.rotation.y, bankRoll);
    m.floor.scale.setScalar(1 / (1 + lift * 0.25));
    m.floor.visible = !k.falling && !k.flight && track.hasDeck(k.s, lateral);
  };
}

/** A see-through copy of the player's kart that follows the recorded race. */
export function createGhostKart(track) {
  const group = new THREE.Group();
  const pose = createPose(track);
  const material = new THREE.MeshBasicMaterial({ color: '#cfefff', transparent: true, opacity: 0.5 });
  let model = null;
  group.visible = false;

  return {
    group,
    update(ghost, player, dt) {
      group.visible = false;
      if (!ghost) return;
      const k = { ...ghost, id: 0, color: player.color, accent: player.accent, boosting: false, turbo: 0, shield: 0 };
      if (!model) {
        model = buildModel(k);
        model.root.traverse((o) => { if (o.isMesh && o !== model.flames && o !== model.bubble) { o.material = material; o.castShadow = o.receiveShadow = false; } });
        group.add(model.root);
      }
      pose(model, k, dt, true);
      // Fade out when it overlaps the player, so it never hides the kart being driven.
      const gap = Math.hypot(k.x - player.x, k.y - player.y, k.z - player.z);
      material.opacity = 0.5 * Math.max(0, Math.min(1, (gap - 1.5) / 4));
      group.visible = material.opacity > 0;
    },
  };
}

export function createKarts(track) {
  const group = new THREE.Group();
  const models = [];
  const pose = createPose(track);

  return {
    group, models,
    update(karts, dt, moving) {
      karts.forEach((k, i) => {
        if (!models[i]) {
          models[i] = buildModel(k);
          group.add(models[i].root, models[i].floor);
        }
        pose(models[i], k, dt, moving);
      });
      models.forEach((m, i) => { m.root.visible = m.floor.visible = i < karts.length; });
    },
  };
}
