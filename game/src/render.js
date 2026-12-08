// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 playfield is scaled to fit the window and centred, the
// margin filled with the backdrop colour. Canvas 2D throughout, no images.
import { BALL_R, FIELD, FONT, PALETTE, TABLE } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const trail = [];

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight ?? ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function fmt(n) {
    return String(Math.max(0, Math.floor(n))).padStart(7, '0');
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function lamp(x, y, letter, lit, color) {
    context.beginPath();
    context.arc(x, y, 15, 0, Math.PI * 2);
    context.fillStyle = lit ? color : '#16263f';
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = lit ? color : PALETTE.wallDim;
    context.stroke();
    text(letter, x, y + 5, 15, lit ? '#0b1526' : PALETTE.muted, 'center', 'bold');
  }

  function drawLeftPanel(state, best) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(0, 0, 312, FIELD.height);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(312, 0, 2, FIELD.height);

    text('LUMEN HARBOR', 24, 52, 22, PALETTE.cyan, 'left', 'bold');
    text('NIGHT HARBOUR PINBALL', 24, 76, 12, PALETTE.muted, 'left');

    text('SCORE', 24, 128, 14, PALETTE.muted, 'left');
    text(fmt(state.score), 24, 168, 40, PALETTE.text, 'left', 'bold');
    text('BEST', 24, 206, 14, PALETTE.muted, 'left');
    text(fmt(best), 24, 234, 24, PALETTE.gold, 'left', 'bold');

    text('MULTIPLIER', 24, 286, 14, PALETTE.muted, 'left');
    text(`x${state.multiplier}`, 24, 322, 34, state.multiplier > 1 ? PALETTE.gold : PALETTE.text, 'left', 'bold');

    text(`BALL ${state.ballNumber} / 3`, 24, 372, 14, PALETTE.muted, 'left');
    for (let i = 0; i < 3; i += 1) {
      context.beginPath();
      context.arc(36 + i * 30, 394, 9, 0, Math.PI * 2);
      context.fillStyle = i < state.ballsLeft ? PALETTE.ball : '#22344f';
      context.fill();
    }

    text('JACKPOT', 24, 448, 14, PALETTE.muted, 'left');
    context.beginPath();
    context.arc(36, 472, 12, 0, Math.PI * 2);
    context.fillStyle = state.jackpotLit ? PALETTE.gold : '#22344f';
    context.fill();
    text(state.jackpotLit ? 'LIT — RAMP PAYS 5000' : 'LIGHT B-A-Y TO LIT', 58, 477, 13, state.jackpotLit ? PALETTE.gold : PALETTE.muted, 'left', 'bold');

    text('SEA — MULTIPLIER', 24, 528, 13, PALETTE.muted, 'left');
    state.table.rollovers.forEach((lane, i) => lamp(40 + i * 44, 556, lane.letter, lane.lit, PALETTE.green));
    text('BAY — JACKPOT', 24, 606, 13, PALETTE.muted, 'left');
    state.table.targets.forEach((tg, i) => lamp(40 + i * 44, 634, tg.letter, tg.lit, PALETTE.gold));

    text('SKILL SHOT +1000', 24, 692, 13, PALETTE.muted, 'left');
    text('Full launch around the top', 24, 710, 11, PALETTE.muted, 'left');
  }

  const HOW_TO = [
    ['Z / ←', 'left flipper'],
    ['/ / →', 'right flipper'],
    ['SPACE hold', 'charge plunger'],
    ['SPACE release', 'launch ball'],
    ['Click table', 'fire a flipper'],
    ['A / D', 'nudge table'],
    ['P', 'pause'],
    ['M', 'mute'],
    ['R', 'restart'],
  ];
  const SCORING = [
    ['Bumper', '100'],
    ['Rollover', '150'],
    ['Target', '250'],
    ['Ramp', '500'],
    ['Spinner', '100'],
    ['Slingshot', '50'],
    ['Skill shot', '1000'],
    ['JACKPOT', '5000'],
  ];

  function drawRightPanel() {
    context.fillStyle = PALETTE.panel;
    context.fillRect(1008, 0, 272, FIELD.height);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(1006, 0, 2, FIELD.height);

    text('HOW TO PLAY', 1032, 52, 16, PALETTE.cyan, 'left', 'bold');
    HOW_TO.forEach(([key, desc], i) => {
      const y = 84 + i * 26;
      text(key, 1032, y, 14, PALETTE.gold, 'left', 'bold');
      text(desc, 1140, y, 14, PALETTE.text, 'left');
    });

    text('SCORING', 1032, 348, 16, PALETTE.cyan, 'left', 'bold');
    text('x multiplier, except jackpot', 1032, 370, 12, PALETTE.muted, 'left');
    text('and skill shot', 1032, 386, 12, PALETTE.muted, 'left');
    SCORING.forEach(([name, pts], i) => {
      const y = 416 + i * 26;
      text(name, 1032, y, 14, PALETTE.text, 'left');
      text(pts, 1256, y, 14, PALETTE.gold, 'right', 'bold');
    });

    text('TIP', 1032, 648, 14, PALETTE.coral, 'left', 'bold');
    text('Light S-E-A to raise the', 1032, 672, 13, PALETTE.muted, 'left');
    text('multiplier. Light B-A-Y,', 1032, 690, 13, PALETTE.muted, 'left');
    text('then ride the ramp.', 1032, 708, 13, PALETTE.muted, 'left');
  }

  function drawTable(state) {
    const t = state.table;
    // Playfield.
    const grad = context.createLinearGradient(0, 8, 0, 712);
    grad.addColorStop(0, '#12264a');
    grad.addColorStop(1, PALETTE.field);
    context.fillStyle = grad;
    roundRect(TABLE.left, TABLE.top, TABLE.right - TABLE.left, TABLE.bottom - TABLE.top, 18);
    context.fill();

    // Harbour lights: a row of dots along the water at the top.
    for (let i = 0; i < 9; i += 1) {
      const x = 380 + i * 70;
      context.beginPath();
      context.arc(x, 44, 2.5, 0, Math.PI * 2);
      context.fillStyle = i % 3 === 0 ? PALETTE.gold : PALETTE.cyan;
      context.globalAlpha = 0.5;
      context.fill();
      context.globalAlpha = 1;
    }

    // Ramp: an elevated band along its waypoints, drawn before the ball.
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.beginPath();
    t.ramp.waypoints.forEach(([x, y], i) => (i === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
    context.lineWidth = 34;
    context.strokeStyle = 'rgba(89, 214, 255, 0.20)';
    context.stroke();
    context.beginPath();
    t.ramp.waypoints.forEach(([x, y], i) => (i === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
    context.lineWidth = 3;
    context.strokeStyle = 'rgba(89, 214, 255, 0.55)';
    context.stroke();
    context.beginPath();
    context.arc(t.ramp.mouth.x, t.ramp.mouth.y, t.ramp.mouth.r, 0, Math.PI * 2);
    context.lineWidth = 2;
    context.strokeStyle = PALETTE.ramp;
    context.stroke();
    text('RAMP', t.ramp.mouth.x, t.ramp.mouth.y + 4, 11, PALETTE.ramp, 'center', 'bold');

    // Walls: the arc over the top, then every segment.
    context.lineWidth = 3;
    context.strokeStyle = PALETTE.wall;
    context.beginPath();
    context.arc(t.arc.cx, t.arc.cy, t.arc.r, Math.PI, 2 * Math.PI);
    context.stroke();
    context.beginPath();
    for (const w of t.walls) {
      context.moveTo(w.x1, w.y1);
      context.lineTo(w.x2, w.y2);
    }
    context.stroke();

    // Bumpers.
    for (const c of t.circles) {
      if (c.kind !== 'bumper') continue;
      const g = context.createRadialGradient(c.x - 8, c.y - 8, 4, c.x, c.y, c.r);
      g.addColorStop(0, '#ff8fa0');
      g.addColorStop(0.55, PALETTE.bumper);
      g.addColorStop(1, '#a11f31');
      context.beginPath();
      context.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      context.fillStyle = g;
      context.fill();
      context.lineWidth = 2;
      context.strokeStyle = '#ffd7db';
      context.stroke();
      context.beginPath();
      context.arc(c.x, c.y, 11, 0, Math.PI * 2);
      context.fillStyle = '#ffd7db';
      context.fill();
    }
    // Posts.
    for (const c of t.circles) {
      if (c.kind !== 'post') continue;
      context.beginPath();
      context.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      context.fillStyle = '#dfe9f5';
      context.fill();
    }

    // Rollover lanes.
    for (const lane of t.rollovers) {
      context.beginPath();
      context.arc(lane.x, lane.y, lane.r, 0, Math.PI * 2);
      context.fillStyle = lane.lit ? PALETTE.green : 'rgba(125, 255, 168, 0.08)';
      context.fill();
      context.lineWidth = 2;
      context.strokeStyle = lane.lit ? PALETTE.green : PALETTE.wallDim;
      context.stroke();
      text(lane.letter, lane.x, lane.y + 5, 14, lane.lit ? '#0b1526' : PALETTE.muted, 'center', 'bold');
    }

    // Targets.
    for (const tg of t.targets) {
      roundRect(tg.x - tg.w / 2, tg.y - tg.h / 2, tg.w, tg.h, 4);
      context.fillStyle = tg.lit ? PALETTE.gold : 'rgba(89, 214, 255, 0.18)';
      context.fill();
      context.lineWidth = 2;
      context.strokeStyle = tg.lit ? PALETTE.gold : PALETTE.target;
      context.stroke();
      text(tg.letter, tg.x, tg.y + 5, 13, tg.lit ? '#0b1526' : PALETTE.text, 'center', 'bold');
    }

    // Slingshots.
    for (const s of t.slingshots) {
      context.beginPath();
      s.pts.forEach(([x, y], i) => (i === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
      context.closePath();
      context.fillStyle = 'rgba(255, 122, 107, 0.30)';
      context.fill();
      context.lineWidth = 2;
      context.strokeStyle = PALETTE.coral;
      context.stroke();
      context.beginPath();
      context.moveTo(s.face[0][0], s.face[0][1]);
      context.lineTo(s.face[1][0], s.face[1][1]);
      context.lineWidth = 4;
      context.strokeStyle = '#ffb0a6';
      context.stroke();
    }

    // Spinner gate.
    const scx = t.spinner.x;
    const scy = (t.spinner.y0 + t.spinner.y1) / 2;
    context.save();
    context.translate(scx, scy);
    context.rotate(state.sim.spinnerAngle);
    context.beginPath();
    context.moveTo(0, -(t.spinner.y1 - t.spinner.y0) / 2);
    context.lineTo(0, (t.spinner.y1 - t.spinner.y0) / 2);
    context.lineWidth = 5;
    context.strokeStyle = PALETTE.violet;
    context.stroke();
    context.restore();
    context.beginPath();
    context.arc(scx, scy, 6, 0, Math.PI * 2);
    context.fillStyle = PALETTE.violet;
    context.fill();

    // Flippers: tapered bats.
    for (const side of ['left', 'right']) {
      const f = state.sim.flippers[side];
      const pivot = t.flippers[side].pivot;
      const dx = Math.cos(f.angle);
      const dy = Math.sin(f.angle);
      const nx = -dy;
      const ny = dx;
      const tipX = pivot.x + 96 * dx;
      const tipY = pivot.y + 96 * dy;
      context.beginPath();
      context.moveTo(pivot.x + 3 * nx, pivot.y + 3 * ny);
      context.lineTo(tipX + 8 * nx, tipY + 8 * ny);
      context.lineTo(tipX - 8 * nx, tipY - 8 * ny);
      context.lineTo(pivot.x - 3 * nx, pivot.y - 3 * ny);
      context.closePath();
      context.fillStyle = PALETTE.flipper;
      context.fill();
      context.lineWidth = 2;
      context.strokeStyle = '#8a6d1f';
      context.stroke();
      context.beginPath();
      context.arc(pivot.x, pivot.y, 6, 0, Math.PI * 2);
      context.fillStyle = '#fff3c4';
      context.fill();
    }

    // Plunger: spring and handle in the lane, plus the charge gauge.
    const charge = state.plungerCharge;
    const handleY = 652 - charge * 44;
    context.beginPath();
    context.moveTo(966, 600);
    context.lineTo(966, handleY - 10);
    context.lineWidth = 3;
    context.strokeStyle = PALETTE.wallDim;
    context.stroke();
    roundRect(956, handleY - 10, 20, 18, 4);
    context.fillStyle = PALETTE.coral;
    context.fill();
    if (state.plungerCharging || charge > 0) {
      const gy = 660 - charge * 110;
      context.fillStyle = '#22344f';
      context.fillRect(1006, 550, 10, 110);
      context.fillStyle = charge > 0.85 ? PALETTE.coral : PALETTE.gold;
      context.fillRect(1006, gy, 10, 660 - gy);
      text('POWER', 1011, 540, 11, PALETTE.muted, 'center');
    }

    // Ball with a short motion streak.
    if (state.phase !== 'bonus' && state.phase !== 'over') {
      const b = state.sim.ball;
      trail.push([b.x, b.y]);
      if (trail.length > 9) trail.shift();
      if (!state.sim.ballHeld && !state.sim.rampRide) {
        context.beginPath();
        trail.forEach(([x, y], i) => (i === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
        context.lineWidth = 5;
        context.strokeStyle = 'rgba(255, 246, 216, 0.35)';
        context.stroke();
      } else {
        trail.length = 0;
      }
      const g = context.createRadialGradient(b.x - 3, b.y - 4, 1, b.x, b.y, BALL_R + 2);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.6, PALETTE.ball);
      g.addColorStop(1, '#d9a441');
      context.beginPath();
      context.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
      context.fillStyle = g;
      context.fill();
      context.lineWidth = 1.5;
      context.strokeStyle = '#8a6d1f';
      context.stroke();
    }

    // Particles.
    for (const p of state.particles) {
      context.globalAlpha = Math.max(0, 1 - p.age / p.life);
      context.beginPath();
      context.arc(p.x, p.y, 3, 0, Math.PI * 2);
      context.fillStyle = p.color;
      context.fill();
    }
    context.globalAlpha = 1;

    // Floating score popups.
    for (const p of state.popups) {
      context.globalAlpha = Math.max(0, 1 - p.age / 0.9);
      text(p.text, p.x, p.y, 18, p.color, 'center', 'bold');
    }
    context.globalAlpha = 1;

    // Flash banners.
    if (state.skillFlash > 0) {
      context.globalAlpha = Math.min(1, state.skillFlash);
      text('SKILL SHOT!', 660, 300, 44, PALETTE.green, 'center', 'bold');
      context.globalAlpha = 1;
    }
    if (state.jackpotFlash > 0) {
      context.globalAlpha = Math.min(1, state.jackpotFlash);
      text('JACKPOT!', 660, 300, 52, PALETTE.gold, 'center', 'bold');
      context.globalAlpha = 1;
    }
  }

  function drawPanel(title, lines, prompt) {
    const width = 620;
    const height = 150 + lines.length * 32;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(7, 13, 26, 0.82)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    roundRect(x, y, width, height, 14);
    context.fillStyle = PALETTE.panel;
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = PALETTE.panelEdge;
    context.stroke();
    text(title, FIELD.width / 2, y + 66, 44, PALETTE.text, 'center', 'bold');
    lines.forEach((line, i) => text(line, FIELD.width / 2, y + 112 + i * 32, 19, PALETTE.muted, 'center'));
    text(prompt, FIELD.width / 2, y + height - 30, 20, PALETTE.gold, 'center', 'bold');
  }

  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawLeftPanel(state, best);
    drawRightPanel();
    drawTable(state);
    if (screen === SCREEN_TITLE) {
      drawPanel(
        'LUMEN HARBOR',
        ['A night-harbour pinball table.', 'Light S-E-A for the multiplier, B-A-Y for the JACKPOT.', 'Ride the ramp. Chase the skill shot.', `Best score ${fmt(best)}`],
        'Press SPACE or click to start',
      );
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The ball waits where it is.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      drawPanel(
        'GAME OVER',
        [`Final score ${fmt(state.score)}`, `Best score ${fmt(best)}`, state.score >= best && state.score > 0 ? 'A new best!' : ''],
        'Press SPACE or click to play again',
      );
    } else if (state.phase === 'bonus') {
      const lines = [...state.bonusLines, '', `BONUS  ${fmt(state.bonusShown)}`];
      drawPanel('BALL BONUS', lines, 'Next ball...');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
