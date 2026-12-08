// Keyboard and pointer input. Held keys drive the flippers and the
// plunger; one-shot presses (confirm, pause, mute, restart, nudge) are
// queued as bit flags and taken once by the loop, so a press between two
// frames is never lost and never counted twice.
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;

const LEFT_FLIPPER = new Set(['KeyZ', 'ArrowLeft']);
const RIGHT_FLIPPER = new Set(['Slash', 'ArrowRight']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const RESTART = new Set(['KeyR']);
const NUDGE_LEFT = new Set(['KeyA']);
const NUDGE_RIGHT = new Set(['KeyD']);

export function createInput(canvas) {
  let left = false;
  let right = false;
  let actions = 0;
  let nudge = 0;
  let spaceHeld = false;
  let plungerRelease = false;
  let pointerLeft = false;
  let pointerRight = false;

  function press(code) {
    if (LEFT_FLIPPER.has(code)) left = true;
    else if (RIGHT_FLIPPER.has(code)) right = true;
    else if (CONFIRM.has(code)) {
      actions |= ACTION_CONFIRM;
      if (code === 'Space') spaceHeld = true;
    } else if (PAUSE.has(code)) actions |= ACTION_PAUSE;
    else if (MUTE.has(code)) actions |= ACTION_MUTE;
    else if (RESTART.has(code)) actions |= ACTION_RESTART;
    else if (NUDGE_LEFT.has(code)) nudge = -1;
    else if (NUDGE_RIGHT.has(code)) nudge = 1;
    else return false;
    return true;
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      if (CONFIRM.has(event.code)) event.preventDefault();
      return;
    }
    if (press(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT_FLIPPER.has(event.code)) left = false;
    else if (RIGHT_FLIPPER.has(event.code)) right = false;
    else if (event.code === 'Space' && spaceHeld) {
      spaceHeld = false;
      plungerRelease = true;
    }
  });
  // A key released while the tab is hidden never sends keyup: let go of
  // everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    spaceHeld = false;
    pointerLeft = false;
    pointerRight = false;
  });

  // Click the left/right half of the table to fire a flipper; on the title
  // or game-over screen a click starts the game.
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * FIELD.width;
    if (x < FIELD.width / 2) pointerLeft = true;
    else pointerRight = true;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointerup', () => {
    pointerLeft = false;
    pointerRight = false;
  });

  return {
    /** Held flipper state, for this frame. */
    flipper() {
      return { left: left || pointerLeft, right: right || pointerRight };
    },
    /** Is Space held down right now (charging the plunger)? */
    plungerHeld() {
      return spaceHeld;
    },
    /** True once when Space is released after being held. */
    takePlungerRelease() {
      const taken = plungerRelease;
      plungerRelease = false;
      return taken;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** One-shot nudge: -1 left, 1 right, 0 none. */
    takeNudge() {
      const taken = nudge;
      nudge = 0;
      return taken;
    },
  };
}
