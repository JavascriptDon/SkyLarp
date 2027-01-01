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
  { name: 'You', color: '#ff421c', accent: '#48f4ff' },
  { name: 'Captain Crouton', color: '#ffc02b', accent: '#ff6334' },
  { name: 'Miso', color: '#f02589', accent: '#ffe475' },
  { name: 'Doctor Dill', color: '#12c987', accent: '#d2ff4a' },
  { name: 'Plum Pluto', color: '#9145ff', accent: '#ff68ce' },
  { name: 'Pocket Comet', color: '#1366e5', accent: '#63ffda' },
];
