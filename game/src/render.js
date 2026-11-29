// The painter: everything on screen is drawn on one canvas — sky, ground,
// bodies, particles, the top bar, the toolbar and the overlays. The layout
// of the clickable buttons lives here too, so main.js hit-tests the same
// rectangles the renderer draws.

import { FIELD, GRAVITY_MODES, PALETTE, PRESETS, TOOLBAR, TOOLS, TOP_BAR } from './config.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;

const TOOL_COLORS = {
  hand: '#f2c94c',
  crate: '#c98f4e',
  ball: '#e5534b',
  plank: '#d9a860',
  wheel: '#4b7fb8',
  wrecker: '#5a5f6a',
  bomb: '#2e3138',
  eraser: '#e8d9bd',
};

/** Top-bar buttons, left to right, in logical coordinates. */
export function topBarButtons() {
  const buttons = [
    { id: 'pause', label: 'Pause' },
    { id: 'gravity', label: `Gravity ${GRAVITY_MODES[0].name}` },
    { id: 'clear', label: 'Clear' },
  ];
  for (const preset of PRESETS) {
    buttons.push({ id: `preset-${preset.id}`, label: preset.name });
  }
  buttons.push({ id: 'mute', label: 'Sound' });
  let x = 176;
  return buttons.map((b) => {
    const rect = { ...b, x, y: 8, w: b.id.startsWith('preset-') ? 76 : 84, h: 32 };
    x += rect.w + 8;
    return rect;
  });
}

/** Toolbar tool buttons along the bottom strip, in logical coordinates. */
export function toolbarTools() {
  const w = 104;
  const gap = 10;
  const total = TOOLS.length * w + (TOOLS.length - 1) * gap;
  let x = (FIELD.width - total) / 2;
  return TOOLS.map((tool) => {
    const rect = { ...tool, x, y: FIELD.height - TOOLBAR + 8, w, h: 48 };
    x += w + gap;
    return rect;
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const clouds = [
    { x: 120, y: 90, s: 1.0, v: 6 },
    { x: 480, y: 130, s: 0.7, v: 9 },
    { x: 820, y: 70, s: 1.2, v: 5 },
    { x: 1080, y: 150, s: 0.8, v: 8 },
  ];

  function drawSky(time) {
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.groundY);
    grad.addColorStop(0, PALETTE.sky[0]);
    grad.addColorStop(0.6, PALETTE.sky[1]);
    grad.addColorStop(1, PALETTE.sky[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.groundY);
    // Sun.
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(1120, 92, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 215, 106, 0.25)';
    ctx.beginPath();
    ctx.arc(1120, 92, 60, 0, Math.PI * 2);
    ctx.fill();
    // Drifting clouds (position is a pure function of time, so shots repeat).
    ctx.fillStyle = PALETTE.cloud;
    for (const c of clouds) {
      const cx = ((c.x + time * c.v) % (FIELD.width + 240)) - 120;
      ctx.beginPath();
      ctx.ellipse(cx, c.y, 52 * c.s, 20 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 34 * c.s, c.y + 6 * c.s, 36 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 36 * c.s, c.y + 8 * c.s, 32 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawGround() {
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, 10);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
    for (let x = 24; x < FIELD.width; x += 72) {
      ctx.fillRect(x, FIELD.groundY + 18, 34, 5);
    }
  }

  function drawBody(b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    if (b.shape === 'circle') {
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = b.edge;
      ctx.stroke();
      if (b.kind === 'wheel') {
        ctx.strokeStyle = b.edge;
        ctx.lineWidth = 5;
        for (let i = 0; i < 4; i += 1) {
          const a = (i * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * (b.r - 4), Math.sin(a) * (b.r - 4));
          ctx.stroke();
        }
        ctx.fillStyle = '#fff8ec';
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'wrecker') {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, b.r - 9, Math.PI * 1.1, Math.PI * 1.7);
        ctx.stroke();
        ctx.fillStyle = '#2e3138';
        ctx.beginPath();
        ctx.arc(0, -b.r - 4, 6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.beginPath();
        ctx.arc(-b.r * 0.35, -b.r * 0.4, b.r * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = b.color;
      ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      ctx.lineWidth = 3;
      ctx.strokeStyle = b.edge;
      ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
      if (b.kind === 'crate') {
        ctx.strokeStyle = b.edge;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-b.w / 2, -b.h / 2);
        ctx.lineTo(b.w / 2, b.h / 2);
        ctx.moveTo(b.w / 2, -b.h / 2);
        ctx.lineTo(-b.w / 2, b.h / 2);
        ctx.stroke();
        ctx.fillStyle = b.edge;
        for (const [nx, ny] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          ctx.beginPath();
          ctx.arc((nx * b.w) / 2 - nx * 8, (ny * b.h) / 2 - ny * 8, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Plank: grain lines along its length.
        ctx.strokeStyle = 'rgba(138, 90, 46, 0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-b.w / 2 + 6, -b.h / 6);
        ctx.lineTo(b.w / 2 - 6, -b.h / 6);
        ctx.moveTo(-b.w / 2 + 6, b.h / 6);
        ctx.lineTo(b.w / 2 - 6, b.h / 6);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawParticles(particles) {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawTopBar(state, ui) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, FIELD.width, TOP_BAR);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 24px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('TOPPLE LAB', 16, TOP_BAR / 2 + 1);
    for (const btn of topBarButtons()) {
      const active = (btn.id === 'pause' && ui.paused) || (btn.id === 'mute' && ui.muted);
      const label = btn.id === 'gravity' ? `Gravity ${GRAVITY_MODES[ui.gravityMode].name}` : btn.label;
      ctx.fillStyle = active ? PALETTE.gold : 'rgba(255, 248, 236, 0.16)';
      roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 7);
      ctx.fill();
      ctx.fillStyle = active ? PALETTE.dark : PALETTE.text;
      ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`Score ${state.score}   Toppled ${state.toppledCount}   Parts ${state.placedCount}`, FIELD.width - 16, TOP_BAR / 2 + 1);
  }

  function drawToolIcon(tool, cx, cy) {
    const color = TOOL_COLORS[tool.id];
    ctx.fillStyle = color;
    ctx.strokeStyle = PALETTE.dark;
    ctx.lineWidth = 2;
    if (tool.id === 'hand') {
      ctx.font = '22px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✋', cx, cy);
    } else if (tool.id === 'ball' || tool.id === 'wheel' || tool.id === 'wrecker') {
      ctx.beginPath();
      ctx.arc(cx, cy, tool.id === 'wrecker' ? 13 : 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (tool.id === 'wheel') {
        ctx.beginPath();
        ctx.moveTo(cx - 8, cy);
        ctx.lineTo(cx + 8, cy);
        ctx.moveTo(cx, cy - 8);
        ctx.lineTo(cx, cy + 8);
        ctx.stroke();
      }
    } else if (tool.id === 'plank') {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.35);
      ctx.fillRect(-14, -4, 28, 8);
      ctx.strokeRect(-14, -4, 28, 8);
      ctx.restore();
    } else if (tool.id === 'bomb') {
      ctx.beginPath();
      ctx.arc(cx, cy + 2, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + 6, cy - 6);
      ctx.quadraticCurveTo(cx + 12, cy - 12, cx + 8, cy - 14);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(cx + 8, cy - 15, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (tool.id === 'eraser') {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.5);
      ctx.fillStyle = '#f2f2f2';
      ctx.fillRect(-11, -6, 22, 12);
      ctx.strokeRect(-11, -6, 22, 12);
      ctx.fillStyle = PALETTE.blue;
      ctx.fillRect(-11, -6, 8, 12);
      ctx.restore();
    } else {
      // Crate.
      ctx.fillRect(cx - 11, cy - 11, 22, 22);
      ctx.strokeRect(cx - 11, cy - 11, 22, 22);
      ctx.beginPath();
      ctx.moveTo(cx - 11, cy - 11);
      ctx.lineTo(cx + 11, cy + 11);
      ctx.moveTo(cx + 11, cy - 11);
      ctx.lineTo(cx - 11, cy + 11);
      ctx.stroke();
    }
  }

  function drawToolbar(ui) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, FIELD.height - TOOLBAR, FIELD.width, TOOLBAR);
    for (const tool of toolbarTools()) {
      const selected = ui.tool === tool.id;
      ctx.fillStyle = selected ? PALETTE.gold : 'rgba(255, 248, 236, 0.14)';
      roundRect(ctx, tool.x, tool.y, tool.w, tool.h, 8);
      ctx.fill();
      if (selected) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = PALETTE.text;
        roundRect(ctx, tool.x, tool.y, tool.w, tool.h, 8);
        ctx.stroke();
      }
      drawToolIcon(tool, tool.x + tool.w / 2, tool.y + 15);
      ctx.fillStyle = selected ? PALETTE.dark : PALETTE.text;
      ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${tool.name} ${tool.key}`, tool.x + tool.w / 2, tool.y + 38);
    }
  }

  function drawBanner(banner) {
    ctx.fillStyle = 'rgba(42, 26, 14, 0.82)';
    roundRect(ctx, FIELD.width / 2 - 260, 150, 520, 110, 14);
    ctx.fill();
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 44px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(banner.text, FIELD.width / 2, 196);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '18px "Trebuchet MS", sans-serif';
    ctx.fillText(banner.sub, FIELD.width / 2, 232);
  }

  function drawTitle(state) {
    ctx.fillStyle = 'rgba(42, 26, 14, 0.45)';
    ctx.fillRect(0, TOP_BAR, FIELD.width, FIELD.groundY - TOP_BAR);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 76px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TOPPLE LAB', FIELD.width / 2, 210);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 26px "Trebuchet MS", sans-serif';
    ctx.fillText('Build it. Break it. Watch it fall.', FIELD.width / 2, 262);
    ctx.font = '19px "Trebuchet MS", sans-serif';
    ctx.fillText('Pick a tool below, click to place parts, drag them with the Hand.', FIELD.width / 2, 312);
    ctx.fillText('Presets build a tower, a bridge or a pyramid — then knock it down.', FIELD.width / 2, 342);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 22px "Trebuchet MS", sans-serif';
    ctx.fillText('Click or press Space to play', FIELD.width / 2, 400);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '16px "Trebuchet MS", sans-serif';
    ctx.fillText('Space pause · R reset · C clear · G gravity · 1–8 tools · T / B / Y presets', FIELD.width / 2, 440);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(42, 26, 14, 0.55)';
    ctx.fillRect(0, TOP_BAR, FIELD.width, FIELD.groundY - TOP_BAR);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 52px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', FIELD.width / 2, 320);
    ctx.font = '19px "Trebuchet MS", sans-serif';
    ctx.fillText('Press Space or the Pause button to keep playing', FIELD.width / 2, 362);
  }

  return {
    draw(state, screen, ui) {
      ctx.save();
      if (state.shake > 0) {
        // Deterministic wobble: a pure function of time, so shots repeat.
        const wobble = Math.sin(state.time * 91) * state.shake * 0.5;
        ctx.translate(wobble, -wobble * 0.6);
      }
      drawSky(state.time);
      drawGround();
      for (const b of state.bodies) drawBody(b);
      drawParticles(state.particles);
      ctx.restore();
      drawTopBar(state, ui);
      drawToolbar(ui);
      if (state.banner) drawBanner(state.banner);
      if (screen === SCREEN_TITLE) drawTitle(state);
      else if (screen === SCREEN_PAUSED) drawPaused();
    },
  };
}
