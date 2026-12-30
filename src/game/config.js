export const LAPS = 3;
export const CHECKPOINTS = 12;
export const ROAD_HALF_WIDTH = 7;
export const WALL_OFFSET = 11.5; // lateral distance of the neon rails from the centre line
export const KART_RADIUS = 1.1;

export const PHYSICS = {
  maxSpeed: 32,
  boostSpeed: 45,
  topSpeed: 56,
  offroadSpeed: 18,
  reverseSpeed: 10,
  accel: 20,
  brake: 40,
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
export const MEGA_JUMP = { rampLength: 16, rampHeight: 3.2, minSpeed: 39 };

export const RACERS = [
  { name: 'You', color: '#1e6bff', accent: '#35f0ff' },
  { name: 'Pip', color: '#ff4b3e', accent: '#ffd23f' },
  { name: 'Marigold', color: '#ffb000', accent: '#ff5da2' },
  { name: 'Bramble', color: '#2fb457', accent: '#d7ff4a' },
  { name: 'Nova', color: '#9b4dff', accent: '#ff8ae2' },
  { name: 'Cobalt', color: '#14b8c4', accent: '#ffffff' },
];
