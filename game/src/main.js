// MONSOON DRIFT GP — boot and the one loop. Input is read every frame, the world
// advances in fixed 1/60 s steps, and the renderer paints what is there. The game
// moves between four screens: title, countdown, play and race over.
//
// ?seed=N fixes the race. ?shot=cover|start|boost|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import { createWorld, EVENT_OVER } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = createTrack();
const world = createWorld(createRandom(seed), track);
const renderer = createRenderer(canvas, track);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, track, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_COUNTDOWN;
    announce('Lights out. Three laps in the monsoon rain.');
  }

  function endRace() {
    screen = SCREEN_OVER;
    const player = world.state.cars[0];
    if (player.finishMs > 0 && (best === 0 || player.finishMs < best)) {
      best = player.finishMs;
      saveBest(best);
    }
    announce(`Finished ${player.position || 1} of 6. Time ${player.finishMs} milliseconds. Best ${best}.`);
  }

  function frame(now) {
    const inputState = input.read();
    if (inputState.pause && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
      screen = SCREEN_TITLE;
      announce('Paused. Press Enter to race.');
    }
    if (screen === SCREEN_TITLE && inputState.confirm) {
      startRace();
    } else if (screen === SCREEN_OVER && inputState.confirm) {
      startRace();
    }
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
      last = now;
      accumulator += elapsed;
      while (accumulator >= STEP) {
        const events = world.step(STEP, inputState, false);
        accumulator -= STEP;
        if (events & EVENT_OVER) {
          endRace();
          break;
        }
      }
      if (world.state.phase === 'race' && screen === SCREEN_COUNTDOWN) screen = SCREEN_PLAY;
    } else {
      last = now;
    }
    renderer.draw(world.state, track, screen, best);
    requestAnimationFrame(frame);
  }

  announce('Monsoon Drift GP. Press Enter to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
