import * as THREE from 'three';
import { SUN } from './sky.js';
import { instances, merge, paint, put, rng } from './util.js';

const TAU = Math.PI * 2;
const planetVertex = `
  varying vec3 local;
  varying vec3 world;
  void main() {
    local = position;
    vec4 p = modelMatrix * vec4(position, 1.0);
    world = p.xyz;
    gl_Position = projectionMatrix * viewMatrix * p;
  }`;
const finishColor = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Work in planet radii. Both surfaces use the same sun vector for the ring shadow.
function ringedPlanet() {
  const planet = new THREE.Group();
  planet.position.set(-465, 125, -432);
  planet.rotation.set(0.16, 0.17, -0.31);
  planet.scale.setScalar(149);
  const light = SUN.clone().applyQuaternion(planet.quaternion.clone().invert());
  const uniforms = { sun: { value: light }, worldSun: { value: SUN } };
  const globe = new THREE.ShaderMaterial({
    uniforms, vertexShader: planetVertex,
    fragmentShader: `
      uniform mat4 modelMatrix;
      varying vec3 local, world;
      uniform vec3 sun, worldSun;
      float hash(vec3 p) {
        p = fract(p*.3183099+.1)*17.;
        return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
      }
      float noise(vec3 p) {
        vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),
                       mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),
                       mix(hash(i+vec3(0,1,1)),hash(i+1.),f.x),f.y),f.z);
      }
      void main() {
        vec3 n=normalize(local);
        float turbulence=noise(n*9.)*.56+noise(n*26.)*.28+noise(n*75.)*.12;
        float lat=n.y+turbulence*.034;
        float cloud=.5+.5*sin(lat*32.+2.9*sin(lat*11.)+turbulence*2.5);
        float ribbons=.5+.5*sin(lat*151.+turbulence*5.);
        vec3 pigment=mix(vec3(.245,.185,.145),vec3(.83,.69,.51),.67*cloud+.33*ribbons);
        pigment+=.055*noise(n*210.);
        float plane=-n.y/sun.y;
        float r=length((n+sun*plane).xz);
        float rings=step(0.,plane)*smoothstep(1.26,1.32,r)*(1.-smoothstep(2.04,2.10,r));
        float daylight=smoothstep(-.10,.92,dot(n,sun));
        vec3 eye=normalize(cameraPosition-world);
        vec3 normalWorld=normalize(mat3(modelMatrix)*n);
        float limb=pow(1.-max(0.,dot(normalWorld,eye)),4.);
        vec3 color=pigment*(vec3(.021,.034,.056)+daylight*vec3(1.12,1.04,.93)*(1.-.65*rings));
        color+=limb*vec3(.24,.35,.46)*smoothstep(-.25,.35,dot(normalWorld,worldSun));
        gl_FragColor=vec4(color,1.);
      ` + finishColor,
  });
  planet.add(new THREE.Mesh(new THREE.SphereGeometry(1, 112, 80), globe));
  const rings = new THREE.ShaderMaterial({
    uniforms, vertexShader: planetVertex, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    fragmentShader: `
      varying vec3 local, world; uniform vec3 sun;
      void main() {
        float r=length(local.xz);
        float pixel=fwidth(r);
        float grain=.48+.19*sin(r*193.)*exp(-pixel*125.)
                       +.14*sin(r*421.)*exp(-pixel*280.)
                       +.1*sin(r*715.)*exp(-pixel*470.);
        float cassini=smoothstep(.009,.024,abs(r-1.82));
        float density=smoothstep(1.27,1.50,r)*(1.-smoothstep(1.95,2.08,r))*cassini;
        float toSun=dot(-local,sun);
        float dist=length(local+sun*max(0.,toSun));
        float eclipse=mix(1.,smoothstep(.96,1.045,dist),step(0.,toSun));
        vec3 col=mix(vec3(.25,.21,.18),vec3(.85,.73,.55),grain)*mix(.07,1.,eclipse);
        gl_FragColor=vec4(col,density*(.4+.6*grain));
      ` + finishColor,
  });
  planet.add(new THREE.Mesh(new THREE.RingGeometry(1.27, 2.08, 160).rotateX(Math.PI / 2), rings));
  return planet;
}

function accelerator() {
  const group = new THREE.Group(), pieces = [];
  for (let i = 0; i < 24; i++) {
    const a = TAU * i / 24;
    const x = 3.52 * Math.cos(a), y = 3.52 * Math.sin(a);
    pieces.push(paint(put(new THREE.BoxGeometry(0.69, 0.35, 0.58), x, y, 0, 0, 0, a + Math.PI / 2),
      i % 6 === 0 ? '#a97940' : '#657078'));
  }
  for (const z of [-0.29, 0.29]) pieces.push(paint(new THREE.TorusGeometry(3.42, 0.095, 8, 96).translate(0, 0, z), '#a8acae'));
  const shell = new THREE.Mesh(merge(pieces), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.72, roughness: 0.39 }));
  shell.castShadow = true;
  group.add(shell, new THREE.Mesh(new THREE.TorusGeometry(3.27, 0.037, 8, 96),
    new THREE.MeshStandardMaterial({ color: '#c9edff', emissive: '#c9edff', emissiveIntensity: 2.8 })));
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
  group.add(ringedPlanet());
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
  const moon = new THREE.Mesh(rock, basalt);
  moon.position.set(-108, 138, 717);
  moon.scale.set(62, 59, 67);
  group.add(moon);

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
      belt.push({ x: 45 + Math.cos(a) * r, y: -65 + 74 * Math.sin(a + 0.8) + random() * 48,
        z: Math.sin(a) * r, sx: size, sy: size * (0.55 + random() * 0.5), sz: size * 1.27,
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
  return { group, shuffle, update(t) { station.rotation.z = -0.25 + t * 0.03; } };
}
