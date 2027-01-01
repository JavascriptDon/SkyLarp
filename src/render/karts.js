import * as THREE from 'three';
import { angleDelta, canvasTexture, clamp, clock, damp, glowTexture, lerp, limb, merge, paint, put, smooth } from './util.js';
import { racerBody } from './racer-body.js';
import { createJet } from './jet.js';

const WHEELS = [[0.98, 0.37, 1.02, 0.37, true], [-0.98, 0.37, 1.02, 0.37, true], [1, 0.45, -0.95, 0.49, false], [-1, 0.45, -0.95, 0.49, false]];

// The wheel is built on the X axle; the sidewall decal faces the outside of the kart.
function buildWheel(r, width, side, materials) {
  const wheel = new THREE.Group(), h = width / 2;
  const profile = [[0.625,-0.83],[0.66,-1],[0.88,-1.02],[0.96,-0.88],[0.986,-0.7]];
  for (const line of [-0.56,-0.19,0.19,0.56]) {
    profile.push([1,line-0.05],[0.976,line-0.033],[0.976,line+0.033],[1,line+0.05]);
  }
  profile.push([0.986,0.7],[0.96,0.88],[0.88,1.02],[0.66,1],[0.625,0.83]);
  const tyre = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([radius,y]) => new THREE.Vector2(radius*r,y*h)),40).rotateZ(Math.PI/2), materials.rubber);
  wheel.add(tyre);
  const outward = side * h;
  const rim = [
    paint(new THREE.TorusGeometry(r*0.637,r*0.035,6,40).rotateY(Math.PI/2).translate(outward,0,0),'#acb2af'),
    paint(new THREE.CylinderGeometry(r*0.61,r*0.61,width*0.82,32).rotateZ(Math.PI/2),'#23282a'),
    paint(new THREE.CylinderGeometry(r*0.50,r*0.50,width*0.035,32).rotateZ(Math.PI/2).translate(outward*0.86,0,0),'#687074'),
    paint(new THREE.CylinderGeometry(r*0.15,r*0.15,width*0.19,16).rotateZ(Math.PI/2).translate(outward,0,0),'#424747'),
  ];
  for (let i=0;i<6;i++) {
    const a=i*Math.PI*2/6;
    for (const split of [-1,1]) {
      rim.push(paint(limb([outward*1.08, Math.cos(a)*r*0.14, Math.sin(a)*r*0.14],
        [outward, Math.cos(a+split*0.13)*r*0.62, Math.sin(a+split*0.13)*r*0.62], r*0.047, r*0.055, 5),'#cbd9ed'));
    }
    rim.push(paint(put(new THREE.CylinderGeometry(r*0.018,r*0.018,0.014,8),outward*0.9,Math.cos(a)*r*0.43,Math.sin(a)*r*0.43,0,0,Math.PI/2),'#282c2c'));
  }
  for (let i=0;i<5;i++) {
    const a=i*Math.PI*2/5;
    rim.push(paint(put(new THREE.CylinderGeometry(r*0.027,r*0.027,0.024,6),outward*1.16,Math.cos(a)*r*0.101,Math.sin(a)*r*0.101,0,0,Math.PI/2),'#bfc0b7'));
  }
  wheel.add(new THREE.Mesh(merge(rim),materials.metal));
  const lettering = new THREE.Mesh(new THREE.PlaneGeometry(r*1.96,r*1.96),materials.lettering);
  lettering.rotation.y = side * Math.PI/2;
  lettering.position.x = outward * 1.036;
  wheel.add(lettering);
  tyre.castShadow = tyre.receiveShadow = true;
  return wheel;
}

function playerWheels() {
  const map=canvasTexture(256,256,(c)=>{
    c.translate(128,128);
    c.lineWidth=5; c.strokeStyle='#35efff'; c.beginPath(); c.arc(0,0,89,0,Math.PI*2); c.stroke();
    c.fillStyle='#f3f4fe'; c.font='900 17px Arial'; c.textAlign='center';
    for(const [label,start] of [['SKYLARP',-0.32],['ORBITAL  R7',2.55]]) {
      for(let i=0;i<label.length;i++) {
        c.save(); c.rotate(start+i*0.10); c.fillText(label[i],0,-100); c.restore();
      }
    }
  });
  const materials = {
    rubber:new THREE.MeshStandardMaterial({color:'#182031',roughness:0.93}),
    metal:new THREE.MeshStandardMaterial({vertexColors:true,metalness:0.76,roughness:0.33}),
    lettering:new THREE.MeshStandardMaterial({map,alphaTest:0.4,roughness:0.56}),
  };
  return WHEELS.map(([x, r, , w]) => buildWheel(r, w, Math.sign(x), materials));
}

// Rivals share four single-draw wheels. Projected tread grooves and type become
// subpixel at the distance of the pack, so keep the hubs and silhouette instead.
function packWheels() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.29, roughness: 0.58 });
  return WHEELS.map(([x, r, , w]) => {
    const outer = Math.sign(x) * w / 2;
    const path = [[0.62,-1],[0.9,-1],[1,-0.77],[1,0.77],[0.9,1],[0.62,1]];
    const parts = [
      paint(new THREE.LatheGeometry(path.map(([radius,y]) => new THREE.Vector2(radius * r, y * w / 2)), 24).rotateZ(Math.PI / 2), '#182031'),
      paint(new THREE.CylinderGeometry(r * 0.64, r * 0.64, w * 0.94, 24).rotateZ(Math.PI / 2), '#475775'),
      paint(put(new THREE.TorusGeometry(r * 0.67, r * 0.035, 4, 24), outer, 0, 0, 0, Math.PI / 2), '#71dce9'),
    ];
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      parts.push(paint(limb([outer, 0, 0], [outer, Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62], 0.029, 0.016, 4), '#acb6c8'));
    }
    const mesh = new THREE.Mesh(merge(parts), material);
    mesh.receiveShadow = true;
    return mesh;
  });
}

function buildModel(kart, wheels) {
  const { accent } = kart;
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const chassis = new THREE.Group(); // leans and bobs above the wheels
  chassis.rotation.order = 'YXZ';
  root.add(chassis);

  const neon = new THREE.Color(accent).multiplyScalar(2.4);
  const { head, eyes } = racerBody(chassis, kart, neon);
  const deploy = createJet(chassis, kart);
  // Rival tyres share geometry but need independent opacity near the camera.
  const rubber = wheels[0].isMesh ? wheels[0].material.clone() : null;

  const wheelMeshes = WHEELS.map(([x, r, z, , front], i) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, r, z);
    const mesh = wheels[i].clone();
    if (rubber) mesh.material = rubber;
    mesh.castShadow = true;
    pivot.add(mesh);
    root.add(pivot);
    return { pivot, mesh, x, r, front };
  });

  // Light pooled on the road, plus a soft contact shadow; both stay on the ground during jumps.
  const flat = (w, l) => new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2);
  const decal = { map: glowTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 };
  const shadow = new THREE.Mesh(flat(3, 4.4), new THREE.MeshBasicMaterial({ ...decal, color: '#111516', opacity: 0.62 }));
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

  const fade = new Set();
  if (kart.id !== 0) {
    root.traverse(o => {
      if (!o.isMesh || o === bubble) return;
      // Smooth alpha avoids the stippled silhouette of a near-camera driver.
      o.material.transparent = true;
      fade.add(o.material);
    });
  }
  return { root, chassis, head, eyes, wheels: wheelMeshes, floor, under, flames, bubble, deploy, fade, span: 0, previousHeading: kart.heading, spinAngle: 0, driftYaw: 0, pitch: 0, roll: 0, lean: 0, squash: 0, power: 0, wasAirborne: false };
}

function createPose(track) {
  const loopAxis = new THREE.Vector3(1, 0, 0);
  return function pose(m, k, dt, moving) {
    const jet = k.flight?.jet;
    const progress = jet ? k.flight.progress : 0;
    // Use distance rather than frame count so ghosts fold on the same beat.
    m.span = smooth(0, .079, Math.min(progress, 1 - progress));
    const gear = smooth(.02, .64, m.span);
    const speed = moving ? k.speed : 0;
    const level = track.frame(k.s);
    const facing = Math.cos(k.heading - level.heading);
    const lateral = k.lateral ?? 0;
    const onRamp = (track.rampHeight(k.s + 0.4, lateral) - track.rampHeight(k.s - 0.4, lateral)) / 0.8;
    const slope = k.airborne ? Math.max(-0.35, Math.min(0.35, (k.vy ?? 0) * 0.025)) : (level.slope + (Math.abs(onRamp) < 0.3 ? onRamp : 0)) * facing;
    const onLoop = track.loop && track.inside(k.s, track.loop);
    m.pitch = jet ? -k.flight.pitch : onLoop ? 0 : damp(m.pitch, -Math.atan(slope), 11, dt);
    m.driftYaw = damp(m.driftYaw, k.drifting ? -k.driftDir * 0.36 : 0, 8, dt);
    if (k.spin > 0) m.spinAngle += dt * 13;
    else m.spinAngle = damp(angleDelta(0, m.spinAngle), 0, 9, dt);

    m.root.position.set(k.x, k.y, k.z);
    const bankRoll = jet ? 0 : -Math.atan(track.bankAt(k.s)) * facing;
    m.root.rotation.set(m.pitch, k.heading + m.driftYaw + m.spinAngle, bankRoll);
    if (onLoop) m.root.rotateOnWorldAxis(loopAxis, Math.atan2(level.upZ, level.upY));

    const fast = k.boosting || k.turbo > 0;
    const pace = Math.min(1, Math.abs(speed) / 54);
    const turn = dt > 0 ? angleDelta(m.previousHeading, k.heading) / dt : 0;
    m.previousHeading = k.heading;
    const bank = clamp(.55 * k.steer - .19 * turn, -.78, .78);
    m.roll = damp(m.roll, jet ? m.span * bank : -k.steer * .085 * pace - (k.drifting ? k.driftDir * .07 : 0), 9, dt);
    m.lean = damp(m.lean, fast ? -0.055 : 0, 7, dt);
    if (m.wasAirborne && !k.airborne) m.squash = 0.34;
    m.wasAirborne = k.airborne;
    m.squash = damp(m.squash, 0, 4.5, dt);
    const t = clock.value;
    const rough = k.offroad ? 0.05 * pace : 0.008;
    m.chassis.rotation.set(m.lean, 0, m.roll);
    m.chassis.position.y = Math.sin(t * 31 + k.id) * rough + Math.sin(t * 19) * rough * 0.6 - m.squash * Math.cos(m.squash * 34);
    const glance = !moving && k.isPlayer ? 0.36 + Math.sin(t * 1.4) * 0.065 : -k.steer * 0.42;
    m.head.rotation.y = damp(m.head.rotation.y, glance, 9, dt);
    m.eyes.scale.y = Math.min(1, 0.09 + Math.abs((t + k.id) % 4.6 - 3.8) * 11);
    m.head.rotation.z = -m.roll * (jet ? .32 : 1.5);

    for (const w of m.wheels) {
      w.pivot.visible = gear < 1;
      w.pivot.position.x = w.x * (1 - .72 * gear);
      w.pivot.position.y = w.r + .14 * gear;
      w.pivot.rotation.z = Math.sign(w.x) * gear * Math.PI / 2;
      w.pivot.scale.setScalar(1 - .63 * gear);
      w.mesh.rotation.x = (w.mesh.rotation.x + (speed / w.r) * dt) % (Math.PI * 2);
      if (w.front) w.pivot.rotation.y = -k.steer * 0.42 + (k.drifting ? k.driftDir * 0.3 : 0);
    }

    m.power = damp(m.power, fast ? 1 : 0, fast ? 18 : 7, dt);
    m.deploy(m.span, m.power, k.steer);
    m.flames.visible = m.power > 0.05;
    m.flames.scale.set(1, 1, m.power * (0.95 + Math.sin(t * 63 + k.id) * 0.2 + Math.sin(t * 41) * 0.12));
    // Scaling happens about the exhaust tips rather than the kart's centre.
    m.flames.position.z = -1.7 * (1 - m.flames.scale.z);
    m.under.material.opacity = lerp(0.042, 0.23, m.power);
    m.bubble.visible = k.shield > 0;
    if (m.bubble.visible) {
      m.bubble.material.uniforms.uPower.value = Math.min(1, k.shield * 1.4);
      m.bubble.scale.setScalar(1 + Math.sin(t * 5) * 0.025);
    }

    const ground = level.y + track.rampHeight(k.s, lateral);
    const lift = Math.max(0, k.y - ground);
    m.floor.position.set(k.x, ground + 0.045, k.z);
    m.floor.rotation.set(lift > 0.05 ? -Math.atan(level.slope * facing) : m.pitch, m.root.rotation.y, bankRoll);
    if (onLoop) {
      m.floor.position.set(k.x, ground + 0.045 * level.upY, k.z + 0.045 * level.upZ);
      m.floor.quaternion.copy(m.root.quaternion);
    }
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
    update(ghost, player, dt, camera) {
      group.visible = false;
      if (!ghost) return;
      const k = { ...ghost, id: 0, color: player.color, accent: player.accent, boosting: false, turbo: 0, shield: 0 };
      if (!model) {
        model = buildModel(k, packWheels());
        model.root.traverse((o) => { if (o.isMesh && o !== model.flames && o !== model.bubble) { o.material = material; o.castShadow = o.receiveShadow = false; } });
        group.add(model.root);
      }
      pose(model, k, dt, true);
      // Fade out when it overlaps the player, so it never hides the kart being driven.
      const gap = Math.hypot(k.x - player.x, k.y - player.y, k.z - player.z);
      const eye = camera ? model.root.position.distanceTo(camera.position) : Infinity;
      material.opacity = .5 * smooth(1.5 + model.span, 5.5, gap) * smooth(3.5, 6, eye);
      group.visible = material.opacity > 0;
    },
  };
}

export function createKarts(track) {
  const group = new THREE.Group();
  const models = [];
  let rivals;
  const pose = createPose(track);
  const sight = new THREE.Line3();
  const center = new THREE.Vector3(), nearest = new THREE.Vector3();

  return {
    group, models,
    // A faster rival can pass through the chase camera. Fade only the
    // obstructing part of the pack between the eye and the player's seat.
    occlude(camera) {
      sight.start.copy(camera.position);
      const hero = models[0].root;
      sight.end.set(0, 1, 0).applyQuaternion(hero.quaternion).add(hero.position);
      for (let i = 1; i < models.length; i++) {
        const m = models[i];
        if (!m.root.visible) continue;
        // Racer height follows the chassis, including at the top of the loop.
        center.set(0, 1, 0).applyQuaternion(m.root.quaternion).add(m.root.position);
        const t = sight.closestPointToPointParameter(center, true);
        sight.at(t, nearest);
        const clearance = center.distanceTo(nearest);
        const radius = 2.55 + m.span * 1.55;
        const near = smooth(radius + .75, radius + 2, center.distanceTo(camera.position));
        const opacity = near * smooth(1.7 + m.span * 1.5, radius, clearance);
        m.root.visible = opacity > .01;
        if (!m.root.visible) m.floor.visible = false;
        for (const mat of m.fade) mat.opacity = opacity;
        m.bubble.material.uniforms.uPower.value *= opacity;
      }
    },
    update(karts, dt, moving) {
      karts.forEach((k, i) => {
        if (!models[i]) {
          models[i] = buildModel(k, i === 0 ? playerWheels() : (rivals ??= packWheels()));
          group.add(models[i].root, models[i].floor);
        }
        pose(models[i], k, dt, moving);
      });
      models.forEach((m, i) => {
        m.root.visible = i < karts.length;
        if (!m.root.visible) m.floor.visible = false;
      });
    },
  };
}
