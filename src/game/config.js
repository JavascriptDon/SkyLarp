export const LAPS = 3;
export const CHECKPOINTS = 12;
export const ROAD_HALF_WIDTH = 7;
export const WALL_OFFSET = 11.5; // lateral distance of the neon rails from the centre line
export const KART_RADIUS = 1.1;

export const PHYSICS = {
  maxSpeed: 54,
  boostSpeed: 68,
  topSpeed: 82,
  offroadSpeed: 30,
  reverseSpeed: 10,
  accel: 36,
  brake: 52,
  turnRate: 1.9,
  grip: 9,
  driftGrip: 2.6,
  gravity: 24,
  slopeForce: 20, // how hard hills push and pull
  momentumBleed: 8, // m/s² lost while above the current top speed
};

/** Handling on each road surface. */
export const SURFACES = {
  road: { grip: 9, driftGrip: 2.6, accel: 1, steer: 1 },
  ice: { grip: 1.9, driftGrip: 1, accel: 0.65, steer: 0.85 },
};

/** The broken-track jump: ramp shape, and the slowest speed that still clears the gap. */
export const MEGA_JUMP = { rampLength: 16, rampHeight: 3.2, minSpeed: (PHYSICS.maxSpeed + PHYSICS.boostSpeed) / 2 };

export const RACERS = [
  { name: 'You', color: '#be5b32', accent: '#d8d6c9' },
  { name: 'Captain Crouton', color: '#873a32', accent: '#bdb7a2' },
  { name: 'Miso', color: '#ac8a50', accent: '#dfd5c3' },
  { name: 'Doctor Dill', color: '#426c69', accent: '#c1cebf' },
  { name: 'Plum Pluto', color: '#535e79', accent: '#b9c3d1' },
  { name: 'Pocket Comet', color: '#698591', accent: '#e1e4db' },
];
