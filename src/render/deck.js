import * as THREE from 'three';
import { lerp, rng } from './util.js';

function texture(data, w, h, colorSpace = THREE.NoColorSpace) {
  const map = new THREE.DataTexture(data, w, h);
  map.colorSpace = colorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return map;
}

// Periodic value noise. The lattice wraps across both edges of the texture.
function noiseLayer(w, h, spacing, random) {
  const nx = w / spacing, ny = h / spacing;
  const values = Float32Array.from({ length: nx * ny }, () => random() - 0.5);
  const ease = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const u = x / spacing, v = y / spacing;
    const i = Math.floor(u), j = Math.floor(v), next = (i + 1) % nx;
    const t = ease(u - i), top = j * nx, bottom = ((j + 1) % ny) * nx;
    return lerp(lerp(values[top + i], values[top + next], t),
      lerp(values[bottom + i], values[bottom + next], t), ease(v - j));
  };
}

// A 14 × 28 m tile of interlocked plates. Albedo, height and packed surface
// properties share the same panel cuts, fasteners and tyre wear.
export function runningSurface() {
  const w = 512, h = 1024, random = rng(207);
  const albedo = new Uint8Array(w * h * 4);
  const orm = new Uint8Array(w * h * 4);
  const normal = new Uint8Array(w * h * 4);
  const relief = new Float32Array(w * h);
  const broad = noiseLayer(w, h, 64, random), fine = noiseLayer(w, h, 8, random);
  const scratch = Float32Array.from({ length: w }, () => random() ** 4);
  for (let y = 0; y < h; y++) {
    const bend = 7 * Math.sin(y / h * Math.PI * 2);
    for (let x = 0; x < w; x++) {
      // Distances from the centre and the nearest horizontal seam.
      const d = Math.abs(x - w / 2), t = Math.abs(y % 256 - 128);
      const u = Math.abs(d - 167 - Math.max(0, t - 99) * 0.75);
      const seam = Math.min(128 - t, u, Math.abs(d - 221), Math.abs(d - 229));
      const stud = (d - 153) ** 2 + (t - 113) ** 2;
      const joint = seam < 1 || stud < 9;
      const rim = seam < 2.1 || stud < 16;
      const grain = random() - 0.5, noise = broad(x, y) * 0.68 + fine(x, y) * 0.32;
      const wear = Math.exp(-((Math.abs(x - w / 2 - bend) - 107) ** 2) / 950);
      const stripe = (d >= 233 && d < 240) || (d < 3 && y % 512 < 86)
        || (d > 202 && d < 216 && (y + d) % 256 < 5);
      const warning = d >= 241 && d < 246 && y % 256 < 196;
      const painted = (stripe || warning) && grain + noise > -0.62;
      const level = joint ? 23 : rim ? 99 : (d < 167 ? 69 : d < 221 ? 79 : 48)
        + 17 * noise + 15 * grain - wear * (14 + 13 * scratch[x]);
      const k = y * w + x, i = k * 4;
      albedo[i] = painted ? (warning ? 255 : 199) : level - 9;
      albedo[i + 1] = painted ? (warning ? 103 : 221) : level + 2;
      albedo[i + 2] = painted ? (warning ? 45 : 227) : level + 19;
      albedo[i + 3] = 255;
      orm[i] = joint ? 75 : seam < 4 ? 213 : 255;
      orm[i + 1] = joint ? 220 : painted ? 147 : 138 - wear * 44 + noise * 65 + grain * 20;
      orm[i + 2] = painted ? 25 : rim ? 206 : 113;
      orm[i + 3] = 255;
      relief[k] = (joint ? -1.1 : rim ? -0.38 : painted ? 0.18 : 0)
        + 0.085 * grain + 0.2 * noise - 0.06 * wear * scratch[x];
    }
  }
  // Central differences with wrapped neighbours, in tangent space.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = relief[y * w + (x + w - 1) % w] - relief[y * w + (x + 1) % w];
      const dy = relief[((y + h - 1) % h) * w + x] - relief[((y + 1) % h) * w + x];
      const i = (y * w + x) * 4, scale = 127 / Math.sqrt(1 + dx * dx + dy * dy);
      normal[i] = 128 + dx * scale;
      normal[i + 1] = 128 + dy * scale;
      normal[i + 2] = 128 + scale;
      normal[i + 3] = 255;
    }
  }
  const detail = texture(orm, w, h);
  return new THREE.MeshStandardMaterial({
    map: texture(albedo, w, h, THREE.SRGBColorSpace), normalMap: texture(normal, w, h),
    aoMap: detail, roughnessMap: detail, metalnessMap: detail, metalness: 1, side: THREE.DoubleSide,
  });
}
