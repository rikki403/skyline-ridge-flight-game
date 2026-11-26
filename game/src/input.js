// Keyboard and pointer input. Held keys steer; one-shot presses (start, restart,
// pause, boost) are queued as bit flags and taken once by the loop, so a press
// between two frames is never lost and never counted twice. The mouse steers too:
// moving it left/right banks the plane, up/down pitches it.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_BOOST = 4;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const BOOST = new Set(['ShiftLeft', 'ShiftRight']);

export function createInput(target) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseActive = false;
  let lastMouse = 0;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (BOOST.has(event.code)) {
      if (!event.repeat) actions |= ACTION_BOOST;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
  });
  window.addEventListener('blur', () => {
    left = false; right = false; up = false; down = false; mouseActive = false;
  });
  target.addEventListener('pointerdown', () => { actions |= ACTION_CONFIRM; });
  target.addEventListener('pointermove', (event) => {
    const rect = target.getBoundingClientRect();
    mouseX = (event.clientX - rect.left) / rect.width - 0.5;
    mouseY = (event.clientY - rect.top) / rect.height - 0.5;
    mouseActive = true;
    lastMouse = performance.now();
  });

  return {
    /** -1 left, 1 right, 0 neither or both (keys, or mouse lean when no keys held). */
    steer() {
      if (left || right) return (right ? 1 : 0) - (left ? 1 : 0);
      if (mouseActive && performance.now() - lastMouse < 2500) {
        if (mouseX > 0.08) return 1;
        if (mouseX < -0.08) return -1;
      }
      return 0;
    },
    /** -1 climb, 1 dive, 0 level (keys, or mouse lean when no keys held). */
    pitch() {
      if (up || down) return (down ? 1 : 0) - (up ? 1 : 0);
      if (mouseActive && performance.now() - lastMouse < 2500) {
        if (mouseY < -0.1) return -1;
        if (mouseY > 0.12) return 1;
      }
      return 0;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
