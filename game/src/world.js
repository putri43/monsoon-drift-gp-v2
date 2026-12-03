// MONSOON DRIFT GP — the race itself. Six cars run on (s, lat): distance along the
// centreline and lateral offset from it. Speed is arcade: throttle, brake, drag, and a
// corner-speed limit the AI respects. Drifting through wet corners charges BOOST;
// cyan nitro pads on the racing line top it up; Shift spends it as fire.
import { CARS, LAPS, PHYSICS, STEP, TRACK } from './config.js';

export const EVENT_OVER = 1;

const MAX_PARTICLES = 420;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// How fast a car may go through the bend `ahead` metres in front of it.
function cornerSpeed(track, s, base) {
  let worst = 0;
  for (let d = 0; d <= 260; d += 40) {
    worst = Math.max(worst, Math.abs(track.curveAt(s + d)));
  }
  // Gentle bend: full speed. Hairpin: crawl.
  return base * clamp(1 - worst * 900, 0.42, 1);
}

function makeCar(def, index) {
  // Grid order: RUBY, AZURE, JADE, YOU (P4), CINDER, NORTH — the player fights
  // up from mid-pack instead of starting on pole.
  const grid = [1, 2, 3, 0, 4, 5];
  const slot = grid.indexOf(index);
  return {
    def, index,
    s: -26 - slot * 13,
    lat: (slot % 2 === 0 ? -34 : 34),
    speed: 0,
    heading: 0,
    drift: 0,
    boost: index === 0 ? 40 : 20,
    boosting: false,
    lap: 1,
    progress: 0,
    finished: false,
    finishMs: 0,
    offTrack: false,
    slipstream: false,
    padCooldown: 0,
    wobble: index * 1.7,
    smokeAt: 0,
  };
}

export function createWorld(random, track) {
  const state = {
    cars: [],
    particles: [],
    time: 0,
    phase: 'countdown',
    countdown: 3.2,
    over: false,
    results: [],
    tip: 'DRIFT TO CHARGE',
  };

  function reset() {
    state.cars = CARS.map((def, i) => makeCar(def, i));
    state.particles = [];
    state.time = 0;
    state.phase = 'countdown';
    state.countdown = 3.2;
    state.over = false;
    state.results = [];
    state.tip = 'DRIFT TO CHARGE';
    for (const pad of track.pads) pad.lit = 0;
  }

  function spawn(kind, x, y, vx, vy, life, size) {
    if (state.particles.length >= MAX_PARTICLES) state.particles.shift();
    state.particles.push({ kind, x, y, vx, vy, life, maxLife: life, size });
  }

  function carPose(car) {
    return track.place(car.s, car.lat);
  }

  // One driver decision: throttle 0..1, brake 0..1, steer -1..1, wantBoost.
  function drive(car, dt, skill, isPlayer, input) {
    const pose = carPose(car);
    const ahead = track.curveAt(car.s + 90);
    const limit = cornerSpeed(track, car.s, PHYSICS.topSpeed) * skill;
    let throttle = 0;
    let brake = 0;
    let steer = 0;
    let wantBoost = false;
    if (isPlayer && input) {
      throttle = input.up ? 1 : 0;
      brake = input.down ? 1 : 0;
      steer = (input.left ? -1 : 0) + (input.right ? 1 : 0);
      wantBoost = !!input.boost;
    } else {
      // Autopilot: chase the racing line, brake for bends, drift the hairpin.
      const targetLat = Math.sin((car.s + car.wobble * 220) / 260) * 34;
      steer = clamp((targetLat - car.lat) / 46, -1, 1);
      if (car.speed > limit + 6) brake = 1;
      else if (car.speed < limit) throttle = 1;
      wantBoost = car.boost > 55 && Math.abs(ahead) < 0.0004 && car.speed > 150;
      // Rubber band: keep the pack fighting, never a lonely parade.
      const player = state.cars[0];
      if (car !== player) {
        const gap = player.progress - car.progress;
        if (gap > 260) throttle = 1;
        if (gap < -260) brake = 0.6;
      }
    }

    // Slipstream: tucked behind a car, same line, the air pulls you along.
    car.slipstream = false;
    for (const other of state.cars) {
      if (other === car || other.finished) continue;
      const ds = other.s - car.s;
      if (ds > 4 && ds < 95 && Math.abs(other.lat - car.lat) < 42) {
        car.slipstream = true;
        break;
      }
    }

    // Boost spend.
    car.boosting = false;
    if (wantBoost && car.boost > 2 && car.speed > 60) {
      car.boosting = true;
      car.boost = Math.max(0, car.boost - PHYSICS.boostDrain * dt);
    }

    // Speed.
    let accel = throttle * PHYSICS.accel - brake * PHYSICS.brake - car.speed * PHYSICS.drag;
    if (car.boosting) accel += car.speed * 0.55;
    if (car.slipstream) accel += PHYSICS.slipstreamBonus;
    car.speed = Math.max(0, car.speed + accel * dt);
    const offTrack = Math.abs(car.lat) > TRACK.halfWidth;
    car.offTrack = offTrack;
    if (offTrack && car.speed > PHYSICS.offTrackCap) {
      car.speed = Math.max(PHYSICS.offTrackCap, car.speed - 160 * dt);
    }
    const cap = car.boosting ? PHYSICS.topSpeed * PHYSICS.boostMult : limit;
    if (car.speed > cap) car.speed = Math.max(cap, car.speed - 200 * dt);

    // Lateral movement and drift.
    const steerAuthority = clamp(car.speed / PHYSICS.topSpeed, 0.25, 1);
    car.lat = clamp(car.lat + steer * PHYSICS.steerLat * steerAuthority * dt, -118, 118);
    const sliding = Math.abs(steer) > 0.6 && car.speed > PHYSICS.driftMinSpeed;
    car.drift = clamp(car.drift + (sliding ? dt * 2.4 : -dt * 3.2), 0, 1);
    if (sliding) car.boost = Math.min(100, car.boost + PHYSICS.driftCharge * dt);

    // Advance along the track.
    const prevS = car.s;
    car.s += car.speed * dt;
    if (car.s >= track.length) {
      car.s -= track.length;
      car.lap += 1;
      if (car.lap > LAPS && !car.finished) {
        car.finished = true;
        car.finishMs = Math.round(state.time * 1000);
      }
    }
    car.progress = (Math.min(car.lap, LAPS + 1) - 1) * track.length + car.s;

    // Nitro pads: cross one on the line and it fires.
    car.padCooldown = Math.max(0, car.padCooldown - dt);
    for (const pad of track.pads) {
      if (car.padCooldown > 0) continue;
      const crossed = prevS < pad.s && car.s >= pad.s;
      if (crossed && Math.abs(car.lat) < 62) {
        car.boost = Math.min(100, car.boost + PHYSICS.padBoost);
        car.speed = Math.min(PHYSICS.topSpeed * PHYSICS.boostMult, car.speed + PHYSICS.padKick);
        car.padCooldown = 1.5;
        pad.lit = 1;
        const p = carPose(car);
        for (let i = 0; i < 10; i += 1) {
          spawn('spark', p.x + random.range(-30, 30), p.y + random.range(-30, 30), random.range(-40, 40), random.range(-40, 40), 0.4, random.range(2, 4));
        }
      }
    }

    // Visual heading: road tangent plus steer lean plus drift slip angle.
    const targetHeading = pose.angle + steer * 0.22 + (sliding ? steer * 0.38 * car.drift : 0);
    let dh = targetHeading - car.heading;
    while (dh > Math.PI) dh -= 2 * Math.PI;
    while (dh < -Math.PI) dh += 2 * Math.PI;
    car.heading += dh * Math.min(1, dt * 10);

    // Particles: smoke while sliding, spray in the rain, fire while boosting.
    if (sliding && state.time > car.smokeAt) {
      car.smokeAt = state.time + 0.03;
      const back = track.place(car.s - 24, car.lat + (random.next() < 0.5 ? -14 : 14));
      spawn('smoke', back.x, back.y, random.range(-16, 16), random.range(-16, 16), random.range(0.5, 0.9), random.range(9, 16));
    }
    if (car.speed > 130 && random.next() < 0.5) {
      const back = track.place(car.s - 26, car.lat);
      spawn('spray', back.x + random.range(-12, 12), back.y + random.range(-12, 12), random.range(-30, 30), random.range(-10, 50), 0.35, random.range(1.5, 3));
    }
    if (car.boosting) {
      const back = track.place(car.s - 28, car.lat);
      spawn('flame', back.x, back.y, random.range(-20, 20), random.range(-20, 20), 0.22, random.range(5, 9));
    }
    return car;
  }

  function finishRace() {
    state.phase = 'over';
    state.over = true;
    const done = state.cars.filter((c) => c.finished).sort((a, b) => a.finishMs - b.finishMs);
    const running = state.cars.filter((c) => !c.finished).sort((a, b) => b.progress - a.progress);
    // Anyone still out gets a projected time from where they are.
    for (const car of running) {
      const remaining = (LAPS * track.length - car.progress) / Math.max(40, car.speed);
      car.finishMs = Math.round((state.time + remaining) * 1000);
      car.finished = true;
    }
    state.results = [...done, ...running].sort((a, b) => a.finishMs - b.finishMs);
  }

  function step(dt, input, autopilot) {
    if (state.phase === 'countdown') {
      state.countdown -= dt;
      state.time += dt;
      if (state.countdown <= 0) state.phase = 'race';
      return 0;
    }
    if (state.phase === 'over') return EVENT_OVER;
    state.time += dt;
    const player = state.cars[0];
    drive(player, dt, 1, !autopilot, autopilot ? null : input);
    for (let i = 1; i < state.cars.length; i += 1) {
      drive(state.cars[i], dt, state.cars[i].def.skill, false, null);
    }
    // Positions from progress.
    const order = [...state.cars].sort((a, b) => b.progress - a.progress);
    order.forEach((car, i) => { car.position = i + 1; });
    // Contextual tip for the bottom bar.
    const sector = track.sectorAt(player.s);
    if (player.drift > 0.4) state.tip = 'DRIFT TO CHARGE';
    else if (player.slipstream) state.tip = 'SLIPSTREAM THE CAR AHEAD';
    else if (sector === 'MONSOON HAIRPIN') state.tip = 'BRAKE BEFORE TURN-IN';
    else if (player.boost > 80) state.tip = 'SHIFT TO SPEND — FIRE ON THE STRAIGHT';
    else state.tip = 'HOLD THE RACING LINE';
    // Fade the pads back to their glow.
    for (const pad of track.pads) pad.lit = Math.max(0.25, pad.lit - dt * 0.8);
    // Particles age.
    for (const p of state.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'smoke') p.size += 26 * dt;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
    // Race ends when the player finishes, plus a short tail.
    if (player.finished && state.time * 1000 - player.finishMs > 2500) {
      finishRace();
      return EVENT_OVER;
    }
    if (state.time > 400) {
      finishRace();
      return EVENT_OVER;
    }
    return 0;
  }

  reset();
  return { state, reset, step, track, drive, carPose };
}
