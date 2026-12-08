// The screenshot scenes behind ?shot=start|play|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, so the
// frame is what a short game really looks like and the same seed always
// gives the same frame.
import { BEST_KEY, STEP } from './config.js';
import { PHASE_OVER, PHASE_PLAY, PHASE_TITLE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 30;
const END_LIMIT_SECONDS = 600;
const CHARGE_SECONDS = 1.0;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

/**
 * One autopilot step. `flip` decides whether the pilot flips at all:
 * the play scene flips when the falling ball is over a flipper or resting
 * on one; the end scene never flips, so the ball drains.
 */
function pilotInput(world, flip, chargeTime) {
  const sim = world.sim;
  const input = { left: false, right: false, plungerHold: false, plungerRelease: false, nudge: 0 };
  if (sim.ballHeld && world.state.phase === PHASE_PLAY) {
    if (chargeTime < CHARGE_SECONDS) {
      input.plungerHold = true;
    } else {
      input.plungerRelease = true;
    }
    return input;
  }
  if (!flip || sim.ballHeld || sim.rampRide) return input;
  const b = sim.ball;
  if (b.vy > 0 && b.y > 590) {
    if (b.x < 660) input.left = true;
    else input.right = true;
  } else if (b.y > 630 && Math.abs(b.vy) < 60) {
    if (b.x < 660) input.left = true;
    else input.right = true;
  }
  return input;
}

function runPilot(world, seconds, flip) {
  const steps = Math.round(seconds / STEP);
  let chargeTime = 0;
  let bestSnap = null;
  let snapTimer = 0;
  for (let i = 0; i < steps; i += 1) {
    const input = pilotInput(world, flip, chargeTime);
    if (input.plungerHold) chargeTime += STEP;
    else if (input.plungerRelease) chargeTime = 0;
    world.step(STEP, input);
    if (world.state.phase === PHASE_OVER) break;
    // Keep the nicest mid-table moment for the screenshot: scored, ball
    // in play, not in the plunger lane.
    if (flip) {
      snapTimer += STEP;
      const b = world.sim.ball;
      if (
        snapTimer >= 0.25 &&
        world.state.score > 0 &&
        b.y > 200 &&
        b.y < 600 &&
        b.x > 350 &&
        b.x < 940 &&
        !world.sim.ballHeld &&
        !world.sim.rampRide
      ) {
        snapTimer = 0;
        bestSnap = world.snapshot();
      }
    }
  }
  if (bestSnap) world.restore(bestSnap);
}

export function stageShot(name, world) {
  const best = readBest();
  if (name === 'start') {
    world.reset();
    world.state.phase = PHASE_TITLE;
    // One rollover and one target pre-lit, ball in the plunger lane.
    world.table.rollovers[0].lit = true;
    world.table.targets[0].lit = true;
    return { screen: SCREEN_TITLE, best };
  }
  if (name === 'play') {
    world.reset();
    runPilot(world, PLAY_SECONDS, true);
    return { screen: SCREEN_PLAY, best };
  }
  if (name === 'end') {
    world.reset();
    runPilot(world, END_LIMIT_SECONDS, false);
    return { screen: SCREEN_OVER, best };
  }
  world.reset();
  return { screen: SCREEN_TITLE, best };
}
