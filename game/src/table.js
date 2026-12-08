// The table's static geometry: walls, bumpers, posts, rollover lanes,
// targets, slingshots, spinner and ramp. buildTable() returns plain data;
// physics.js collides against it, render.js draws it.
import { ARC, FLIPPER, LANE, PLUNGER, WALL } from './config.js';

export function buildTable() {
  // Wall segments. Each is a solid edge the ball bounces off; `e` is its
  // restitution. The lane divider runs the full lane height: below y=500 the
  // right diagonal already seals the table side, so the divider only ever
  // holds a launched ball inside its lane.
  const walls = [
    { x1: WALL.left, y1: 340, x2: WALL.left, y2: 500, e: 0.35 }, // left outer
    { x1: WALL.right, y1: 340, x2: WALL.right, y2: LANE.bottomY, e: 0.35 }, // right outer
    { x1: LANE.x0, y1: LANE.bottomY, x2: LANE.x1, y2: LANE.bottomY, e: 0.3 }, // lane floor
    { x1: LANE.x0, y1: LANE.dividerTop, x2: LANE.x0, y2: LANE.bottomY, e: 0.35 }, // divider
    { x1: 332, y1: 500, x2: 470, y2: 640, e: 0.3 }, // left side diagonal
    { x1: 944, y1: 500, x2: 850, y2: 640, e: 0.3 }, // right side diagonal
    { x1: 470, y1: 640, x2: 540, y2: 645, e: 0.3 }, // left inlane guide
    { x1: 850, y1: 640, x2: 780, y2: 645, e: 0.3 }, // right inlane guide
    { x1: 368, y1: 322, x2: 392, y2: 282, e: 0.35 }, // ramp funnel, left
    { x1: 430, y1: 320, x2: 406, y2: 280, e: 0.35 }, // ramp funnel, right
  ];

  // Circles the ball bounces off. Bumpers kick hard; posts just deflect.
  const circles = [
    { x: 505, y: 225, r: 30, kind: 'bumper' },
    { x: 655, y: 185, r: 30, kind: 'bumper' },
    { x: 805, y: 225, r: 30, kind: 'bumper' },
    { x: 555, y: 312, r: 7, kind: 'post' },
    { x: 765, y: 312, r: 7, kind: 'post' },
  ];

  // Rollover lanes across the top: light S-E-A to raise the multiplier.
  const rollovers = [
    { letter: 'S', x: 470, y: 128, r: 15, lit: false, inside: false },
    { letter: 'E', x: 660, y: 108, r: 15, lit: false, inside: false },
    { letter: 'A', x: 850, y: 128, r: 15, lit: false, inside: false },
  ];

  // Target bank: light B-A-Y to light the JACKPOT; the next ramp pays 5000.
  const targets = [
    { letter: 'B', x: 537, y: 400, w: 46, h: 16, lit: false },
    { letter: 'A', x: 637, y: 400, w: 46, h: 16, lit: false },
    { letter: 'Y', x: 737, y: 400, w: 46, h: 16, lit: false },
  ];

  // Slingshots float above the inlanes, so a returning ball passes under
  // them. The kicker face is the first edge of each triangle; its normal
  // points back toward the middle of the table.
  function slingshot(ax, ay, bx, by, cx, cy) {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    // Two normals; keep the one pointing toward the table centre (660, 400).
    let nx = dy / len;
    let ny = -dx / len;
    const midX = (ax + bx) / 2;
    const midY = (ay + by) / 2;
    if ((660 - midX) * nx + (400 - midY) * ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    return { pts: [[ax, ay], [bx, by], [cx, cy]], face: [[ax, ay], [bx, by]], normal: [nx, ny] };
  }
  const slingshots = [
    slingshot(480, 500, 540, 575, 470, 580),
    slingshot(840, 500, 780, 575, 850, 580),
  ];

  // The spinner is a vertical gate the ball spins through.
  const spinner = { x: 905, y0: 400, y1: 465 };

  // The ramp: enter the mouth fast enough and the ball rides the elevated
  // track around the top of the table and comes out on the right.
  const ramp = {
    mouth: { x: 400, y: 292, r: 26 },
    minSpeed: 420,
    rideTime: 0.85,
    waypoints: [
      [400, 292],
      [430, 210],
      [520, 150],
      [660, 130],
      [800, 160],
      [870, 230],
      [880, 270],
    ],
    exitVel: { x: 80, y: 320 },
  };

  return {
    arc: ARC,
    walls,
    circles,
    rollovers,
    targets,
    slingshots,
    spinner,
    ramp,
    plunger: PLUNGER,
    lane: LANE,
    flippers: {
      left: { pivot: FLIPPER.leftPivot },
      right: { pivot: FLIPPER.rightPivot },
    },
  };
}
