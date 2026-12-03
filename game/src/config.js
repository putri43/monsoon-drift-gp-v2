// MONSOON DRIFT GP — tuning constants for a wet night street circuit.
// All numbers are in world pixels; display speeds use KMH_PER_PX (px/s -> km/h).
export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const LAPS = 3;
export const BEST_KEY = 'monsoon-drift-gp-best-ms';
export const KMH_PER_PX = 1.25;

// Track: a closed loop, 156 px of wet asphalt. Cars live on (s, lat) — distance
// along the centreline and lateral offset from it — so the race is always on the road.
export const TRACK = {
  halfWidth: 78,
  // Control points of the closed Catmull-Rom loop (world 2800 x 1900).
  points: [
    [520, 1520], [1200, 1560], [1950, 1540], [2400, 1420],
    [2560, 1080], [2440, 720], [2050, 540], [1680, 660],
    [1380, 470], [1050, 610], [760, 480], [520, 720],
    [430, 1050], [560, 1360],
  ],
  samplesPerSegment: 26,
};

// Nitro pads sit on the racing line at these fractions of the lap.
export const NITRO_PADS = [0.06, 0.44, 0.76];

// Six cars: the player (cyan #7) plus five named rivals.
export const CARS = [
  { name: 'YOU', number: 7, color: '#22d3ee', dark: '#0e7490', skill: 1.0, player: true },
  { name: 'RUBY', number: 1, color: '#f43f5e', dark: '#9f1239', skill: 0.985 },
  { name: 'AZURE', number: 2, color: '#3b82f6', dark: '#1e40af', skill: 0.975 },
  { name: 'JADE', number: 3, color: '#34d399', dark: '#065f46', skill: 0.965 },
  { name: 'CINDER', number: 4, color: '#fb923c', dark: '#9a3412', skill: 0.955 },
  { name: 'NORTH', number: 5, color: '#facc15', dark: '#854d0e', skill: 0.945 },
];

export const PHYSICS = {
  accel: 118,          // px/s^2 on throttle
  brake: 260,          // px/s^2 on brake
  drag: 0.22,          // per second, proportional
  topSpeed: 236,       // px/s (~295 km/h)
  offTrackCap: 118,    // px/s while off the asphalt
  steerLat: 250,       // px/s lateral at full lock and speed
  driftMinSpeed: 150,  // px/s before a slide can start
  driftCharge: 26,     // boost meter per second of drifting
  boostDrain: 42,      // meter per second while boosting
  boostMult: 1.32,     // speed multiplier while boosting
  padBoost: 34,        // meter gained from a nitro pad
  padKick: 42,         // instant px/s kick from a nitro pad
  slipstreamBonus: 12, // px/s while tucked behind a car
};
