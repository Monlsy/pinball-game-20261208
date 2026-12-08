// The game's rules and state, with no drawing and no browser in it:
// phases, score, multiplier, SEA/BAY lamps, jackpot, skill shot, the three
// balls, drain bonus. step() advances one fixed step and returns what
// happened as bit flags, so the caller can play sounds without the world
// knowing about audio.
import {
  BALL_R,
  BALLS_PER_GAME,
  FIELD,
  LAUNCH,
  MAX_MULTIPLIER,
  NUDGE_COOLDOWN,
  NUDGE_IMPULSE,
  SCORE,
} from './config.js';
import { buildTable } from './table.js';
import {
  EV_BUMPER,
  EV_DRAIN,
  EV_FLIPPER,
  EV_NUDGE,
  EV_PIN,
  EV_RAMP_ENTER,
  EV_ROLLOVER,
  EV_SLING,
  EV_SPINNER,
  EV_TARGET,
  createPhysics,
} from './physics.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_BONUS = 'bonus';
export const PHASE_OVER = 'over';

export const EVENT_SOUND_BUMPER = 1;
export const EVENT_SOUND_TARGET = 2;
export const EVENT_SOUND_ROLLOVER = 4;
export const EVENT_SOUND_RAMP = 8;
export const EVENT_SOUND_JACKPOT = 16;
export const EVENT_SOUND_SPINNER = 32;
export const EVENT_SOUND_SLING = 64;
export const EVENT_SOUND_DRAIN = 128;
export const EVENT_SOUND_SKILL = 256;
export const EVENT_SOUND_LAUNCH = 512;
export const EVENT_SOUND_FLIPPER = 1024;
export const EVENT_SOUND_START = 2048;
export const EVENT_SOUND_BONUS = 4096;
export const EVENT_BALL_SERVED = 8192;
export const EVENT_GAME_OVER = 16384;

const BONUS_SECONDS = 2.4;

export function createWorld(random) {
  const table = buildTable();
  const physics = createPhysics(table);

  const sim = {
    ball: { x: table.plunger.x, y: table.plunger.y, vx: 0, vy: 0 },
    ballHeld: true,
    flippers: {
      left: { angle: (32 * Math.PI) / 180, vel: 0, pressed: false },
      right: { angle: Math.PI - (32 * Math.PI) / 180, vel: 0, pressed: false },
    },
    rampRide: null,
    rampCooldown: 0,
    slingCooldown: [0, 0],
    targetCool: [0, 0, 0],
    spinnerCool: 0,
    spinnerAngle: 0,
    spinnerVel: 0,
    prevX: table.plunger.x,
    prevY: table.plunger.y,
    stuckTime: 0,
    launched: false,
    flipperTouched: false,
    skillDone: false,
    skillTopReached: false,
    lastTarget: -1,
    lastRollover: -1,
    lastSling: -1,
    random,
  };

  const state = {
    table,
    sim,
    phase: PHASE_TITLE,
    score: 0,
    best: 0,
    multiplier: 1,
    ballsLeft: BALLS_PER_GAME,
    ballNumber: 1,
    jackpotLit: false,
    plungerCharge: 0,
    plungerCharging: false,
    bonusAmount: 0,
    bonusShown: 0,
    bonusTimer: 0,
    bonusLines: [],
    nudgeCooldown: 0,
    skillFlash: 0,
    jackpotFlash: 0,
    particles: [],
    popups: [],
    elapsed: 0,
  };

  function litSea() {
    return table.rollovers.filter((r) => r.lit).length;
  }
  function litBay() {
    return table.targets.filter((t) => t.lit).length;
  }
  function updateMultiplier() {
    const lit = litSea();
    state.multiplier = Math.min(MAX_MULTIPLIER, 1 + lit + (lit === 3 ? 1 : 0));
  }

  function addPopup(x, y, text, color) {
    state.popups.push({ x, y, text, color: color ?? '#ffd75e', age: 0 });
    if (state.popups.length > 24) state.popups.shift();
  }

  function burst(x, y, color, count) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const s = 60 + random() * 220;
      state.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, age: 0, life: 0.5 + random() * 0.4, color });
    }
    if (state.particles.length > 160) state.particles.splice(0, state.particles.length - 160);
  }

  function addScore(base, x, y, label) {
    const points = base * state.multiplier;
    state.score += points;
    addPopup(x, y, `+${points}${label ? ` ${label}` : ''}`, '#ffd75e');
    return points;
  }

  function resetLamps() {
    for (const r of table.rollovers) {
      r.lit = false;
      r.inside = false;
    }
    for (const t of table.targets) t.lit = false;
    state.jackpotLit = false;
    state.multiplier = 1;
  }

  function serveBall() {
    sim.ball.x = table.plunger.x;
    sim.ball.y = table.plunger.y;
    sim.ball.vx = 0;
    sim.ball.vy = 0;
    sim.ballHeld = true;
    sim.rampRide = null;
    sim.launched = false;
    sim.flipperTouched = false;
    sim.skillDone = false;
    sim.skillTopReached = false;
    sim.stuckTime = 0;
    sim.prevX = sim.ball.x;
    sim.prevY = sim.ball.y;
    state.plungerCharge = 0;
    state.plungerCharging = false;
  }

  function reset() {
    state.score = 0;
    state.ballsLeft = BALLS_PER_GAME;
    state.ballNumber = 1;
    state.phase = PHASE_PLAY;
    state.bonusAmount = 0;
    state.bonusShown = 0;
    state.bonusLines = [];
    state.particles = [];
    state.popups = [];
    state.skillFlash = 0;
    state.jackpotFlash = 0;
    resetLamps();
    serveBall();
  }

  function launch(charge) {
    if (!sim.ballHeld || state.phase !== PHASE_PLAY) return false;
    const c = Math.max(0, Math.min(1, charge));
    sim.ball.vy = -(LAUNCH.min + (LAUNCH.max - LAUNCH.min) * c);
    sim.ball.vx = 0;
    sim.ballHeld = false;
    sim.launched = true;
    sim.flipperTouched = false;
    sim.skillDone = false;
    state.plungerCharge = 0;
    state.plungerCharging = false;
    return true;
  }

  function startDrainBonus() {
    const sea = litSea();
    const bay = litBay();
    const base = sea * 150 + bay * 250;
    state.bonusAmount = base * state.multiplier;
    state.bonusShown = 0;
    state.bonusLines = [
      `SEA lanes lit: ${sea} x 150`,
      `BAY targets lit: ${bay} x 250`,
      `Multiplier: x${state.multiplier}`,
    ];
    state.bonusTimer = BONUS_SECONDS;
    state.phase = PHASE_BONUS;
  }

  function endBonus() {
    state.score += state.bonusAmount;
    state.bonusAmount = 0;
    state.bonusShown = 0;
    state.ballsLeft -= 1;
    if (state.ballsLeft <= 0) {
      state.phase = PHASE_OVER;
      return EVENT_GAME_OVER;
    }
    state.ballNumber += 1;
    resetLamps();
    serveBall();
    state.phase = PHASE_PLAY;
    return EVENT_BALL_SERVED;
  }

  function nudge(direction) {
    if (state.nudgeCooldown > 0 || state.phase !== PHASE_PLAY || sim.ballHeld) return false;
    sim.ball.vx += direction * NUDGE_IMPULSE;
    state.nudgeCooldown = NUDGE_COOLDOWN;
    return true;
  }

  function stepFx(dt) {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 300 * dt;
      if (p.age >= p.life) state.particles.splice(i, 1);
    }
    for (let i = state.popups.length - 1; i >= 0; i -= 1) {
      const p = state.popups[i];
      p.age += dt;
      p.y -= 42 * dt;
      if (p.age >= 0.9) state.popups.splice(i, 1);
    }
    if (state.skillFlash > 0) state.skillFlash -= dt;
    if (state.jackpotFlash > 0) state.jackpotFlash -= dt;
    if (state.nudgeCooldown > 0) state.nudgeCooldown -= dt;
  }

  /**
   * One fixed step. `input` is {left, right, plungerHold, plungerRelease,
   * nudge} where nudge is -1, 0 or 1. Returns event flags for sounds.
   */
  function step(dt, input) {
    let events = 0;
    state.elapsed += dt;
    stepFx(dt);

    if (state.phase === PHASE_BONUS) {
      state.bonusTimer -= dt;
      state.bonusShown = Math.min(
        state.bonusAmount,
        state.bonusShown + Math.ceil((state.bonusAmount / BONUS_SECONDS) * dt),
      );
      if (state.bonusTimer <= 0) events |= endBonus();
      return events;
    }
    if (state.phase !== PHASE_PLAY) return events;

    // Plunger: hold to charge, release to launch.
    if (sim.ballHeld) {
      if (input.plungerHold) {
        state.plungerCharging = true;
        state.plungerCharge = Math.min(1, state.plungerCharge + dt / LAUNCH.chargeSeconds);
      } else if (input.plungerRelease) {
        if (launch(state.plungerCharge)) events |= EVENT_SOUND_LAUNCH;
      }
    } else {
      state.plungerCharging = false;
    }

    if (input.nudge !== 0) nudge(input.nudge);

    const phys = physics.step(sim, dt, { left: input.left, right: input.right });

    if (phys & EV_FLIPPER) events |= EVENT_SOUND_FLIPPER;
    if (phys & EV_NUDGE) events |= EVENT_SOUND_FLIPPER;

    if (phys & EV_BUMPER) {
      addScore(SCORE.bumper, sim.ball.x, sim.ball.y - 34, '');
      burst(sim.ball.x, sim.ball.y, '#ff5d73', 8);
      events |= EVENT_SOUND_BUMPER;
    }
    if (phys & EV_TARGET) {
      const i = sim.lastTarget;
      if (i >= 0) {
        const tg = table.targets[i];
        if (!tg.lit) {
          tg.lit = true;
          if (litBay() === 3) state.jackpotLit = true;
        }
        addScore(SCORE.target, tg.x, tg.y - 26, tg.letter);
        burst(tg.x, tg.y, '#59d6ff', 6);
        events |= EVENT_SOUND_TARGET;
      }
    }
    if (phys & EV_ROLLOVER) {
      const i = sim.lastRollover;
      if (i >= 0) {
        const lane = table.rollovers[i];
        if (!lane.lit) {
          lane.lit = true;
          updateMultiplier();
        }
        addScore(SCORE.rollover, lane.x, lane.y + 30, lane.letter);
        burst(lane.x, lane.y, '#7dffa8', 6);
        events |= EVENT_SOUND_ROLLOVER;
      }
    }
    if (phys & EV_SLING) {
      const i = sim.lastSling;
      const s = table.slingshots[i];
      const mid = [(s.face[0][0] + s.face[1][0]) / 2, (s.face[0][1] + s.face[1][1]) / 2];
      addScore(SCORE.slingshot, mid[0], mid[1] - 20, '');
      events |= EVENT_SOUND_SLING;
    }
    if (phys & EV_SPINNER) {
      addScore(SCORE.spinner, table.spinner.x, (table.spinner.y0 + table.spinner.y1) / 2 - 20, '');
      events |= EVENT_SOUND_SPINNER;
    }
    if (phys & EV_RAMP_ENTER) {
      if (state.jackpotLit) {
        state.score += SCORE.jackpot;
        addPopup(660, 200, `JACKPOT +${SCORE.jackpot}`, '#ffd75e');
        state.jackpotFlash = 1.4;
        state.jackpotLit = false;
        for (const t of table.targets) t.lit = false;
        events |= EVENT_SOUND_JACKPOT;
      } else {
        addScore(SCORE.ramp, 660, 200, 'RAMP');
        events |= EVENT_SOUND_RAMP;
      }
    }
    if (phys & EV_PIN) {
      // Ball back at the plunger, ready to launch again: no ball lost.
    }
    if (phys & EV_DRAIN) {
      sim.ballHeld = true;
      sim.ball.vx = 0;
      sim.ball.vy = 0;
      events |= EVENT_SOUND_DRAIN;
      startDrainBonus();
    }

    // Skill shot: a launched ball that rounds the top of the arc fast,
    // before any flipper touches it.
    if (sim.launched && !sim.skillDone && !sim.flipperTouched) {
      const speed = Math.hypot(sim.ball.vx, sim.ball.vy);
      if (sim.ball.x < 720 && sim.ball.y < 130 && speed > 1200) {
        sim.skillDone = true;
        state.score += SCORE.skill;
        addPopup(660, 160, `SKILL SHOT +${SCORE.skill}`, '#7dffa8');
        state.skillFlash = 1.4;
        events |= EVENT_SOUND_SKILL;
      }
    }
    // Once the ball drops back down the table after rounding the top,
    // the shot is gone.
    if (sim.launched && !sim.skillDone) {
      if (sim.ball.y < 340) sim.skillTopReached = true;
      else if (sim.skillTopReached && sim.ball.y > 340) sim.skillDone = true;
    }

    return events;
  }

  /** Deep snapshot of the mutable state, for the screenshot autopilot. */
  function snapshot() {
    return JSON.parse(
      JSON.stringify({
        ball: sim.ball,
        ballHeld: sim.ballHeld,
        flippers: sim.flippers,
        rampRide: sim.rampRide,
        rampCooldown: sim.rampCooldown,
        slingCooldown: sim.slingCooldown,
        targetCool: sim.targetCool,
        spinnerCool: sim.spinnerCool,
        spinnerAngle: sim.spinnerAngle,
        spinnerVel: sim.spinnerVel,
        prevX: sim.prevX,
        prevY: sim.prevY,
        stuckTime: sim.stuckTime,
        launched: sim.launched,
        flipperTouched: sim.flipperTouched,
        skillDone: sim.skillDone,
        skillTopReached: sim.skillTopReached,
        rollovers: table.rollovers,
        targets: table.targets,
        score: state.score,
        multiplier: state.multiplier,
        ballsLeft: state.ballsLeft,
        ballNumber: state.ballNumber,
        jackpotLit: state.jackpotLit,
        phase: state.phase,
        plungerCharge: state.plungerCharge,
        plungerCharging: state.plungerCharging,
        bonusAmount: state.bonusAmount,
        bonusShown: state.bonusShown,
        bonusTimer: state.bonusTimer,
        bonusLines: state.bonusLines,
        nudgeCooldown: state.nudgeCooldown,
        skillFlash: state.skillFlash,
        jackpotFlash: state.jackpotFlash,
        particles: state.particles,
        popups: state.popups,
      }),
    );
  }

  function restore(snap) {
    Object.assign(sim.ball, snap.ball);
    sim.ballHeld = snap.ballHeld;
    Object.assign(sim.flippers.left, snap.flippers.left);
    Object.assign(sim.flippers.right, snap.flippers.right);
    sim.rampRide = snap.rampRide;
    sim.rampCooldown = snap.rampCooldown;
    sim.slingCooldown = snap.slingCooldown.slice();
    sim.targetCool = snap.targetCool.slice();
    sim.spinnerCool = snap.spinnerCool;
    sim.spinnerAngle = snap.spinnerAngle;
    sim.spinnerVel = snap.spinnerVel;
    sim.prevX = snap.prevX;
    sim.prevY = snap.prevY;
    sim.stuckTime = snap.stuckTime;
    sim.launched = snap.launched;
    sim.flipperTouched = snap.flipperTouched;
    sim.skillDone = snap.skillDone;
    sim.skillTopReached = snap.skillTopReached;
    for (let i = 0; i < table.rollovers.length; i += 1) Object.assign(table.rollovers[i], snap.rollovers[i]);
    for (let i = 0; i < table.targets.length; i += 1) Object.assign(table.targets[i], snap.targets[i]);
    state.score = snap.score;
    state.multiplier = snap.multiplier;
    state.ballsLeft = snap.ballsLeft;
    state.ballNumber = snap.ballNumber;
    state.jackpotLit = snap.jackpotLit;
    state.phase = snap.phase;
    state.plungerCharge = snap.plungerCharge;
    state.plungerCharging = snap.plungerCharging;
    state.bonusAmount = snap.bonusAmount;
    state.bonusShown = snap.bonusShown;
    state.bonusTimer = snap.bonusTimer;
    state.bonusLines = snap.bonusLines.slice();
    state.nudgeCooldown = snap.nudgeCooldown;
    state.skillFlash = snap.skillFlash;
    state.jackpotFlash = snap.jackpotFlash;
    state.particles = snap.particles;
    state.popups = snap.popups;
  }

  reset();
  state.phase = PHASE_TITLE;

  return { state, sim, table, reset, launch, step, snapshot, restore, nudge };
}

export { BALL_R, FIELD };
