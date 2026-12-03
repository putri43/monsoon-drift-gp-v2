// Keyboard input for MONSOON DRIFT GP: arrows/WASD to drive, Shift to spend boost,
// P to pause, Enter to confirm. Mouse click on the canvas also confirms.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();

  function codeOf(event) {
    return event.code;
  }

  function onDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!keys.has(event.code)) pressed.add(event.code);
    keys.add(event.code);
  }

  function onUp(event) {
    keys.delete(event.code);
  }

  function onClick() {
    pressed.add('MouseClick');
  }

  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  canvas.addEventListener('mousedown', onClick);

  function held(...codes) {
    return codes.some((c) => keys.has(c));
  }

  function wasPressed(...codes) {
    return codes.some((c) => pressed.has(c));
  }

  function read() {
    const input = {
      up: held('ArrowUp', 'KeyW'),
      down: held('ArrowDown', 'KeyS'),
      left: held('ArrowLeft', 'KeyA'),
      right: held('ArrowRight', 'KeyD'),
      boost: held('ShiftLeft', 'ShiftRight'),
      confirm: wasPressed('Enter', 'Space', 'MouseClick'),
      pause: wasPressed('KeyP', 'Escape'),
    };
    pressed.clear();
    return input;
  }

  return { read };
}
