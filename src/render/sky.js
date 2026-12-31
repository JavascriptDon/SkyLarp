import * as THREE from 'three';
import { rng } from './util.js';

export const SUN = new THREE.Vector3(-0.77, 0.39, 0.51).normalize();
export const HAZE = '#121820';

function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float dust = d.y + .32*d.x - .2*d.z + .12*sin(5.*d.x + 3.*d.z);
        float folds = .5+.5*sin(d.x*12.+sin(d.z*16.)+d.y*14.);
        vec3 sky = mix(vec3(.0008,.0014,.003),vec3(.004,.006,.01),1.-abs(d.y));
        sky += exp(-14.*abs(dust)) * mix(vec3(.001,.003,.005),vec3(.012,.011,.014),folds);
        gl_FragColor = vec4(sky,1.);
        #include <colorspace_fragment>
      }`,
  });
}

export function createSky(scene, renderer) {
  scene.fog = new THREE.Fog(HAZE, 330, 1350);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 20), skyMaterial());
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);
  const random = rng(7091);
  const stars = new THREE.Group();
  for (const [count, diameter, tint] of [[3200, 1.25, '#bfe8fe'], [520, 2.6, '#fff1c6']]) {
    const positions = [];
    for (let i = 0; i < count; i++) {
      const y = random() * 2 - 1, angle = random() * Math.PI * 2;
      const r = 1500 * Math.sqrt(1 - y * y);
      positions.push(Math.cos(angle) * r, y * 1500, Math.sin(angle) * r);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    stars.add(new THREE.Points(geometry, new THREE.PointsMaterial({ size: diameter, color: tint, fog: false, toneMapped: false })));
  }
  scene.add(stars);
  scene.add(new THREE.HemisphereLight('#c3d2dd', '#45423b', 0.82));
  const sun = new THREE.DirectionalLight('#fff0d9', 3.45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -47, right: 47, top: 47, bottom: -47, near: 1, far: 320 });
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.035;
  scene.add(sun, sun.target);

  let envTarget = null;
  if (renderer) {
    const env = new THREE.Scene();
    env.background = new THREE.Color('#40494f');
    const key = new THREE.Mesh(new THREE.PlaneGeometry(30, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.8, 2.2), side: THREE.DoubleSide }));
    key.position.set(-10, 18, 5);
    key.rotation.x = Math.PI / 2;
    env.add(key);
    const rim = new THREE.Mesh(new THREE.PlaneGeometry(13, 2.2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(4.0, 4.6, 5.3), side: THREE.DoubleSide }));
    rim.position.set(9, 3, -6);
    rim.lookAt(0, 0, 0);
    env.add(rim);
    const pmrem = new THREE.PMREMGenerator(renderer);
    envTarget = pmrem.fromScene(env, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.95;
    pmrem.dispose();
    env.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }

  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN).normalize();
  const up = new THREE.Vector3().crossVectors(SUN, right);
  const p = new THREE.Vector3();
  const texel = 94 / 2048;
  return {
    update(focus, camera) {
      dome.position.copy(camera.position);
      stars.position.copy(camera.position);
      const a = Math.round(focus.dot(right) / texel) * texel;
      const b = Math.round(focus.dot(up) / texel) * texel;
      p.copy(right).multiplyScalar(a).addScaledVector(up, b).addScaledVector(SUN, focus.dot(SUN));
      sun.target.position.copy(p);
      sun.position.copy(p).addScaledVector(SUN, 180);
    },
    dispose() { envTarget?.dispose(); },
  };
}
