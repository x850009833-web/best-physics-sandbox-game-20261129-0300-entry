// Topple Lab — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 640 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Gravity, in px/s^2, at the normal setting. */
export const GRAVITY = 1500;

/** The three gravity settings the G key (and the top-bar button) cycles through. */
export const GRAVITY_MODES = [
  { name: '1g', scale: 1 },
  { name: '0.5g', scale: 0.5 },
  { name: '0g', scale: 0 },
];

/** Top bar height and toolbar height, in logical pixels. */
export const TOP_BAR = 48;
export const TOOLBAR = 64;

/** The tallest a placed part may be stacked before the cap stops new spawns. */
export const MAX_BODIES = 120;

/** A body counts as "toppled" once its centre has fallen this far below where it was placed. */
export const TOPPLE_DROP = 50;

/** Points for each toppled part. Impacts make sound, not points. */
export const SCORE = { topple: 25 };

/** Tools on the bottom toolbar, in order. `key` selects it from the keyboard. */
export const TOOLS = [
  { id: 'hand', name: 'Hand', key: '1', hint: 'Drag parts around, fling them' },
  { id: 'crate', name: 'Crate', key: '2', hint: 'Click to stack a wooden crate' },
  { id: 'ball', name: 'Ball', key: '3', hint: 'Click to drop a bouncy ball' },
  { id: 'plank', name: 'Plank', key: '4', hint: 'Click to lay a beam' },
  { id: 'wheel', name: 'Wheel', key: '5', hint: 'Click to roll a wheel in' },
  { id: 'wrecker', name: 'Wrecker', key: '6', hint: 'Click to drop a heavy steel ball' },
  { id: 'bomb', name: 'Bomb', key: '7', hint: 'Click to detonate a blast' },
  { id: 'eraser', name: 'Eraser', key: '8', hint: 'Click a part to remove it' },
];

/** What each spawnable tool drops into the world. */
export const PART = {
  crate: { shape: 'box', w: 56, h: 56, density: 1.0, restitution: 0.05, friction: 0.7, color: '#c98f4e', edge: '#8a5a2e' },
  ball: { shape: 'circle', r: 26, density: 0.8, restitution: 0.62, friction: 0.4, color: '#e5534b', edge: '#a32e28' },
  plank: { shape: 'box', w: 124, h: 18, density: 0.7, restitution: 0.05, friction: 0.6, color: '#d9a860', edge: '#8a5a2e' },
  wheel: { shape: 'circle', r: 30, density: 0.9, restitution: 0.25, friction: 0.08, color: '#4b7fb8', edge: '#2c4f78' },
  wrecker: { shape: 'circle', r: 34, density: 4.0, restitution: 0.08, friction: 0.5, color: '#5a5f6a', edge: '#2e3138' },
};

/** Preset structures the top bar can build in one click. */
export const PRESETS = [
  { id: 'tower', name: 'Tower', key: 'T' },
  { id: 'bridge', name: 'Bridge', key: 'B' },
  { id: 'pyramid', name: 'Pyramid', key: 'Y' },
];

export const PALETTE = {
  text: '#fff8ec',
  muted: '#e8d9bd',
  dark: '#2a1a0e',
  panel: 'rgba(42, 26, 14, 0.78)',
  gold: '#f2c94c',
  red: '#e5534b',
  green: '#7fb069',
  blue: '#4b7fb8',
  sky: ['#8ec9ee', '#bfe3f7', '#e8f4fd'],
  ground: '#7a5230',
  grass: '#7fb069',
  cloud: 'rgba(255, 255, 255, 0.85)',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const FONT_DISPLAY = '"Trebuchet MS", "Comic Sans MS", "Segoe UI", sans-serif';
