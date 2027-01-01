import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const vertexShader = `
  varying vec2 st;
  void main() {
    st = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`;

// Extract highlights before tone mapping. Four bilinear reads cover a 4x4 block.
const highlights = `
  varying vec2 st;
  uniform vec2 pixel;
  uniform sampler2D frame;
  vec3 bright(vec2 p) {
    vec3 c = min(texture2D(frame, p).rgb, vec3(8.));
    return c * smoothstep(.7, 2., max(c.r, max(c.g, c.b)));
  }
  void main() {
    vec2 d = pixel * vec2(1., -1.);
    gl_FragColor = vec4((bright(st+pixel) + bright(st-pixel) + bright(st+d) + bright(st-d)) * .25, 1.);
  }
`;

const blur = `
  varying vec2 st;
  uniform vec2 axis;
  uniform sampler2D source;
  void main() {
    vec2 a = axis * 1.3846, b = axis * 3.2308;
    gl_FragColor = texture2D(source, st) * .227027
      + (texture2D(source, st+a) + texture2D(source, st-a)) * .316216
      + (texture2D(source, st+b) + texture2D(source, st-b)) * .070270;
  }
`;

const composite = `
  #include <common>
  #include <dithering_pars_fragment>
  varying vec2 st;
  uniform sampler2D frame, depthMap, bloom;
  uniform vec2 pixel;
  uniform mat4 reprojection;
  uniform float shutter, nearFar;

  // Opposed samples cancel the linear screen-depth gradient of a flat deck.
  // Ignore large depth jumps across silhouettes.
  float cavity(vec2 offset, float depth, float scale) {
    vec2 delta = (depth - vec2(texture2D(depthMap, st+offset).x,
                              texture2D(depthMap, st-offset).x)) * scale;
    float range = max(abs(delta.x), abs(delta.y));
    return smoothstep(.008, .10, delta.x+delta.y) * (1. - smoothstep(.15, .6, range));
  }

  void main() {
    float depth = texture2D(depthMap, st).x;
    vec3 c = texture2D(frame, st).rgb;
    if (depth < .99) {
      float z = .3 / (1. - depth * nearFar);
      vec2 d = pixel * clamp(.018 / (pixel.y * z), 2., 12.);
      float scale = z*z / .3;
      float occ = cavity(vec2(d.x,0.), depth, scale) + cavity(vec2(0.,d.y), depth, scale)
                + cavity(d * .51, depth, scale) + cavity(d * vec2(.51,-.51), depth, scale);
      c *= 1. - occ * .085;
    }
    if (shutter > 0.) {
      vec4 previous = reprojection * vec4(vec3(st, depth)*2. - 1., 1.);
      vec2 velocity = (st - (.5 + .5 * previous.xy / max(.01, previous.w))) * shutter;
      // Keep the player sharp. Limit blur on hard turns and camera cuts.
      velocity *= smoothstep(.11, .35, length(st - vec2(.5,.35)));
      velocity *= min(1., .026 / max(.0001, length(velocity)));
      if (length(velocity) > pixel.x) {
        vec3 sum = vec3(0.);
        for (int i=1; i<=5; ++i) sum += texture2D(frame, st - velocity * (float(i)*.2)).rgb;
        c = (c + sum) / 6.;
      }
    }
    c += .18 * texture2D(bloom, st).rgb;
    float luminance = dot(c, vec3(.2126,.7152,.0722));
    c = mix(vec3(luminance), c, 1.065);
    c *= mix(vec3(.95,1.,1.09), vec3(1.045,1.01,.985), smoothstep(.03, .95, luminance));
    c *= 1. - .23 * smoothstep(.18, .72, distance(st,vec2(.5)));
    gl_FragColor = vec4(max(c, 0.), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <dithering_fragment>
  }
`;

export function createFinish(renderer) {
  const gl = renderer.getContext();
  const hdr = renderer.extensions.has('EXT_color_buffer_float');
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const samples = gl.getInternalformatParameter(gl.RENDERBUFFER, hdr ? gl.RGBA16F : gl.RGBA8, gl.SAMPLES);
  const frame = new THREE.WebGLRenderTarget(1, 1, {
    type, samples: Math.min(4, samples?.[0] ?? 0), depthTexture: new THREE.DepthTexture(1, 1),
  });
  const bloom = new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false });
  const temp = bloom.clone();
  const previous = new THREE.Matrix4();
  const reprojection = new THREE.Matrix4();
  const pixel = new THREE.Vector2();
  const quad = new FullScreenQuad();
  const pass = (fragmentShader, values) => new THREE.ShaderMaterial({
    uniforms: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }])),
    vertexShader, fragmentShader, depthTest: false, depthWrite: false,
  });
  const extract = pass(highlights, { pixel, frame: frame.texture });
  const gaussian = pass(blur, { axis: new THREE.Vector2(), source: bloom.texture });
  const output = pass(composite, {
    frame: frame.texture, depthMap: frame.depthTexture, bloom: bloom.texture, pixel, reprojection, shutter: 0, nearFar: 1,
  });
  output.dithering = true;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const draw = (material, target) => {
    renderer.setRenderTarget(target);
    quad.material = material;
    quad.render(renderer);
  };

  return {
    resize(w, h) {
      frame.setSize(w, h);
      pixel.set(1 / w, 1 / h);
      bloom.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
      temp.setSize(bloom.width, bloom.height);
    },
    render(scene, camera, game, dt) {
      renderer.setRenderTarget(frame);
      renderer.render(scene, camera);
      draw(extract, bloom);
      gaussian.uniforms.axis.value.set(1 / bloom.width, 0);
      gaussian.uniforms.source.value = bloom.texture;
      draw(gaussian, temp);
      gaussian.uniforms.axis.value.set(0, 1 / bloom.height);
      gaussian.uniforms.source.value = temp.texture;
      draw(gaussian, bloom);
      reprojection.multiplyMatrices(previous, camera.matrixWorld).multiply(camera.projectionMatrixInverse);
      previous.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const speed = THREE.MathUtils.smoothstep(game.player.speed, 25, 72);
      output.uniforms.nearFar.value = 1 - camera.near / camera.far;
      output.uniforms.shutter.value = game.state === 'racing' && !reduced.matches && dt > 0
        ? speed * Math.min(.75, .008 / dt) : 0;
      draw(output, null);
    },
    dispose() {
      for (const resource of [quad, extract, gaussian, output, frame, temp, bloom]) resource.dispose();
    },
  };
}
