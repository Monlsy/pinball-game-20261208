// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/120 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and game over, with a bonus tally between balls.
//
// ?seed=N fixes the random pattern. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
//
// window.__pinball is the play-test handle: state, screen, start(),
// launch(charge), placeBall(x, y, vx, vy), flip(side, seconds),
// idle(seconds).
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_BALL_SERVED,
  EVENT_GAME_OVER,
  EVENT_SOUND_BONUS,
  EVENT_SOUND_BUMPER,
  EVENT_SOUND_DRAIN,
  EVENT_SOUND_FLIPPER,
  EVENT_SOUND_JACKPOT,
  EVENT_SOUND_LAUNCH,
  EVENT_SOUND_RAMP,
  EVENT_SOUND_ROLLOVER,
  EVENT_SOUND_SKILL,
  EVENT_SOUND_SLING,
  EVENT_SOUND_SPINNER,
  EVENT_SOUND_START,
  EVENT_SOUND_TARGET,
  createWorld,
} from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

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
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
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
  // Flipper holds driven by window.__pinball.flip(), in game seconds.
  const flipHold = { left: 0, right: 0 };

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. 3 balls.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function playSounds(events) {
    if (events & EVENT_SOUND_BUMPER) audio.bumper();
    if (events & EVENT_SOUND_TARGET) audio.target();
    if (events & EVENT_SOUND_ROLLOVER) audio.rollover();
    if (events & EVENT_SOUND_RAMP) audio.ramp();
    if (events & EVENT_SOUND_JACKPOT) audio.jackpot();
    if (events & EVENT_SOUND_SPINNER) audio.spinner();
    if (events & EVENT_SOUND_SLING) audio.slingshot();
    if (events & EVENT_SOUND_DRAIN) audio.drain();
    if (events & EVENT_SOUND_SKILL) audio.skill();
    if (events & EVENT_SOUND_LAUNCH) audio.launch();
    if (events & EVENT_SOUND_FLIPPER) audio.flipper();
    if (events & EVENT_SOUND_START) audio.start();
    if (events & EVENT_SOUND_BONUS) audio.bonus();
  }

  function stepWorld(dt) {
    if (flipHold.left > 0) flipHold.left -= dt;
    if (flipHold.right > 0) flipHold.right -= dt;
    const flippers = input.flipper();
    const events = world.step(dt, {
      left: flippers.left || flipHold.left > 0,
      right: flippers.right || flipHold.right > 0,
      plungerHold: input.plungerHeld(),
      plungerRelease: input.takePlungerRelease(),
      nudge: input.takeNudge(),
    });
    playSounds(events);
    if (events & EVENT_GAME_OVER) endGame();
    else if (events & EVENT_BALL_SERVED) announce(`Ball ${world.state.ballNumber}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        stepWorld(STEP);
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) break;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the ball drain unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  window.__pinball = {
    get state() {
      return world.state;
    },
    get screen() {
      return screen;
    },
    get best() {
      return best;
    },
    start() {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
    },
    launch(charge) {
      if (screen === SCREEN_PLAY) world.launch(charge ?? 1);
    },
    placeBall(x, y, vx, vy) {
      const sim = world.sim;
      sim.ball.x = x;
      sim.ball.y = y;
      sim.ball.vx = vx ?? 0;
      sim.ball.vy = vy ?? 0;
      sim.ballHeld = false;
      sim.rampRide = null;
      sim.rampCooldown = 0;
      sim.launched = true;
      sim.flipperTouched = false;
      sim.skillDone = true;
      sim.stuckTime = 0;
      sim.prevX = x;
      sim.prevY = y;
    },
    flip(side, seconds) {
      if (side === 'left' || side === 'right') flipHold[side] = seconds ?? 0.12;
    },
    idle(seconds) {
      const n = Math.round(seconds / STEP);
      for (let i = 0; i < n; i += 1) {
        if (screen !== SCREEN_PLAY) break;
        stepWorld(STEP);
      }
    },
  };

  announce('Lumen Harbor. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
