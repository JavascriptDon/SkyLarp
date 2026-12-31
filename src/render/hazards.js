import * as THREE from 'three';
import { PALETTE as P, clock, merge, paint, put } from './util.js';

/** Hammers, swinging balls, rolling boulders, bouncy mushrooms and the shortcut cannon. */
export function createHazards(track) {
  const group = new THREE.Group();
  const alloy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 });
  const mesh = (geometry, parent) => {
    const m = new THREE.Mesh(geometry, alloy);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  let built = null;
  let parts = [];
  let cannon = null;

  const gold = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.18, emissive: '#241500', emissiveIntensity: 0.16 });
  const beamMaterial = new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const starMaterial = new THREE.MeshBasicMaterial({ color: '#fff07a', toneMapped: false, fog: false });
  let lucky = null;	   
  function mushroom(h, golden = false) {
    const node = new THREE.Group();
    const r = h.radius;
    const rings = [
      paint(put(new THREE.CylinderGeometry(r, r * 1.13, 0.38, 40), 0, 0.2, 0), '#41484b'),
      paint(put(new THREE.CylinderGeometry(r * 0.6, r * 0.64, 0.72, 32), 0, 0.62, 0), '#81898c'),
      paint(put(new THREE.CylinderGeometry(r * 1.07, r * 0.92, 0.32, 40), 0, 1.05, 0), golden ? '#cb9f57' : '#8e999c'),
      paint(put(new THREE.TorusGeometry(r * 0.78, 0.07, 8, 48), 0, 1.24, 0, Math.PI / 2), golden ? '#ffe1a1' : '#a7d2d7'),
    ];
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      rings.push(paint(put(new THREE.CylinderGeometry(0.068, 0.068, 0.055, 6), Math.cos(a) * r * 0.94, 1.23, Math.sin(a) * r * 0.94), '#364044'));
    }
    const body = mesh(merge(rings), node);
    if (golden) body.material = gold;
    return node;
  }

  /** The lucky look: a gold cap, a beam seen from far off and a spinning star. */
  function goldenMushroom(h) {
    const node = mushroom(h, true);
    node.scale.setScalar(1.35);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.0, 12, 18, 1, true).translate(0, 7, 0), beamMaterial);
    const star = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.065, 8, 36), starMaterial);
    node.add(beam, star);
    node.userData.star = star;
    return node;
  }
  function ball(radius, colour, band) {
    const node = new THREE.Group();
    const body = new THREE.Group();
    const bits = [paint(new THREE.IcosahedronGeometry(radius, 2), colour), paint(new THREE.TorusGeometry(radius * 1.01, radius * 0.12, 8, 28), band)];
    bits.push(paint(new THREE.TorusGeometry(radius * 1.01, radius * 0.12, 8, 28).rotateX(Math.PI / 2), band));
    mesh(merge(bits), body);
    node.add(body);
    node.userData.body = body;
    return node;
  }

  function rebuild() {
    group.traverse((o) => { if (o !== group) o.geometry?.dispose(); });
    group.clear();
    built = track.hazards;
	lucky = null;			 
    parts = track.hazards.map((h) => {
      const node = new THREE.Group();
      group.add(node);
      const f = track.frame(h.s);
      if (h.kind === 'mushroom') {
        const m = mushroom(h);
        node.add(m);
        const p = track.pointAt(h.s, h.lateral);
        m.position.set(p.x, p.y, p.z);
        m.rotation.y = p.heading;
        if (h.lucky) {
          const shiny = goldenMushroom(h);
          shiny.position.copy(m.position);
          shiny.rotation.y = p.heading;
          node.add(shiny);
          lucky = { plain: m, shiny };
        }
        return { h, node: m };
      }
      if (h.kind === 'roller') {
        const b = ball(h.radius, '#997447', '#69747b');
        node.add(b);
        return { h, ball: b };
      }
      if (h.kind === 'swinger') {
        const b = ball(h.radius, '#83979a', '#4b5f64');
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1, 6).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: P.cream }));
        const posts = [-1, 1].map((k) => paint(put(new THREE.CylinderGeometry(0.3, 0.4, 15, 8), k * (track.wallOffset + 1), 6, 0), '#627180'));
        posts.push(paint(put(new THREE.BoxGeometry(track.wallOffset * 2 + 3, 0.6, 0.6), 0, 13.5, 0), '#627180'));
        const frame = mesh(merge(posts), node);
        frame.position.set(f.x, f.y, f.z);
        frame.rotation.y = f.heading;
        node.add(b, rope);
        return { h, ball: b, rope, top: new THREE.Vector3(f.x, f.y + 13.5, f.z) };
      }
      // Hammer: a giant mallet sweeping round a post in the middle of the road.
      const arm = new THREE.Group();
      const reach = h.reach;
      mesh(merge([
        paint(new THREE.BoxGeometry(reach, 0.55, 0.55).translate(reach / 2, 1, 0), '#a1a5a3'),
        paint(new THREE.CylinderGeometry(1.25, 1.25, 2.6, 16).rotateX(Math.PI / 2).translate(reach, 1.15, 0), '#ad694d'),
        ...[-1.35, 1.35].map((z) => paint(new THREE.CylinderGeometry(1.35, 1.35, 0.25, 16).rotateX(Math.PI / 2).translate(reach, 1.15, z), P.cream)),
      ]), arm);
      const post = mesh(merge([paint(new THREE.CylinderGeometry(0.7, 1, 2.2, 16).translate(0, 0.9, 0), '#69747b'), paint(new THREE.SphereGeometry(0.8, 14, 10).translate(0, 2.2, 0), P.sun)]), node);
      post.position.set(f.x, f.y, f.z);
      arm.position.copy(post.position);
      node.add(arm);
      return { h, arm };
    });

    const c = track.cannon;
    cannon = null;
    if (!c) return;
    const node = new THREE.Group();
    const p = track.pointAt(c.s, c.lateral);
    node.position.set(p.x, p.y, p.z);
    node.rotation.y = p.heading;
    mesh(merge([
      paint(new THREE.CylinderGeometry(2.4, 1.7, 6, 20, 1, true).rotateX(1.05).translate(0, 2.6, 4), '#69747b'),
      ...[-2.4, 2.4].map((x) => paint(new THREE.CylinderGeometry(1.2, 1.2, 0.6, 18).rotateZ(Math.PI / 2).translate(x, 1.2, 3), P.sun)),
    ]), node);
    const mouth = new THREE.Mesh(new THREE.RingGeometry(1.4, c.radius + 0.4, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#4dff88', side: THREE.DoubleSide, toneMapped: false }));
    mouth.position.y = 0.12;
    node.add(mouth);
    group.add(node);
    cannon = mouth;
  }

  return {
    group,
    update() {
      if (built !== track.hazards) rebuild();
      if (lucky) {
        lucky.plain.visible = !track.golden;
        lucky.shiny.visible = track.golden;
        const star = lucky.shiny.userData.star;
        star.position.y = 4.6 + Math.sin(clock.value * 4) * 0.35;
        star.rotation.y = clock.value * 3;
      }
      for (const part of parts) {
        const { h } = part;
        if (part.node) {
          const squash = 1 + Math.sin(clock.value * 5 + h.phase) * 0.07;
          part.node.scale.set(1 / squash, squash, 1 / squash);
          continue;
        }
        if (part.arm) {
          // Point the arm at the same spot the collision spheres occupy.
          const [first] = track.hazardSpheres(h);
          part.arm.rotation.y = Math.atan2(-(first.z - part.arm.position.z), first.x - part.arm.position.x);
          continue;
        }
        const [s] = track.hazardSpheres(h);
        part.ball.position.set(s.x, s.y, s.z);
        part.ball.rotation.y = track.frame(s.s).heading;
        if (h.kind === 'roller') part.ball.userData.body.rotation.x = -track.time * h.speed / h.radius;
        if (part.rope) {
          const d = part.ball.position.clone().sub(part.top);
          part.rope.position.copy(part.top);
          part.rope.scale.y = d.length();
          part.rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
        }
      }
      if (cannon) cannon.material.color.set(track.cannonOpen() ? '#4dff88' : '#ff3d55');
    },
  };
}
