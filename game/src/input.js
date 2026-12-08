// Keyboard and mouse, read as one input snapshot per step. Movement keys are held;
// pass, shoot, confirm and pause fire once per press. A click on the pitch passes
// toward the clicked point when the controlled player has the ball.

export const ACTION_PASS = 1;
export const ACTION_SHOOT = 2;
export const ACTION_CONFIRM = 4;
export const ACTION_PAUSE = 8;

const PASS_KEYS = new Set(['Space', 'KeyJ']);
const SHOOT_KEYS = new Set(['KeyK', 'KeyX']);
const CONFIRM_KEYS = new Set(['Enter', 'Space', 'KeyJ']);
const PAUSE_KEYS = new Set(['KeyP', 'Escape']);
const SPRINT_KEYS = new Set(['ShiftLeft', 'ShiftRight']);
const UP_KEYS = new Set(['KeyW', 'ArrowUp']);
const DOWN_KEYS = new Set(['KeyS', 'ArrowDown']);
const LEFT_KEYS = new Set(['KeyA', 'ArrowLeft']);
const RIGHT_KEYS = new Set(['KeyD', 'ArrowRight']);

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let click = null;

  function onKeyDown(event) {
    if (event.repeat) return;
    held.add(event.code);
    pressed.add(event.code);
    if (PASS_KEYS.has(event.code) || SHOOT_KEYS.has(event.code) || event.code === 'ArrowUp' || event.code === 'ArrowDown' || event.code === 'Space') {
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  function onPointerDown(event) {
    click = toLogical(event);
    pressed.add('Pointer');
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);

  function any(keys) {
    for (const code of keys) if (pressed.has(code)) return true;
    return false;
  }

  return {
    /** The movement direction this step, from WASD or the arrow keys, normalised. */
    direction() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        if (LEFT_KEYS.has(code)) x -= 1;
        if (RIGHT_KEYS.has(code)) x += 1;
        if (UP_KEYS.has(code)) y -= 1;
        if (DOWN_KEYS.has(code)) y += 1;
      }
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length };
    },
    /** True while either Shift key is held: sprint, which drains stamina. */
    sprinting() {
      for (const code of SPRINT_KEYS) if (held.has(code)) return true;
      return false;
    },

    /** The actions pressed since the last call, as a bitmask; calling clears them. */
    takeActions() {
      let actions = 0;
      if (any(PASS_KEYS)) actions |= ACTION_PASS;
      if (any(SHOOT_KEYS)) actions |= ACTION_SHOOT;
      if (any(CONFIRM_KEYS)) actions |= ACTION_CONFIRM;
      if (any(PAUSE_KEYS)) actions |= ACTION_PAUSE;
      pressed.clear();
      return actions;
    },
    /** The latest click on the pitch in logical coordinates, or null; calling clears it. */
    takeClick() {
      const point = click;
      click = null;
      return point;
    },
    /** True when a click happened since the last takeClick. */
    hasClick() {
      return click !== null;
    },
  };
}
