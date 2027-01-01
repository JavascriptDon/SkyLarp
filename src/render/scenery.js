import * as THREE from 'three';
import { clock, instances, merge, paint, put, rng } from './util.js';

const TAU = Math.PI * 2;

// Integrate the illuminated plasma inside each nozzle's local bounding box.
// Using the entry surface for depth testing keeps the source visible directly
// under its casing while opaque objects in front of it block the entire ray.
function enginePlume() {
  return new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    uniforms: { time: clock },
    vertexShader: `
      varying vec3 entry, eye;
      void main() {
        entry = position;
        eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float time;
      varying vec3 entry, eye;
      void main() {
        vec3 dir = normalize(entry-eye);
        vec3 end = (vec3(1.) - sign(dir)*entry)/max(abs(dir), vec3(.0001));
        float stride = min(end.x,min(end.y,end.z))/12.;
        float energy = 0.;
        for (int i=0; i<12; i++) {
          vec3 p = entry + dir*(float(i)+.5)*stride;
          float h = .5-.5*p.y;
          float falloff = (1.-h)*(1.-h);
          float spread = .19+h*.43+.023*sin(45.*h-time*4.);
          float density = exp(-dot(p.xz,p.xz)/(spread*spread));
          energy += density * falloff * stride;
        }
        vec3 plasma = vec3(.035,.64,1.96)*energy + vec3(2.,4.,7.)*energy*energy;
        gl_FragColor = vec4(plasma,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
}

// A paired habitat wheel, with alternating pressure modules and radiator fins.
function relay() {
  const station = new THREE.Group(), shell = [], lights = [];
  const pearl = '#c9dbec', graphite = '#364257', orange = '#ec722f';
  const cyan = new THREE.Color(.21, 2.4, 4.8), amber = new THREE.Color(4.8, .9, .16);
  const core = (radius, bottom, height, y, color) => {
    const geo = new THREE.CylinderGeometry(radius, bottom, height, 24).translate(0,y,0);
    (color === cyan || color === amber ? lights : shell).push(paint(geo, color));
  };
  core(1.8,3.1,23,0,graphite);
  core(3.5,2,4.6,9,pearl);
  core(2.5,3.5,1.1,11.7,graphite);
  core(.24,.53,7,15.7,pearl);
  core(.38,.38,.75,19.4,amber);
  core(4,2.6,5,-7,pearl);
  core(3.2,3.85,2,-11,graphite);
  core(3.8,3.8,.43,-11.7,orange);
  core(3.17,3.17,.42,-12,cyan);
  for (const y of [-2,1.8,10.2]) core(y > 8 ? 3.41 : 2.7,y > 8 ? 3.41 : 2.7,.42,y,cyan);
  for (const r of [12,19]) {
    shell.push(paint(new THREE.TorusGeometry(r,1.08,8,72).rotateX(Math.PI/2),graphite));
    lights.push(paint(new THREE.TorusGeometry(r+.91,.16,6,72).rotateX(Math.PI/2).translate(0,-.7,0),cyan));
    for (let i=0; i<32; i++) {
      const a = TAU*i/32;
      const pod = new THREE.BoxGeometry(5.5*r/32,1.7,2.8).translate(0,.8,r).rotateY(a);
      shell.push(paint(pod,i%8 === 0 ? orange : pearl));
      if (i%4 === 0 && r === 19) {
        shell.push(paint(new THREE.BoxGeometry(1.4,1.05,r).translate(0,0,r*.5).rotateY(a),graphite));
        shell.push(paint(new THREE.BoxGeometry(1.28,3.8,3.3).translate(0,0,r).rotateY(a),orange));
        lights.push(paint(new THREE.BoxGeometry(1.32,.6,.72).translate(0,0,r+1.6).rotateY(a),amber));
      }
    }
  }
  const plume = enginePlume();
  plume.scale.set(8,15,8);
  plume.position.y = -27;
  station.add(
    new THREE.Mesh(merge(shell), new THREE.MeshStandardMaterial({ vertexColors:true, metalness:.54, roughness:.41 })),
    new THREE.Mesh(merge(lights), new THREE.MeshBasicMaterial({ vertexColors:true })),
    plume,
  );
  return station;
}

function accelerator() {
  const group = new THREE.Group(), pieces = [];
  for (let i = 0; i < 24; i++) {
    const a = TAU * i / 24;
    const x = 3.52 * Math.cos(a), y = 3.52 * Math.sin(a);
    pieces.push(paint(put(new THREE.BoxGeometry(0.69, 0.35, 0.58), x, y, 0, 0, 0, a + Math.PI / 2),
      i % 6 === 0 ? '#ff7f35' : '#46566d'));
  }
  for (const z of [-0.29, 0.29]) pieces.push(paint(new THREE.TorusGeometry(3.42, 0.095, 8, 96).translate(0, 0, z), '#c6dfed'));
  const shell = new THREE.Mesh(merge(pieces), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.72, roughness: 0.39 }));
  shell.castShadow = true;
  group.add(shell, new THREE.Mesh(new THREE.TorusGeometry(3.27, 0.065, 8, 96),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(.16, 2.7, 5.1) })));
  return group;
}

// Facets follow a continuous displacement field so neighbouring triangles meet at their edges.
function asteroid() {
  const geometry = new THREE.IcosahedronGeometry(1, 3);
  const pos = geometry.attributes.position;
  const colors = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ridge = Math.sin(x * 6.7 + z * 1.3) * Math.cos(y * 5.4 - z * 2.9);
    const grit = Math.sin(23 * x + 5 * y) * Math.cos(z * 18 - x * 3);
    const r = 0.97 + 0.17 * ridge + 0.046 * grit;
    pos.setXYZ(i, x*r, y*r, z*r);
    const value = 0.37 + 0.18 * ridge + 0.08 * grit;
    colors.push(value, value * 0.93, value * 0.89);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createScenery(track) {
  const group = new THREE.Group();
  const wheel = relay();
  const relays = [
    [-68,65,track.id === 'velocity' ? 325 : 193,1.6,-.29],
    [80,93,track.id === 'velocity' ? -445 : -374,2.2,.39],
    [track.id === 'velocity' ? 363 : 272,41,31,1.1,-.19],
  ].map(([x,y,z,size,roll]) => {
    const object = wheel.clone();
    object.position.set(x,y,z);
    object.scale.setScalar(size);
    object.rotation.set(-.19,0,roll,'ZXY');
    group.add(object);
    return object;
  });
  const hoop = accelerator();
  const gates = track.hoops.map(() => hoop.clone());
  group.add(...gates);
  const rock = asteroid();
  const basalt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.06 });
  if (track.id === 'ring') {
    const spires = [];
    for (const [x, z] of [[-35, -91], [20, -124], [44, -106]]) {
      const corner = track.mark(x, z);
      for (const [offset, width, height] of [[-4, 3, 7], [2, 4, 12], [8, 2, 6]]) {
        const p = track.pointAt(corner + offset, -track.wallOffset - width - 6);
        spires.push({ ...p, y: p.y - 2, sx: width, sy: height, sz: width, ry: offset });
      }
    }
    group.add(instances(rock, basalt, spires, { cast: true, receive: true }));
  }
  // A rotating mass driver marks the inside of the spiral from the opposite side of the lap.
  const station = hoop.clone();
  const center = track.pointAt(track.mark(200, -224), 0);
  station.position.set(center.x - 9, center.y + 20, center.z + 30);
  station.rotation.set(-0.35, 0.42, -0.25);
  station.scale.setScalar(3.1);
  group.add(station);

  let beltMesh;
  function shuffle(seed) {
    const random = rng(seed * 31 + 5);
    const belt = [];
    for (let i = 0; i < 195; i++) {
      const a = random() * TAU, r = 355 + random() * 200;
      const size = 0.9 + random() ** 3 * 10;
      const x = 45 + Math.cos(a) * r, z = Math.sin(a) * r;
      // The long course runs through the inner edge of the belt. Leave
      // room for banked lanes, high jumps and the orbiting finish camera.
      const clearance = 34 + 1.6 * size;
      if (track.samples.some(p => (x-p.x)**2 + (z-p.z)**2 < clearance**2)) continue;
      belt.push({ x, y: -65 + 74 * Math.sin(a + 0.8) + random() * 48,
        z, sx: size, sy: size * (0.55 + random() * 0.5), sz: size * 1.27,
        rx: random() * 5, rz: random() * 6, color: ['#948a7d', '#83909a', '#b2aea3'][i % 3] });
    }
    if (beltMesh) { group.remove(beltMesh); beltMesh.dispose(); }
    beltMesh = instances(rock, basalt, belt);
    group.add(beltMesh);
    track.hoops.forEach((gate, i) => {
      const p = track.pointAt(gate.s, gate.lateral);
      gates[i].position.set(p.x, p.y + 2.65, p.z);
      gates[i].rotation.order = 'YXZ';
      gates[i].rotation.y = p.heading + Math.PI;
    });
  }
  shuffle(1);
  return {
    group, shuffle,
    update(t) {
      station.rotation.z = -0.25 + t * 0.03;
      for (const relay of relays) relay.rotation.y = t * .043;
    },
  };
}
