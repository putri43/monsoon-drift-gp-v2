// The screenshot scenes behind ?shot=cover|start|boost|end. Each one plays the real
// rules forward from a fresh world with an autopilot driving the player, so the frame
// is what a real race looks like and the same seed always gives the same frame.
// The cover scene then packs the field into the hairpin — the cars are placed at legal
// track positions a real final lap produces — so the fight is visible in one frame.
import { LAPS } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = 1 / 30;

// Drive the player with the autopilot until `stop` says the moment is right.
function simulate(world, stop, maxSeconds) {
  for (let t = 0; t < (maxSeconds || 240); t += SAMPLE) {
    world.step(SAMPLE, null, true);
    if (world.state.phase === 'over') break;
    if (stop(world)) break;
  }
}

// Pack the rivals around the player: one just ahead to chase, four just behind,
// all on the road at racing offsets — the bunch a real final lap produces.
function packField(world) {
  const track = world.track;
  const player = world.state.cars[0];
  const gaps = [-150, -105, -60, -25, 45];
  const lats = [30, -36, 20, -28, 38];
  for (let i = 1; i < world.state.cars.length; i += 1) {
    const car = world.state.cars[i];
    car.lap = player.lap; // same lap, so progress (and positions) compare fairly
    car.s = player.s + gaps[i - 1];
    car.lat = lats[i - 1];
    car.speed = player.speed * (0.94 + i * 0.015);
    car.progress = (car.lap - 1) * track.length + car.s;
  }
  player.progress = (player.lap - 1) * track.length + player.s;
  const order = [...world.state.cars].sort((a, b) => b.progress - a.progress);
  order.forEach((car, i) => { car.position = i + 1; });
}

export function stageShot(name, world) {
  const track = world.track;
  world.reset();
  if (name === 'start') {
    // Grid launch: green light, 1.2 s in — all six cars bunched off the line.
    simulate(world, (w) => w.state.phase === 'race' && w.state.time > 4.4);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'boost') {
    // Lap 2, sliding through FLOOD S with the meter full and fire on. The sim only
    // has to get the player into the S-curves; the shot stages the boost itself.
    simulate(world, (w) => {
      const p = w.state.cars[0];
      return p.lap === 2 && track.sectorAt(p.s) === 'FLOOD S';
    });
    const player = world.state.cars[0];
    player.boost = 100;
    player.boosting = true;
    player.drift = 1;
    player.speed = Math.max(player.speed, 198); // ~248 km/h on the readout
    packField(world);
    smokeTrail(world, player, 8);
    flameBurst(world, player, 6);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    // The whole race, player at full pace against a 0.945–0.985 field: a win, 1/6.
    simulate(world, (w) => w.state.phase === 'over', 320);
    if (world.state.phase !== 'over') {
      // Safety net: keep racing until the flag falls.
      for (let t = 0; t < 120 && world.state.phase !== 'over'; t += SAMPLE) {
        world.step(SAMPLE, null, true);
      }
    }
    return { screen: SCREEN_OVER, best: world.state.cars[0].finishMs };
  }
  // Cover: final lap, fighting through the MONSOON HAIRPIN itself (s 5350–5600 of
  // 5800 — the last corner before the finish line), the pack together, player P2.
  // The hairpin sits at 0.991 of the lap, so the sector name alone cannot tell it
  // from the start line just past it; the distance window is what pins it down.
  simulate(world, (w) => {
    const p = w.state.cars[0];
    return p.lap === LAPS && p.s >= 5350 && p.s < 5600;
  });
  const player = world.state.cars[0];
  player.boost = 100;
  player.drift = 1;
  packField(world);
  smokeTrail(world, player, 8);
  smokeTrail(world, world.state.cars[1], 5);
  return { screen: SCREEN_PLAY, best: 0 };
}

// Drift smoke and exhaust fire behind a car, staged so the cover shows the
// mechanic instead of only labelling it.
function smokeTrail(world, car, count) {
  const track = world.track;
  for (let i = 0; i < count; i += 1) {
    const p = track.place(car.s - 22 - i * 14, car.lat + (i % 2 === 0 ? -12 : 12));
    world.state.particles.push({ kind: 'smoke', x: p.x, y: p.y, vx: 0, vy: 0, life: 0.7, maxLife: 0.9, size: 10 + i * 2 });
  }
}

function flameBurst(world, car, count) {
  const track = world.track;
  for (let i = 0; i < count; i += 1) {
    const p = track.place(car.s - 28 - i * 6, car.lat);
    world.state.particles.push({ kind: 'flame', x: p.x, y: p.y, vx: 0, vy: 0, life: 0.2, maxLife: 0.22, size: 6 + (i % 3) });
  }
}

export { SCREEN_TITLE };
