import { CatmullRomCurve3, Vector3 } from 'three';
import { createJetRoute } from './jet.js';
import { CHECKPOINTS, LAPS, MEGA_JUMP, PHYSICS, ROAD_HALF_WIDTH, WALL_OFFSET } from './config.js';
import { clamp, mod, seededRandom, wrapDelta } from './math.js';

// [x, y, z] control points of the floating circuit. The race starts at the first one, heading +z.
// Lap: climb, banked sky turn, plunge, broken-track mega jump, corkscrew spiral, wobbly bridge,
// mushroom garden, hammer bends, collapsing bridge, wave road home.
const CONTROL = [
  [0, 0, 0], [0, 0, 55], [0, 12, 120], [0, 30, 185], [10, 39, 232], [45, 42, 262], [100, 42, 268],
  [145, 40, 246], [163, 34, 205], [161, 22, 150], [160, 9, 95], [160, 6, 55], [160, 6, 10], [160, 6, -40],
  [160, 6, -90], [160, 6, -140], [162, 7, -185], [173, 10, -212], [200, 13, -224], [227, 16, -212],
  [239, 19, -185], [227, 22, -158], [200, 24, -146], [173, 26, -158], [161, 29, -188], [157, 30, -228],
  [132, 31, -256], [80, 30, -265], [20, 27, -265], [-40, 22, -250], [-78, 15, -205], [-86, 10, -150],
  [-86, 8, -95], [-90, 9, -45], [-122, 12, -8], [-130, 16, 50], [-102, 18, 92], [-62, 16, 96],
  [-44, 12, 65], [-42, 8, 15], [-42, 5, -35],
];

// From the wave road back to the grid. The grid approach stays straight on every course.
const FINISHES = {
  ring: { name: 'BASALT HOOK', colour: '#a56841', points: [
    [-43, 4, -62], [-35, 3, -91], [-8, 3, -109], [20, 4, -124], [44, 4, -106],
    [42, 3, -81], [17, 2, -62], [2, 0, -42], [0, 0, -26],
  ] },
  velocity: { name: 'ION RUNWAY', colour: '#337a8a', points: [
    [-49, 4, -95], [-47, 5, -139], [-34, 7, -165], [-12, 7, -166],
    [0, 4, -140], [0, 1, -107], [0, 0, -55],
  ] },
  loop: { name: 'ECLIPSE CROSSING', colour: '#725780', points: [
    [-42, 8, -62], [-34, 17, -95], [0, 28, -120], [33, 26, -139], [50, 19, -163],
    [39, 12, -187], [12, 7, -190], [0, 3, -166], [0, 0, -120], [0, 0, -55],
  ] },
};

const SAMPLES = 1100;

export const COURSES = {
  ring: { name: 'Kepler Ring', intro: 'Drift through the asteroid belt, then take flight through a molten core.' },
  velocity: { name: 'Kepler Velocity', intro: 'Launch down a 250-metre straight and thread the rings of a plasma-green planet.' },
  loop: { name: 'Kepler Loop', intro: 'Climb the 48-metre loop, then fly the tightest slalom through a violet core.' },
};

/** What one side of a fork can offer. half is half the road width; lift raises or dips it. */
export const ROUTES = {
  turbo: { name: 'EXPRESS LINE', colour: '#ba925c', half: 4.4, lift: 7, rails: false },
  loot: { name: 'CARGO LANE', colour: '#98acb4', half: 5.75, lift: 0, rails: true },
  bouncy: { name: 'TRANSFER LANE', colour: '#b8b5a8', half: 5.75, lift: -5, rails: true },
};
const SPLIT = { near: 5.75, far: 15, ease: 34 };
const smoothstep = (t) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
/** 0 outside [a, b], easing to 1 over `fade` metres inside it. */
const windowed = (d, a, b, fade) => (d <= a || d >= b ? 0 : smoothstep(Math.min(d - a, b - d) / fade));

/** Horizontal distance flown off the mega ramp at a given speed. Mirrors the kart physics. */
export function jumpRange(speed, drop = 0) {
  const { rampHeight, rampLength } = MEGA_JUMP;
  const vy = speed * (rampHeight / rampLength);
  const g = PHYSICS.gravity;
  return (speed * (vy + Math.sqrt(vy * vy + 2 * g * (rampHeight + drop)))) / g;
}

export function createTrack(id = 'ring') {
  const velocity = id === 'velocity';
  const looped = id === 'loop';
  // Expand the spiral around the mass driver and scallop the outer asteroid belt.
  // Landmarks use the same map so the gates, warnings and bridges follow the road.
  const orbit = (x, y, z) => {
    if (velocity) {
      const straight = 130 * smoothstep(z / 120);
      const outer = smoothstep((-x - 40) / 85);
      return new Vector3(x * 1.58 - outer * 65, y * 0.88,
        z + straight - Math.max(0, -z - 135) * 0.55);
    }
    if (looped && x >= 0 && x <= 10 && z > 0) {
      x += 28 * smoothstep((z - 30) / 40) * (1 - smoothstep((z - 120) / 90));
    }
    const belt = smoothstep((-x - 35) / 60);
    const planet = smoothstep((x - 155) / 60) * smoothstep((-z - 100) / 50);
    return new Vector3(x + planet * 35 - belt * (27 + 20 * Math.sin(z / 46)),
      y * (1 + planet * 0.55 + belt * 0.45), z + planet * 13);
  };
  const finish = FINISHES[id];
  const points = [...CONTROL, ...finish.points].map((p) => orbit(...p));
  const segments = 40;
  if (looped) {
    // Separate the mouths by more than a road width so their rails clear each other.
    const ring = Array.from({ length: segments + 1 }, (_, i) => {
      const u = i / segments, angle = 2 * Math.PI * u;
      return new Vector3(28 * smoothstep(u), 24 * (1 - Math.cos(angle)), 50 + 24 * Math.sin(angle));
    });
    points.splice(1, 1, new Vector3(0, 0, 32), ...ring, new Vector3(28, 0, 70), new Vector3(28, 1, 88));
  }
  const curve = new CatmullRomCurve3(points, true, 'centripetal');
  curve.arcLengthDivisions = 6000;
  const length = curve.getLength();
  const step = length / SAMPLES;

  const samples = [];
  for (let i = 0; i < SAMPLES; i++) {
    const u = i / SAMPLES;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    const control = looped ? curve.getUtoTmapping(u) * points.length : -1;
    const onLoop = control >= 2 && control <= 2 + segments;
    const pitch = onLoop ? Math.atan2(t.y, t.z) : 0;
    const flat = Math.hypot(t.x, t.z);
    const tx = onLoop ? 0 : t.x / flat;
    const tz = onLoop ? 1 : t.z / flat;
    samples.push({
      s: i * step, x: p.x, y: p.y, z: p.z,
      tx, tz,
      rx: -tz, rz: tx, // unit vector to the driver's right
      heading: Math.atan2(tx, tz),
      slope: onLoop ? t.y : t.y / flat,
      upY: Math.cos(pitch), upZ: -Math.sin(pitch),
    });
  }

  /** Distance along the lap of the point nearest a landmark, so features follow the layout. */
  const mark = (x, z, y) => {
    const target = orbit(x, y ?? 0, z);
    let best = samples[0];
    let bestD = Infinity;
    for (const p of samples) {
      const d = (p.x - target.x) ** 2 + (p.z - target.z) ** 2 + (y === undefined ? 0 : (p.y - target.y) ** 2);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best.s;
  };

  // The mega jump. The gap is exactly what a kart at MEGA_JUMP.minSpeed can fly.
  // Leave a straight landing zone before the forks, even at full boost.
  const lip = mark(160, 40);
  let gapLength = jumpRange(MEGA_JUMP.minSpeed);
  const heightAtS = (s) => samples[Math.floor(mod(s, length) / step) % SAMPLES].y;
  gapLength = jumpRange(MEGA_JUMP.minSpeed, heightAtS(lip) - heightAtS(lip + gapLength));
  const jump = { lip, end: lip + gapLength, length: gapLength, retry: lip - 115, fuel: lip - 62 };

  const banks = [
    { from: mark(10, 232), to: mark(163, 205), tilt: 0.36 },
    { from: mark(162, -185, 7), to: mark(161, -188, 29), tilt: 0.3 },
    { from: mark(-86, -45), to: mark(-44, 65), tilt: -0.22 },
  ];
  const zone = (a, b) => ({ from: a, to: b });
  const bridge = zone(mark(125, -258), mark(5, -265)); // wobbly, no rails
  const collapse = zone(mark(-43, 45), mark(-42, 5));
  const wave = zone(mark(-42, -5), mark(-41, -52)); // bouncing road
  if (velocity) banks.push({ from: mark(-49, -95), to: mark(0, -140), tilt: -0.28 });
  const ice = zone(lip + gapLength + 25, mark(162, -185, 7));
  const surfaces = [{ type: 'ice', start: ice.from, end: ice.to }];
  const open = [bridge];

  const checkpoints = Array.from({ length: CHECKPOINTS }, (_, i) => (i * length) / CHECKPOINTS);
  const itemRows = [mark(0, looped ? 84 : 55), mark(100, 268), mark(227, -158), mark(-86, -120), mark(-102, 92)];

  const inside = (s, z) => { const d = mod(s, length); return d > z.from && d < z.to; };

  // Places where the road can split in two. Which are open is re-rolled every race.
  const snap = (s) => Math.round(s / step) * step;
  const firstFork = velocity || looped ? [[0, 122], [3, 215]] : [[0, 40], [0, 153]];
  const forks = [firstFork, [[160, -65], [161, -168]], [[-84, -165], [-86, -70]]]
    .map(([a, b]) => ({ from: snap(mark(...a)), to: snap(mark(...b)), open: false, lanes: { '-1': 'loot', 1: 'turbo' } }));
  const forkAt = (s) => forks.find((f) => f.open && inside(s, f));

  /** The side of an open fork that a spot belongs to, or null on ordinary road. */
  function lane(s, lateral) {
    const fork = forkAt(s);
    if (!fork) return null;
    const d = mod(s, length) - fork.from;
    const span = fork.to - fork.from;
    const side = lateral < 0 ? -1 : 1;
    const type = fork.lanes[side];
    const route = ROUTES[type];
    const k = smoothstep(Math.min(d, span - d) / SPLIT.ease);
    return {
      fork, side, type, route, k,
      centre: side * (SPLIT.near + (fork.reach - SPLIT.near) * k),
      half: SPLIT.near + (route.half - SPLIT.near) * k,
      rails: route.rails || k < 0.98, // the split and the merge always have rails
      lift: route.lift * fork.loft * windowed(d, 10, span - 10, 36),
    };
  }
  const liftAt = (s, lateral) => lane(s, lateral)?.lift ?? 0;
  const liftSlope = (s, lateral) => (liftAt(s + 1, lateral) - liftAt(s - 1, lateral)) / 2;
  const homeLateral = (s, lateral) => lane(s, lateral)?.centre ?? 0;
  const keepOnRoad = (s, lateral) => {
    const l = lane(s, lateral);
    return l ? clamp(lateral, l.centre - l.half + 1, l.centre + l.half - 1) : lateral;
  };
  const surfaceAt = (s) => (inside(s, ice) && !forkAt(s) ? 'ice' : 'road');
  const isOpen = (s) => open.some((z) => inside(s, z));

  const track = {
    id, ...COURSES[id],
    finishSector: { name: finish.name, colour: finish.colour, from: wave.to },
    loop: looped ? zone(mark(0, 32, 0), mark(0, 70, 0)) : null,
    length, step, samples, forks, forkBoxes: [], jump, banks, bridge, collapse, wave, surfaces, checkpoints, itemRows,
    halfWidth: ROAD_HALF_WIDTH, wallOffset: WALL_OFFSET,
    /** Race clock in seconds. Drives everything that moves. */
    time: 0,
    hazards: [], boostPads: [], ramps: [], cannon: null, variant: 0,
    // Where the golden mushroom throws a kart, and whether it is golden right now.
    leapTo: bridge.to + 38, lucky: null, luck: [], golden: false,							 
  };

  const rampAt = (r) => {
    if (!r.period) return r.height;
    // Surprise ramps rise out of the road, wait, then drop away.
    const t = mod(track.time + r.phase, r.period);
    return r.height * clamp(Math.min(t, r.period * 0.55 - t) * 2.5, 0, 1);
  };

  function bankAt(s) {
    const d = mod(s, length);
    let tilt = 0;
    for (const b of banks) tilt += b.tilt * windowed(d, b.from, b.to, 30);
    const w = windowed(d, bridge.from, bridge.to, 18);
    if (w) tilt += w * 0.2 * Math.sin(track.time * 1.5 + d * 0.035 + track.variant);
    return tilt;
  }
  const bankOffset = (s, lateral) => bankAt(s) * clamp(lateral, -WALL_OFFSET, WALL_OFFSET) + liftAt(s, lateral);

  /** Vertical bounce of the wave road. */
  const waveAt = (s) => {
    const d = mod(s, length);
    const w = windowed(d, wave.from, wave.to, 12);
    return w ? w * 1.1 * Math.sin((d - wave.from) * 0.3 - track.time * 3.2) : 0;
  };

  /** State of one half (-1 left, 1 right) of the collapsing bridge: 'solid', 'warn' or 'gone'. */
  function collapseState(side, time = track.time) {
    const t = mod(time + track.variant * 3 + (side > 0 ? 4 : 0), 8);
    return t < 2.2 ? 'gone' : t > 6.5 ? 'warn' : 'solid';
  }

  /** Is there road under this spot? */
  function hasDeck(s, lateral) {
    const d = mod(s, length);
    const l = lane(d, lateral);
    if (l) return Math.abs(lateral - l.centre) <= l.half + (l.rails ? 0.1 : 0.5);
    if (d > jump.lip && d < jump.end) return false;
    if (isOpen(d) && Math.abs(lateral) > ROAD_HALF_WIDTH + 0.5) return false;
    if (inside(d, collapse) && collapseState(lateral < 0 ? -1 : 1) === 'gone') return false;
    return true;
  }

  /** Height of the driving surface above the centre line: ramps, banking and bouncing road. */
  function rampHeight(s, lateral) {
    let h = bankOffset(s, lateral) + waveAt(s);
    const big = wrapDelta(s - (jump.lip - MEGA_JUMP.rampLength), length);
    if (big >= 0 && big <= MEGA_JUMP.rampLength) h += (big / MEGA_JUMP.rampLength) * MEGA_JUMP.rampHeight;
    for (const r of track.ramps) {
      const d = wrapDelta(s - r.start, length);
      if (d >= 0 && d <= r.length && Math.abs(lateral - r.lateral) <= r.halfWidth) h += (d / r.length) * rampAt(r);
    }
    return h;
  }

  /** Interpolated centre-line frame at distance s. */
  function frame(s) {
    const f = mod(s, length) / step;
    const i = Math.floor(f) % SAMPLES;
    const a = samples[i];
    const b = samples[(i + 1) % SAMPLES];
    const k = f - Math.floor(f);
    const tx = a.tx + (b.tx - a.tx) * k;
    const tz = a.tz + (b.tz - a.tz) * k;
    const n = Math.hypot(tx, tz);
    return {
      x: a.x + (b.x - a.x) * k,
      y: a.y + (b.y - a.y) * k,
      z: a.z + (b.z - a.z) * k,
      tx: tx / n, tz: tz / n, rx: -tz / n, rz: tx / n,
      heading: Math.atan2(tx, tz),
      slope: a.slope + (b.slope - a.slope) * k,
      upY: a.upY + (b.upY - a.upY) * k,
      upZ: a.upZ + (b.upZ - a.upZ) * k,
    };
  }

  /** World position of a point given as distance along the track and offset to the right. */
  function pointAt(s, lateral = 0) {
    const f = frame(s);
    return { x: f.x + f.rx * lateral, y: f.y + bankOffset(s, lateral) + waveAt(s), z: f.z + f.rz * lateral, heading: f.heading };
  }

  /**
   * Nearest track coordinates for a world position. With a hint index only the neighbouring
   * samples are searched, so a kart can never jump to another level of the spiral.
   */
  function locate(x, z, hint = -1) {
    let best = 0;
    let bestD = Infinity;
    const from = hint < 0 ? 0 : hint - 25;
    const to = hint < 0 ? SAMPLES - 1 : hint + 25;
    for (let j = from; j <= to; j++) {
      const i = mod(j, SAMPLES);
      const p = samples[i];
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    const p = samples[best];
    const along = clamp((x - p.x) * p.tx + (z - p.z) * p.tz, -step, step);
    const s = mod(p.s + along, length);
    const f = frame(s);
    const lateral = (x - f.x) * f.rx + (z - f.z) * f.rz;
    return { index: best, s, lateral, y: f.y, heading: f.heading };
  }

  /** Where a kart that fell at distance s is put back. */
  function respawnAt(s) {
    const d = mod(s, length);
    if (d > jump.retry && d < jump.end + 25) return jump.retry;
    const fork = forks.find((f) => f.open && d > f.from - 2 && d < f.to + 5);
    if (fork) return fork.from - 15;
    for (const z of [bridge, collapse]) if (d > z.from - 5 && d < z.to + 10) return z.from - 35;
    return mod(d - 12, length);
  }

  /** Re-roll the hazards, pads and surprises for a new race. */
  function shuffle(seed) {
    const random = seededRandom(seed * 7919 + 17);
    const pick = (list) => list[Math.floor(random() * list.length)];
    const flip = () => (random() < 0.5 ? -1 : 1);
    track.variant = random() * 6.28;
    const layout = seededRandom(seed * 1891 + 23);

    // At least two of the three forks open, each pairing two different routes.
    const shut = Math.floor(random() * 4);
    const types = Object.keys(ROUTES);
    forks.forEach((f, i) => {
      f.open = i !== shut;
      f.reach = 13.5 + layout() * 4.5;
      f.loft = 0.75 + layout() * 0.55;
      const first = pick(types);
      const second = pick(types.filter((x) => x !== first));
      f.lanes = { '-1': first, 1: second };
    });
    const forked = (from, to = from) => forks.some((f) => f.open && to > f.from - 8 && from < f.to + 8);

    track.boostPads = [
      { s: mark(0, 30), lateral: 0 },
      { s: jump.lip - 36, lateral: 0, sway: 4.2, period: 3.2, phase: random() * 3 },
      { s: mark(161, 175), lateral: 3 * flip() },
      { s: mark(161, -188, 29), lateral: 0, sway: 3.5, period: 4, phase: random() * 4 },
      { s: mark(-86, -185), lateral: 3 * flip() },
      ...(velocity ? [{ s: mark(0, -130), lateral: 0 }, { s: mark(0, -72), lateral: 0 }]
        : [{ s: mark(0, -55, 0), lateral: 0 }]),
    ].filter((p) => !forked(p.s, p.s + 8)).map((p) => ({ length: 8, halfWidth: 2.4, sway: 0, period: 1, phase: 0, ...p }));

    // Surprise ramps cover half the road and are not always up.
    const spots = [mark(80, 267), mark(200, -224), mark(-86, -165), mark(-130, 20), mark(0, velocity ? 175 : 90)];
    spots.splice(Math.floor(random() * spots.length), 1);
    track.ramps = spots.filter((s) => !forked(s, s + 8)).map((start) => ({ start, length: 8, height: 2, lateral: 3.5 * flip(), halfWidth: 3.2, period: 6 + random() * 3, phase: random() * 8 }));

    const hazards = [];
    const add = (kind, s, extra) => hazards.push({ kind, s, phase: random() * 6.28, lateral: 0, ...extra });
    for (const [x, z] of [[-86, -112], [-87, -82], [-90, -55]]) add('mushroom', mark(x, z) + random() * 8, { lateral: pick([-4.5, -2, 2, 4.5]), radius: 1.6 });
	// The mushroom before the wobbly bridge is always there. On lucky laps it turns golden.
    add('mushroom', mark(200, -146), { lateral: 3 * flip(), radius: 1.6, lucky: true });
    add('hammer', mark(-124, -5), { speed: flip() * (1.5 + random() * 0.5), radius: 1.1, reach: 6.5 });
    add('swinger', mark(-130, 40), { speed: 1.5 + random() * 0.5, radius: 1.6, reach: 7 });
    add('swinger', mark(100, 268) + 18, { speed: 1.2 + random() * 0.6, radius: 1.6, reach: 7 });
    add('hammer', mark(-70, 98), { speed: flip() * (1.4 + random() * 0.6), radius: 1.1, reach: 6.5 });
    // Giant balls rolling down the climb towards the racers.
    const rollerStart = mark(0, velocity ? 135 : 70);
    for (const lane of [-3.8, 3.8]) add('roller', rollerStart, { run: mark(0, 215) - rollerStart, lateral: lane, speed: 13 + random() * 5, radius: 2.2 });
    add('roller', mark(-86, -150) - 40, { run: 75, lateral: pick([-3, 0, 3]), speed: 9 + random() * 4, radius: 1.9 });
    // Hazards that would hang over the gap in a fork give way to what the routes hold.
    track.hazards = hazards.filter((h) => !forked(h.s, h.s + (h.run ?? 0)));
    track.forkBoxes = [];
    for (const f of forks.filter((x) => x.open)) {
      const span = f.to - f.from;
      for (const side of [-1, 1]) {
        const type = f.lanes[side];
        const mid = side * f.reach;
        if (type === 'turbo') for (const d of [34, span - 44]) track.boostPads.push({ s: f.from + d, length: 8, lateral: mid, halfWidth: 2.4, sway: 0, period: 1, phase: 0 });
        if (type === 'loot') for (const d of [span * 0.4, span * 0.6]) for (const x of [-3, 0, 3]) track.forkBoxes.push({ s: f.from + d, lateral: mid + x });
        if (type === 'bouncy') [-2.5, 2.5, -1].forEach((x, i) => track.hazards.push({ kind: 'mushroom', s: f.from + 36 + i * ((span - 72) / 2), lateral: mid + x, radius: 1.5, phase: i * 2 }));
      }
    }

  // Its own dice, so the luck never changes where anything else lands.
    const luck = seededRandom(seed * 31337 + 5);
    track.luck = Array.from({ length: LAPS }, () => luck() < 0.5);
    if (!track.luck.includes(true)) track.luck[Math.floor(luck() * LAPS)] = true;
    track.golden = false;
    track.lucky = track.hazards.find((h) => h.lucky);
    // One accelerator per sector. Each reroll moves both its gate and its approach.
    track.hoops = [[mark(50, 262), mark(130, 253)], [mark(170, -210), mark(225, -205)], [mark(-131, 50), mark(-105, 92)]]
      .map(([from, to]) => ({ s: from + (to - from) * layout(), lateral: layout() < 0.5 ? -3.5 : 3.5 }));
    track.cannon = { s: velocity || looped ? mark(12, 235) : mark(0, 165), to: mark(145, 246), lateral: 4.6 * flip(), radius: 2, phase: random() * 10, period: 10, open: 6 };
  }

  const padLateral = (p, time = track.time) => p.lateral + (p.sway ? p.sway * Math.sin(((time + p.phase) / p.period) * Math.PI * 2) : 0);
  const cannonOpen = (time = track.time) => mod(time + track.cannon.phase, track.cannon.period) < track.cannon.open;

  /** Current collision spheres of a hazard: [{ s, lateral, x, y, z, r }]. */
  function hazardSpheres(h, time = track.time) {
    let s = h.s;
    const points = [];
    const at = (ds, lateral, lift) => {
      const p = pointAt(h.s + ds, lateral);
      points.push({ s: mod(h.s + ds, length), lateral, x: p.x, y: p.y + lift, z: p.z, r: h.radius });
    };
    if (h.kind === 'mushroom') at(0, h.lateral, 0.8);
    if (h.kind === 'roller') {
      s = h.run - mod(time * h.speed + h.phase * 30, h.run);
      at(s, h.lateral, h.radius);
    }
    if (h.kind === 'swinger') {
      const swing = Math.sin(time * h.speed + h.phase);
      at(0, swing * h.reach, 1.2 + swing * swing * 2.6);
    }
    if (h.kind === 'hammer') {
      const a = time * h.speed + h.phase;
      for (let d = 2; d <= h.reach; d += 2.2) at(Math.cos(a) * d, Math.sin(a) * d, 1);
    }
    return points;
  }

  Object.assign(track, {
    forkAt, lane, liftAt, liftSlope, homeLateral, keepOnRoad, frame, pointAt, locate, rampHeight, bankAt, waveAt, hasDeck, isOpen, surfaceAt, respawnAt,
    collapseState, rampAt, padLateral, cannonOpen, hazardSpheres, shuffle, mark, inside,
  });
  Object.assign(track, createJetRoute(track));
  shuffle(1);
  return track;
}
