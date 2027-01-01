import * as THREE from 'three';
import { rng } from './util.js';

export const SUN = new THREE.Vector3(0.87, 0.52, -0.12).normalize();
export const HAZE = '#27375a';

// Hardware-interpolated, seamless 3D value noise. All the sky detail is sampled
// in direction space so there's no equirectangular seam or pinch at the poles.
function noiseVolume() {
  const random = rng(8195);
  const data = Uint8Array.from({ length: 64 ** 3 }, () => random() * 256);
  const texture = new THREE.Data3DTexture(data, 64, 64, 64);
  texture.format = THREE.RedFormat;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function skyMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform sampler3D field;
      uniform vec3 sun, planet, moon;
      uniform float radius, moonRadius;
      uniform bool probe;

      float grain(vec3 p) { return textureLod(field, p / 64., 0.).r - .5; }
      float fbm(vec3 p) {
        return grain(p) + .54*grain(p*2.12) + .27*grain(p*4.35)
            + .14*grain(p*9.03) + .07*grain(p*18.2);
      }
      vec3 galaxy(vec3 d) {
        float folds = fbm(d*4.1);
        float height = d.y + .32*d.x - .21*d.z + .16*folds;
        float dust = fbm(d*16. + folds*.65);
        float arm = exp(-7.*abs(height + .1*dust));
        float cloud = max(.0, .55 + .42*folds + .87*dust);
        float filaments = exp(-35.*abs(height - .085*dust));
        vec3 gas = mix(vec3(.025,.14,.32), vec3(.18,.055,.33),
                       smoothstep(-.4,.52, d.x + .72*folds));
        vec3 sky = vec3(.0021,.004,.014) + vec3(.009,.026,.067)*exp(-3.7*abs(d.y));
        return sky + gas * arm * cloud*cloud + vec3(.065,.097,.13)*filaments*cloud;
      }

      // Optical depth along the equatorial plane, with gaps cut by shepherd moons.
      float ringDepth(float r, float px) {
        float bands = .62 + .14*sin(76.*r) + .21*cos(235.*r)*exp(-px*120.)
                     + .19*cos(559.*r)*exp(-px*330.);
        float edges = smoothstep(1.19,1.42,r)*(1.-smoothstep(2.02,2.12,r));
        float gaps = smoothstep(.018,.032,abs(r-1.76))*smoothstep(.003,.011,abs(r-1.96));
        return edges * gaps * bands;
      }

      vec3 gasGiant(vec3 bg, vec3 d, float pixel) {
        float projection = dot(planet,d);
        vec3 offset = (projection*d - planet)/radius;
        float b = length(offset);
        if (projection < .8 || b > 2.25) return bg;

        vec3 axis = normalize(vec3(-.34,.94,.14));
        float sunward = smoothstep(-.38,.75,dot(offset,sun));
        vec3 rim = mix(vec3(.14,.075,.46),vec3(.37,1.2,2.6),sunward);
        vec3 col = bg + rim*(.46*exp(-49.*abs(b-1.)) + .068*exp(-6.*abs(b-1.)));

        float depth = sqrt(max(0.,1.-b*b));
        float hit = projection - depth*radius;
        if (b < 1.) {
          vec3 n = normalize(offset - d*depth);
          float lat = dot(n,axis);
          vec3 stretched = n + axis*lat*2.;
          float storm = fbm(stretched*6.5);
          float haze = fbm(stretched*21. + storm);
          float zone = lat + .031*storm + .011*haze;
          float bands = .5 + .29*sin(31.*zone + 2.4*sin(zone*8.))
                           + .13*sin(zone*99.) + .076*sin(zone*220.);
          vec3 albedo = mix(vec3(.023,.063,.19),vec3(.20,.58,.87),bands);
          albedo = mix(albedo,vec3(.93,.81,.69),smoothstep(.57,.98,bands + .23*haze));
          float plane = -lat/dot(sun,axis);
          float shadow = step(0.,plane)*ringDepth(length(n+plane*sun), .005);
          float light = dot(n,sun);
          col = albedo * (vec3(.025,.042,.105) + max(.0,light)*1.33*(1.-shadow*.86));
          col += vec3(.006,.012,.041) + vec3(.029,.062,.145)*smoothstep(-.2,.22,light);
          col += rim * (.49*pow(1.-depth,3.) + .97*pow(1.-depth,13.));
        }

        float angle = dot(d,axis);
        if (angle > .01) {
          float t = dot(planet,axis)/angle;
          if (b > 1. || t < hit) {
            vec3 p = (t*d-planet)/radius;
            float r = length(p);
            float tau = ringDepth(r, pixel/(angle*radius));
            vec3 ice = mix(vec3(.22,.38,.69),vec3(1.15,.9,.68),tau);
            float eclipse = smoothstep(.96,1.04,length(p+sun*max(0.,-dot(p,sun))));
            col = mix(col, ice*(.058+.84*eclipse), clamp(1.14*tau,0.,1.));
          }
        }
        return col;
      }

      vec3 satellite(vec3 bg, vec3 d) {
        float projection = dot(moon,d);
        if (projection < .96) return bg;
        vec3 offset = (projection*d - moon)/moonRadius;
        float b = length(offset);
        if (b > 1.) return bg + vec3(.19,.42,.82)*exp(-46.*(b-1.));
        float depth = sqrt(1.-b*b);
        vec3 n = offset - d*depth;
        float relief = .37*fbm(n*6.) + .18*fbm(n*22.);
        vec3 basalt = mix(vec3(.07,.075,.11),vec3(.7,.56,.42),clamp(.42+relief,0.,1.));
        float day = max(.0,dot(n,sun)+.14*relief);
        return vec3(.009,.017,.046) + basalt*(.054+day*day)
               + vec3(.21,.46,.88)*pow(1.-depth,4.);
      }

      void main() {
        vec3 d = normalize(vDir);
        float pixel = length(fwidth(d));
        vec3 col = gasGiant(satellite(galaxy(d),d),d,pixel);
        float dist = length(d-sun);
        col += vec3(1.,.71,.46) * (42.*(1.-smoothstep(.021,.024,dist))
             + .0038/(.0007+dist*dist) + .14*exp(-3.1*dist));
        // Bright orbital floodlight strips for the paint, chrome and visors.
        if (probe) {
          float strip = 1.-smoothstep(.048,.068,abs(d.y-.44));
          col += strip*mix(vec3(.8,2.9,5.2),vec3(4.1,3.8,3.6),smoothstep(-.6,.7,d.x));
        }
        gl_FragColor = vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function starfield(uniforms) {
  const random = rng(7091);
  const positions = [], sizes = [];
  for (let i = 0; i < 10600; i++) {
    const y = random()*2-1, angle = random()*Math.PI*2, r = Math.sqrt(1-y*y);
    positions.push(Math.cos(angle)*r, y, Math.sin(angle)*r);
    sizes.push(random() ** 6, random());
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('seed', new THREE.Float32BufferAttribute(sizes, 2));
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec2 seed;
      varying vec3 tint;
      uniform vec3 planet, moon;
      uniform float radius, moonRadius;
      void main() {
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z = gl_Position.w;
        float visible = step(dot(planet,position),sqrt(1.-radius*radius))
                      * step(dot(moon,position),sqrt(1.-moonRadius*moonRadius));
        gl_PointSize = 2. + 8.*seed.x;
        tint = mix(vec3(.36,.74,1.6),vec3(1.36,1.14,.79),seed.y)
             * visible * (.18 + 2.1*seed.x);
      }`,
    fragmentShader: `
      varying vec3 tint;
      void main() {
        vec2 xy = abs(gl_PointCoord - .5);
        float r2 = dot(xy,xy);
        float star = exp(-160.*r2) + .12*exp(-24.*r2)
                   + .22*exp(-86.*min(xy.x,xy.y)-8.*max(xy.x,xy.y));
        gl_FragColor = vec4(tint*star,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = -10;
  return points;
}

export function createSky(scene, renderer) {
  const planetDirection = new THREE.Vector3(-.81,.103,-.58).normalize();
  const uniforms = {
    field: { value: noiseVolume() }, sun: { value: SUN }, probe: { value: false },
    planet: { value: planetDirection }, radius: { value: .13 },
    moon: { value: new THREE.Vector3(.32, .22, .93).normalize() }, moonRadius: { value: .108 },
  };
  const dome = new THREE.Mesh(new THREE.BoxGeometry(), skyMaterial(uniforms));
  dome.renderOrder = 100;
  dome.frustumCulled = false;
  scene.fog = new THREE.Fog(HAZE, 145, 900);
  scene.add(dome, starfield(uniforms));
  scene.add(new THREE.HemisphereLight('#c1d9ff', '#685774', 1.04));
  const rim = new THREE.DirectionalLight('#6bcaff', 2.15);
  rim.position.set(-.65,.34,.83);
  scene.add(rim);

  const sun = new THREE.DirectionalLight('#fff1df', 3.85);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 320 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00023;
  sun.shadow.normalBias = 0.026;
  sun.shadow.intensity = .93;
  scene.add(sun, sun.target);

  let envTarget = null;
  if (renderer && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'))) {
    // Integrate the same untonemapped radiance as the visible sky into a
    // half-float, roughness-prefiltered environment once per course.
    const env = new THREE.Scene();
    env.add(dome.clone());
    const pmrem = new THREE.PMREMGenerator(renderer);
    uniforms.probe.value = true;
    envTarget = pmrem.fromScene(env);
    uniforms.probe.value = false;
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 1.3;
    pmrem.dispose();
  }

  // Snap the shadow frustum to light-space texels to prevent shimmer in motion.
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN).normalize();
  const up = new THREE.Vector3().crossVectors(SUN, right);
  const p = new THREE.Vector3();
  const texel = 84 / sun.shadow.mapSize.x;
  return {
    planetDirection,
    update(focus) {
      const a = Math.round(focus.dot(right) / texel) * texel;
      const b = Math.round(focus.dot(up) / texel) * texel;
      p.copy(right).multiplyScalar(a).addScaledVector(up, b).addScaledVector(SUN, focus.dot(SUN));
      sun.target.position.copy(p);
      sun.position.copy(p).addScaledVector(SUN, 180);
    },
    dispose() {
      uniforms.field.value.dispose();
      envTarget?.dispose();
    },
  };
}
