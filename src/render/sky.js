import * as THREE from 'three';
import { clock } from './util.js';

export const SUN = new THREE.Vector3(0.5, 0.74, -0.42).normalize();
export const HAZE = '#2a0f5e';

function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: { uTime: clock },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `
      varying vec3 vDir; uniform float uTime;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float noise(vec3 p){
        vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      float fbm(vec3 p){ float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.1; a *= .5; } return v; }
      void main(){
        vec3 d = normalize(vDir);
        vec3 p = d * 2.6 + vec3(0., 0., uTime * .012);
        vec3 w = vec3(fbm(p), fbm(p + 4.1), fbm(p + 8.3));
        float a = fbm(p + w * 3.2);
        float b = fbm(p * 1.4 + w.zxy * 2.6 + 2.);
        vec3 c = vec3(.045, .012, .16);
        c = mix(c, vec3(.42, .04, .62), smoothstep(.35, .62, a));
        c = mix(c, vec3(.95, .1, .55), smoothstep(.52, .72, a));
        c = mix(c, vec3(.05, .55, .95), smoothstep(.5, .74, b) * .85);
        c += vec3(1., .55, .15) * smoothstep(.68, .84, a * b * 2.) * .7;
        float star = hash(floor(d * 340.));
        c += step(.996, star) * (.5 + .5 * sin(uTime * 3. + star * 900.));
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
}

export function createSky(scene, renderer) {
  scene.fog = new THREE.Fog(HAZE, 240, 1100);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 20), skyMaterial());
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);

  scene.add(new THREE.HemisphereLight('#cdbcff', '#ff6ec7', 1.7));
  const sun = new THREE.DirectionalLight('#fff0e6', 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -58, right: 58, top: 58, bottom: -58, near: 1, far: 300 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  // Studio-style reflections for the paintwork, rendered from a tiny procedural scene.
  let envTarget = null;
  if (renderer) {
    const env = new THREE.Scene();
    const envSky = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), skyMaterial());
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(26, 7), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.4, 5), side: THREE.DoubleSide }));
    panel.position.set(0, 26, 4);
    panel.rotation.x = Math.PI / 2;
    env.add(envSky, panel);
    const pmrem = new THREE.PMREMGenerator(renderer);
    envTarget = pmrem.fromScene(env, 0.02);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.75;
    pmrem.dispose();
    env.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }

  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN).normalize();
  const up = new THREE.Vector3().crossVectors(SUN, right);
  const p = new THREE.Vector3();
  const texel = 116 / 2048;
  return {
    update(focus, camera) {
      dome.position.copy(camera.position);
      // Snap to shadow texels so edges do not shimmer as the light follows the kart.
      const a = Math.round(focus.dot(right) / texel) * texel;
      const b = Math.round(focus.dot(up) / texel) * texel;
      p.copy(right).multiplyScalar(a).addScaledVector(up, b).addScaledVector(SUN, focus.dot(SUN));
      sun.target.position.copy(p);
      sun.position.copy(p).addScaledVector(SUN, 150);
    },
    dispose() { envTarget?.dispose(); },
  };
}
