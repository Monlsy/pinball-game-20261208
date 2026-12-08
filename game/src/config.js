// Every tuning number, colour and piece of geometry for Lumen Harbor.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 120 updates a second. */
export const STEP = 1 / 120;
/** Substeps inside one fixed step, for stable fast-ball collisions. */
export const SUBSTEPS = 2;

export const GRAVITY = 1500;
export const BALL_R = 11;
export const BALLS_PER_GAME = 3;

/** The table sits in the middle; the strips on either side are the panels. */
export const TABLE = { left: 320, right: 1000, top: 8, bottom: 712 };

/** Top arc: the wall the ball rounds on a launch. The ball's centre rides
 *  on the inner circle (arc radius minus ball radius). */
export const ARC = { cx: 660, cy: 340, r: 328, ballR: 317 };

/** Outer vertical walls. */
export const WALL = { left: 332, right: 988 };

/** Plunger lane: x0 is the divider, x1 the outer wall, bottomY its floor. */
export const LANE = { x0: 944, x1: 988, bottomY: 665, dividerTop: 240 };
export const PLUNGER = { x: 966, y: 652 };

/** Flippers: pivots, length, rest/active angles, snap and fall speeds. */
export const FLIPPER = {
  length: 96,
  restDeg: 32,
  snap: 20, // rad/s up
  fall: 9, // rad/s back down
  rPivot: 3, // tapered bat: thin at the pivot, fat at the tip
  rTip: 8,
  leftPivot: { x: 545, y: 648 },
  rightPivot: { x: 775, y: 648 },
};

/** Scoring. Everything is multiplied by the multiplier except the
 *  jackpot and the skill shot, which pay flat. */
export const SCORE = {
  bumper: 100,
  rollover: 150,
  target: 250,
  ramp: 500,
  jackpot: 5000,
  spinner: 100,
  slingshot: 50,
  skill: 1000,
};

export const MAX_MULTIPLIER = 5;

/** Launch: hold Space to charge; release speed from 700 to 2600 px/s. */
export const LAUNCH = { min: 700, max: 2600, chargeSeconds: 1.0 };

/** A ball slower than this for this long is stuck and gets a nudge. */
export const STUCK = { speed: 15, seconds: 2.5 };

export const NUDGE_COOLDOWN = 0.6;
export const NUDGE_IMPULSE = 260;

export const BEST_KEY = 'lumen-harbor.best';

export const PALETTE = {
  backdrop: '#070d1a',
  panel: '#0b1526',
  panelEdge: '#1c2f4d',
  field: '#0d1b33',
  fieldEdge: '#12325e',
  wall: '#7fd4ff',
  wallDim: '#3d6a94',
  text: '#eaf3ff',
  muted: '#8fb0d0',
  gold: '#ffd75e',
  cyan: '#59d6ff',
  coral: '#ff7a6b',
  green: '#7dffa8',
  violet: '#b78cff',
  ball: '#fff6d8',
  bumper: '#ff5d73',
  bumperLit: '#ffd75e',
  target: '#59d6ff',
  targetLit: '#ffd75e',
  flipper: '#ffd75e',
  ramp: '#59d6ff',
  danger: '#ff5d73',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
