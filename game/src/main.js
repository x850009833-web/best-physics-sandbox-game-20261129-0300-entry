// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between three screens:
// title, play and paused. Clicks on the top bar and the toolbar are UI;
// clicks in the play area go to the world as tool input.
//
// ?seed=N fixes the spawn pattern. ?shot=title|build|collapse|result (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.

import { FIELD, STEP, TOOLBAR, TOOLS, TOP_BAR } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import {
  EVENT_BOING,
  EVENT_BOOM,
  EVENT_IMPACT,
  EVENT_PLACE,
  EVENT_TOWER_DOWN,
  createWorld,
} from './world.js';
import {
  ACTION_CLEAR,
  ACTION_CONFIRM,
  ACTION_GRAVITY,
  ACTION_MUTE,
  ACTION_PAUSE,
  ACTION_RESET,
  createInput,
} from './input.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, toolbarTools, topBarButtons } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
// Fixed logical size: the renderer draws in 1280x720 coordinates and CSS
// scales the canvas to the window. Without this the backing store stays
// 300x150 and the drawing stretches.
canvas.width = FIELD.width;
canvas.height = FIELD.height;
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function hit(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function runShot(name) {
  const scene = stageShot(name, world);
  const ui = { tool: 'hand', muted: false, gravityMode: 0, paused: false, hint: '' };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let tool = 'hand';
  let muted = false;
  let lastAnnouncedScore = -1;
  let lastAnnouncedToppled = -1;
  let accumulator = 0;
  let last = performance.now();

  const ui = {
    get tool() {
      return tool;
    },
    get muted() {
      return muted;
    },
    get gravityMode() {
      return world.state.gravityMode;
    },
    get paused() {
      return world.state.paused;
    },
    get hint() {
      const found = TOOLS.find((t) => t.id === tool);
      return found ? found.hint : '';
    },
  };

  function announce(message) {
    status.textContent = message;
  }

  function announceScore() {
    const s = world.state;
    if (s.score !== lastAnnouncedScore || s.toppledCount !== lastAnnouncedToppled) {
      lastAnnouncedScore = s.score;
      lastAnnouncedToppled = s.toppledCount;
      announce(`Score ${s.score}. ${s.toppledCount} parts toppled. ${s.placedCount} parts placed.`);
    }
  }

  function startGame() {
    audio.unlock();
    world.state.paused = false;
    screen = SCREEN_PLAY;
    announce('Playing. Pick a tool and build something, then knock it down.');
  }

  function togglePause() {
    if (screen !== SCREEN_PLAY && screen !== SCREEN_PAUSED) return;
    world.state.paused = !world.state.paused;
    screen = world.state.paused ? SCREEN_PAUSED : SCREEN_PLAY;
    announce(world.state.paused ? 'Paused.' : 'Playing.');
  }

  function cycleGravity() {
    world.state.gravityMode = (world.state.gravityMode + 1) % 3;
    audio.click();
    announce(`Gravity ${['1g', '0.5g', '0g'][world.state.gravityMode]}.`);
  }

  function handleTopBar(x, y) {
    for (const btn of topBarButtons()) {
      if (!hit(btn, x, y)) continue;
      if (btn.id === 'pause') {
        togglePause();
        return true;
      }
      if (btn.id === 'gravity') {
        cycleGravity();
        return true;
      }
      if (btn.id === 'clear') {
        world.clear();
        audio.click();
        announce('Cleared. Empty sandbox.');
        return true;
      }
      if (btn.id === 'mute') {
        muted = audio.toggleMute();
        announce(muted ? 'Muted.' : 'Sound on.');
        return true;
      }
      if (btn.id.startsWith('preset-')) {
        const id = btn.id.slice('preset-'.length);
        const built = world.buildPreset(id);
        audio.click();
        announce(`Built a ${id}: ${built} parts. Knock it down.`);
        return true;
      }
    }
    return false;
  }

  function handleToolbar(x, y) {
    for (const t of toolbarTools()) {
      if (!hit(t, x, y)) continue;
      tool = t.id;
      audio.click();
      return true;
    }
    return false;
  }

  const input = createInput(
    canvas,
    (id) => {
      tool = id;
    },
    (id) => {
      const built = world.buildPreset(id);
      announce(`Built a ${id}: ${built} parts. Knock it down.`);
    },
  );

  function playSounds(events) {
    if (events.flags & EVENT_BOOM) audio.boom();
    else if (events.flags & EVENT_BOING) audio.boing();
    else if (events.flags & EVENT_IMPACT) audio.thud(events.strength / 1400);
    if (events.flags & EVENT_PLACE) audio.place();
    if (events.flags & EVENT_TOWER_DOWN) audio.fanfare();
  }

  function frame(now) {
    const elapsed = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const { actions, pressed, released } = input.read();
    const pointer = input.pointer;

    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESET) {
      world.reset();
      screen = SCREEN_TITLE;
      announce('Topple Lab. Click or press Space to play.');
    }
    if (actions & ACTION_CLEAR) {
      world.clear();
      announce('Cleared. Empty sandbox.');
    }
    if (actions & ACTION_GRAVITY) cycleGravity();

    if (screen === SCREEN_TITLE) {
      if (actions & (ACTION_CONFIRM | ACTION_PAUSE) || pressed) {
        if (pressed && (handleTopBar(pointer.x, pointer.y) || handleToolbar(pointer.x, pointer.y))) {
          // A click on the chrome starts nothing; the title stays.
        } else {
          startGame();
        }
      }
    } else if (actions & ACTION_PAUSE) {
      togglePause();
    }

    if (screen === SCREEN_PLAY && !world.state.paused) {
      // One press per frame: the UI eats it first, only play-area presses
      // reach the world, and only on the first substep of the frame.
      let worldPointer = null;
      if (pressed && pointer.inside) {
        if (pointer.y < TOP_BAR) handleTopBar(pointer.x, pointer.y);
        else if (pointer.y >= FIELD.height - TOOLBAR) handleToolbar(pointer.x, pointer.y);
        else {
          worldPointer = { x: pointer.x, y: pointer.y, down: pointer.down, pressed: true, released: false };
        }
      } else if (pointer.inside && pointer.y >= TOP_BAR && pointer.y < FIELD.height - TOOLBAR) {
        worldPointer = { x: pointer.x, y: pointer.y, down: pointer.down, pressed: false, released };
      }
      accumulator += elapsed;
      let guard = 0;
      let first = true;
      while (accumulator >= STEP && guard < 16) {
        const stepPointer = worldPointer && first
          ? worldPointer
          : worldPointer
            ? { ...worldPointer, pressed: false, released: false }
            : null;
        const events = world.step(STEP, stepPointer, tool);
        playSounds(events);
        accumulator -= STEP;
        guard += 1;
        first = false;
      }
      if (accumulator > STEP * 16) accumulator = 0;
      announceScore();
      if (world.state.banner) announce(world.state.banner.text);
    }

    renderer.draw(world.state, screen, ui);
    requestAnimationFrame(frame);
  }

  announce('Topple Lab. Click or press Space to play.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
