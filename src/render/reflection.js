import * as THREE from 'three';

// The track bends in 3D. Reflect the kart across the local deck tangent
// and fade the projection out where the surface leaves that plane.
export function createReflection(renderer, world, track) {
  const mirror = new THREE.PerspectiveCamera();
  const target = new THREE.WebGLRenderTarget(1, 1, {
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
  });
  const matrix = new THREE.Matrix4();
  const plane = new THREE.Plane();
  const point = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const clear = new THREE.Color();
  const strength = { value: 0 };
  const layer = 2;
  mirror.layers.set(layer);
  world.scene.traverse(o => { if (o.isLight) o.layers.enable(layer); });

  for (const material of world.circuit.roadMaterials) {
    material.onBeforeCompile = shader => {
      shader.uniforms.mirrorMatrix = { value: matrix };
      shader.uniforms.mirrorMap = { value: target.texture };
      shader.uniforms.mirrorStrength = strength;
      shader.vertexShader = `
        uniform mat4 mirrorMatrix;
        varying vec4 reflectionCoord;
      ` + shader.vertexShader.replace('#include <project_vertex>', `
        #include <project_vertex>
        reflectionCoord = mirrorMatrix * modelMatrix * vec4(transformed, 1.);
      `);
      shader.fragmentShader = `
        uniform sampler2D mirrorMap;
        uniform float mirrorStrength;
        varying vec4 reflectionCoord;
      ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
        if (mirrorStrength > 0. && reflectionCoord.w > 0. && reflectionCoord.w < 22.) {
          vec2 st = reflectionCoord.xy / reflectionCoord.w * .5 + .5;
          vec2 edge = min(st, 1. - st);
          float mask = smoothstep(0., .05, min(edge.x, edge.y))
                     * (1. - smoothstep(11., 22., reflectionCoord.w));
          st += (normal - nonPerturbedNormal).xy * .032;
          vec4 reflection = textureLod(mirrorMap, st, 1. + roughnessFactor * 3.);
          float gloss = 1. - smoothstep(.12, .94, roughnessFactor);
          float weight = mirrorStrength * mask * (.08 + gloss * .45);
          outgoingLight = outgoingLight * (1. - weight * reflection.a) + weight * reflection.rgb;
        }
        #include <opaque_fragment>
      `);
    };
  }

  let hero;
  return {
    resize(w, h) {
      const scale = Math.min(.5, 768 / Math.max(w, h));
      target.setSize(Math.ceil(w * scale), Math.ceil(h * scale));
    },
    render(camera, kart) {
      strength.value = 0;
      if (kart.falling || kart.airborne || !track.hasDeck(kart.s, kart.lateral)) return;
      if (hero !== world.karts.models[0].root) {
        hero = world.karts.models[0].root;
        hero.traverse(o => o.layers.enable(layer));
      }
      const frame = track.frame(kart.s);
      const bank = track.bankAt(kart.s);
      const slope = frame.slope + track.liftSlope(kart.s, kart.lateral);
      const n = plane.normal;
      if (track.loop && track.inside(kart.s, track.loop)) n.set(0, frame.upY, frame.upZ);
      else n.set(-slope * frame.tx - bank * frame.rx, 1, -slope * frame.tz - bank * frame.rz);
      n.normalize();
      plane.setFromNormalAndCoplanarPoint(n, hero.position);
      const height = plane.distanceToPoint(camera.position);
      if (height < .1) return;
      strength.value = 1;
      mirror.position.copy(camera.position).addScaledVector(n, -2 * height);
      camera.getWorldDirection(direction).reflect(n);
      mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(n);
      mirror.lookAt(point.copy(mirror.position).add(direction));
      mirror.projectionMatrix.copy(camera.projectionMatrix);
      // Mirroring the camera reverses its right axis, including the menu lens shift.
      mirror.projectionMatrix.elements[8] *= -1;
      mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
      mirror.updateMatrixWorld();
      matrix.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);

      const { scene } = world;
      const background = scene.background;
      const alpha = renderer.getClearAlpha();
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.getClearColor(clear);
      renderer.shadowMap.autoUpdate = false;
      scene.background = null;
      renderer.setClearColor(0, 0);
      renderer.setRenderTarget(target);
      renderer.render(scene, mirror);
      renderer.setClearColor(clear, alpha);
      scene.background = background;
      renderer.shadowMap.autoUpdate = shadows;
    },
    dispose() { target.dispose(); },
  };
}
