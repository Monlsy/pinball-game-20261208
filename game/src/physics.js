// Ball physics: gravity, the true-circle top arc, wall/circle/flipper
// collisions, the plunger lane, the ramp ride, drain and stuck detection.
// step() advances one fixed step (1/120 s) in two substeps and returns what
// happened as bit flags, so the world can score without knowing physics.
import { BALL_R, FLIPPER, GRAVITY, SUBSTEPS } from './config.js';

export const EV_BUMPER = 1;
export const EV_TARGET = 2;
export const EV_ROLLOVER = 4;
export const EV_SLING = 8;
export const EV_SPINNER = 16;
export const EV_RAMP_ENTER = 32;
export const EV_RAMP_EXIT = 64;
export const EV_DRAIN = 128;
export const EV_PIN = 256;
export const EV_NUDGE = 512;
export const EV_FLIPPER = 1024;

const REST_ANGLE = (FLIPPER.restDeg * Math.PI) / 180;
const ACTIVE_ANGLE = -REST_ANGLE;

/** Rest angle of the right flipper: mirrored across the table centre. */
function restAngle(side) {
  return side === 'left' ? REST_ANGLE : Math.PI - REST_ANGLE;
}
function activeAngle(side) {
  return side === 'left' ? ACTIVE_ANGLE : Math.PI - ACTIVE_ANGLE;
}
/** Which way this flipper's angle moves when it snaps up. */
function snapSign(side) {
  return side === 'left' ? -1 : 1;
}

export function createPhysics(table) {
  // Arc-length table for the ramp ride, so the ball moves at steady pace.
  const points = table.ramp.waypoints;
  const segLen = [];
  let totalLen = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const len = Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]);
    segLen.push(len);
    totalLen += len;
  }

  function pointOnRamp(u) {
    let dist = u * totalLen;
    for (let i = 0; i < segLen.length; i += 1) {
      if (dist <= segLen[i] || i === segLen.length - 1) {
        const t = segLen[i] === 0 ? 0 : Math.min(1, dist / segLen[i]);
        return [points[i][0] + (points[i + 1][0] - points[i][0]) * t, points[i][1] + (points[i + 1][1] - points[i][1]) * t];
      }
      dist -= segLen[i];
    }
    return points[points.length - 1];
  }

  function collideSegment(ball, x1, y1, x2, y2, e) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((ball.x - x1) * dx + (ball.y - y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = x1 + dx * t;
    const cy = y1 + dy * t;
    let nx = ball.x - cx;
    let ny = ball.y - cy;
    let d = Math.hypot(nx, ny);
    if (d >= BALL_R) return false;
    if (d < 0.001) {
      nx = 0;
      ny = -1;
      d = 1;
    } else {
      nx /= d;
      ny /= d;
    }
    ball.x = cx + nx * BALL_R;
    ball.y = cy + ny * BALL_R;
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      ball.vx -= (1 + e) * vn * nx;
      ball.vy -= (1 + e) * vn * ny;
    }
    return true;
  }

  function collideCircle(ball, c, e, minKick) {
    const dx = ball.x - c.x;
    const dy = ball.y - c.y;
    const d = Math.hypot(dx, dy);
    const min = BALL_R + c.r;
    if (d >= min || d < 0.001) return false;
    const nx = dx / d;
    const ny = dy / d;
    ball.x = c.x + nx * min;
    ball.y = c.y + ny * min;
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      ball.vx -= (1 + e) * vn * nx;
      ball.vy -= (1 + e) * vn * ny;
    }
    if (minKick > 0) {
      const out = ball.vx * nx + ball.vy * ny;
      if (out < minKick) {
        ball.vx += (minKick - out) * nx;
        ball.vy += (minKick - out) * ny;
      }
    }
    return true;
  }

  /** Flipper as a tapered bat: thin at the pivot, fat at the tip. */
  function flipperEnds(sim, side) {
    const f = sim.flippers[side];
    const pivot = table.flippers[side].pivot;
    return {
      px: pivot.x,
      py: pivot.y,
      tx: pivot.x + FLIPPER.length * Math.cos(f.angle),
      ty: pivot.y + FLIPPER.length * Math.sin(f.angle),
    };
  }

  function collideFlipper(sim, side, events) {
    const ball = sim.ball;
    const f = sim.flippers[side];
    const { px, py, tx, ty } = flipperEnds(sim, side);
    const dx = tx - px;
    const dy = ty - py;
    const len2 = dx * dx + dy * dy;
    let t = ((ball.x - px) * dx + (ball.y - py) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = px + dx * t;
    const cy = py + dy * t;
    const radius = FLIPPER.rPivot + (FLIPPER.rTip - FLIPPER.rPivot) * t;
    let nx = ball.x - cx;
    let ny = ball.y - cy;
    let d = Math.hypot(nx, ny);
    const min = BALL_R + radius;
    if (d >= min) return events;
    if (d < 0.001) {
      nx = 0;
      ny = -1;
      d = 1;
    } else {
      nx /= d;
      ny /= d;
    }
    ball.x = cx + nx * min;
    ball.y = cy + ny * min;
    // Surface velocity at the contact point from the flipper's swing.
    const rx = cx - px;
    const ry = cy - py;
    const svx = -f.vel * ry;
    const svy = f.vel * rx;
    const rvx = ball.vx - svx;
    const rvy = ball.vy - svy;
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      const e = 0.3;
      ball.vx -= (1 + e) * vn * nx;
      ball.vy -= (1 + e) * vn * ny;
    }
    sim.flipperTouched = true;
    return events | EV_FLIPPER;
  }

  function stepFlipper(sim, side, h) {
    const f = sim.flippers[side];
    const target = f.pressed ? activeAngle(side) : restAngle(side);
    const rate = f.pressed ? FLIPPER.snap : FLIPPER.fall;
    const diff = target - f.angle;
    const maxStep = rate * h;
    if (Math.abs(diff) <= maxStep) {
      f.vel = diff / h;
      f.angle = target;
    } else {
      f.vel = Math.sign(diff) * rate;
      f.angle += Math.sign(diff) * maxStep;
    }
  }

  function substep(sim, h, input) {
    let events = 0;
    const ball = sim.ball;

    sim.flippers.left.pressed = input.left;
    sim.flippers.right.pressed = input.right;
    stepFlipper(sim, 'left', h);
    stepFlipper(sim, 'right', h);

    if (sim.slingCooldown[0] > 0) sim.slingCooldown[0] -= h;
    if (sim.slingCooldown[1] > 0) sim.slingCooldown[1] -= h;
    if (sim.rampCooldown > 0) sim.rampCooldown -= h;
    if (sim.spinnerCool > 0) sim.spinnerCool -= h;
    sim.spinnerAngle += sim.spinnerVel * h;
    sim.spinnerVel *= Math.pow(0.4, h);

    // The ramp ride drives the ball; nothing else touches it meanwhile.
    if (sim.rampRide) {
      sim.rampRide.t += h;
      const u = Math.min(1, sim.rampRide.t / table.ramp.rideTime);
      const [x, y] = pointOnRamp(u);
      ball.x = x;
      ball.y = y;
      ball.vx = 0;
      ball.vy = 0;
      if (sim.rampRide.t >= table.ramp.rideTime) {
        sim.rampRide = null;
        ball.vx = table.ramp.exitVel.x;
        ball.vy = table.ramp.exitVel.y;
        sim.rampCooldown = 0.6;
        events |= EV_RAMP_EXIT;
      }
      return events;
    }

    if (sim.ballHeld) return events;

    ball.vy += GRAVITY * h;
    ball.x += ball.vx * h;
    ball.y += ball.vy * h;

    // The top arc is a TRUE CIRCLE constraint, not chord segments: a fast
    // ball catches on chord corners and wedges. Keep the centre on the
    // inner circle and reflect only the outward radial velocity.
    if (ball.y < table.arc.cy) {
      const dx = ball.x - table.arc.cx;
      const dy = ball.y - table.arc.cy;
      const d = Math.hypot(dx, dy);
      if (d > table.arc.ballR) {
        const nx = dx / d;
        const ny = dy / d;
        ball.x = table.arc.cx + table.arc.ballR * nx;
        ball.y = table.arc.cy + table.arc.ballR * ny;
        const vr = ball.vx * nx + ball.vy * ny;
        if (vr > 0) {
          ball.vx -= (1 + 0.2) * vr * nx;
          ball.vy -= (1 + 0.2) * vr * ny;
        }
      }
    }

    for (const w of table.walls) collideSegment(ball, w.x1, w.y1, w.x2, w.y2, w.e);

    for (const c of table.circles) {
      if (c.kind === 'bumper') {
        if (collideCircle(ball, c, 1.0, 720)) events |= EV_BUMPER;
      } else if (collideCircle(ball, c, 0.5, 0)) {
        // post: plain deflection
      }
    }

    // Targets: circle vs rectangle, with a short cooldown so one hit
    // scores once even while the ball rests against the target.
    for (let i = 0; i < table.targets.length; i += 1) {
      const tg = table.targets[i];
      if (sim.targetCool[i] > 0) {
        sim.targetCool[i] -= h;
        continue;
      }
      const hx = tg.w / 2;
      const hy = tg.h / 2;
      const cx = Math.max(tg.x - hx, Math.min(ball.x, tg.x + hx));
      const cy = Math.max(tg.y - hy, Math.min(ball.y, tg.y + hy));
      const dx = ball.x - cx;
      const dy = ball.y - cy;
      const d = Math.hypot(dx, dy);
      if (d < BALL_R && d > 0.001) {
        const nx = dx / d;
        const ny = dy / d;
        ball.x = cx + nx * BALL_R;
        ball.y = cy + ny * BALL_R;
        const vn = ball.vx * nx + ball.vy * ny;
        if (vn < 0) {
          ball.vx -= 1.4 * vn * nx;
          ball.vy -= 1.4 * vn * ny;
        }
        sim.targetCool[i] = 0.15;
        events |= EV_TARGET;
        sim.lastTarget = i;
      }
    }

    events = collideFlipper(sim, 'left', events);
    events = collideFlipper(sim, 'right', events);

    // Slingshots: the kicker face shoves the ball back into play.
    for (let i = 0; i < table.slingshots.length; i += 1) {
      const s = table.slingshots[i];
      const [ax, ay] = s.face[0];
      const [bx, by] = s.face[1];
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy;
      let t = ((ball.x - ax) * dx + (ball.y - ay) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = ax + dx * t;
      const cy = ay + dy * t;
      const ox = ball.x - cx;
      const oy = ball.y - cy;
      const d = Math.hypot(ox, oy);
      if (d < BALL_R + 4) {
        const nx = d > 0.001 ? ox / d : s.normal[0];
        const ny = d > 0.001 ? oy / d : s.normal[1];
        const vn = ball.vx * nx + ball.vy * ny;
        if (vn < 0) {
          ball.vx -= 1.4 * vn * nx;
          ball.vy -= 1.4 * vn * ny;
        }
        if (sim.slingCooldown[i] <= 0) {
          ball.vx += s.normal[0] * 380;
          ball.vy += s.normal[1] * 380;
          sim.slingCooldown[i] = 0.25;
          events |= EV_SLING;
          sim.lastSling = i;
        }
      }
    }

    // Spinner: the ball crossing the gate line inside its span spins it.
    if (sim.spinnerCool <= 0) {
      const crossed =
        (sim.prevX < table.spinner.x && ball.x >= table.spinner.x) ||
        (sim.prevX > table.spinner.x && ball.x <= table.spinner.x);
      if (crossed && ball.y >= table.spinner.y0 && ball.y <= table.spinner.y1) {
        sim.spinnerVel = ball.vx >= 0 ? 14 : -14;
        sim.spinnerCool = 0.12;
        events |= EV_SPINNER;
      }
    }
    sim.prevX = ball.x;
    sim.prevY = ball.y;

    // Rollover lanes: score once per pass through a lane.
    for (let i = 0; i < table.rollovers.length; i += 1) {
      const lane = table.rollovers[i];
      const d = Math.hypot(ball.x - lane.x, ball.y - lane.y);
      if (d < lane.r + BALL_R) {
        if (!lane.inside) {
          lane.inside = true;
          events |= EV_ROLLOVER;
          sim.lastRollover = i;
        }
      } else if (d > lane.r + BALL_R + 6) {
        lane.inside = false;
      }
    }

    // Ramp mouth: fast enough and close enough starts the ride.
    if (!sim.rampRide && sim.rampCooldown <= 0) {
      const m = table.ramp.mouth;
      const d = Math.hypot(ball.x - m.x, ball.y - m.y);
      const speed = Math.hypot(ball.vx, ball.vy);
      if (d < m.r + BALL_R && speed >= table.ramp.minSpeed) {
        sim.rampRide = { t: 0 };
        events |= EV_RAMP_ENTER;
      }
    }

    // A ball that falls back down the plunger lane slowly is pinned back
    // at the plunger: no ball lost.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (ball.x > table.lane.x0 && ball.y > 630 && speed < 400 && ball.vy > -100) {
      ball.x = table.plunger.x;
      ball.y = table.plunger.y;
      ball.vx = 0;
      ball.vy = 0;
      sim.ballHeld = true;
      sim.launched = false;
      events |= EV_PIN;
      return events;
    }

    // Drain: the ball fell through the gap between the flipper tips.
    if (ball.y > 706) {
      events |= EV_DRAIN;
      return events;
    }

    // Stuck ball: slow for 2.5 s gets a random nudge.
    if (speed < 15) {
      sim.stuckTime += h;
      if (sim.stuckTime > 2.5) {
        ball.vx += (sim.random() - 0.5) * 400;
        ball.vy -= 100 + sim.random() * 150;
        sim.stuckTime = 0;
        events |= EV_NUDGE;
      }
    } else {
      sim.stuckTime = 0;
    }

    return events;
  }

  /** One fixed step (1/120 s), two substeps. `input` is {left, right}. */
  function step(sim, dt, input) {
    const h = dt / SUBSTEPS;
    let events = 0;
    for (let i = 0; i < SUBSTEPS; i += 1) events |= substep(sim, h, input);
    return events;
  }

  return { step, pointOnRamp };
}
