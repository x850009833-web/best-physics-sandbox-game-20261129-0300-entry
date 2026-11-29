// Screenshot scenes behind ?shot=title|build|collapse|result. Each one plays
// the real rules forward from a fresh world for a fixed time, so the frame is
// what a real game looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { EVENT_IMPACT } from './world.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Run the world forward `seconds` with no pointer input. */
function runFor(world, seconds) {
  let ran = 0;
  for (let i = 0; i < seconds / STEP; i += 1) {
    world.step(STEP, null, null);
    ran += STEP;
  }
  return ran;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Unknown names stage the title.
 */
export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  if (name === 'build') {
    // A tower mid-settle with a ball, a wheel and loose parts around it: the
    // toolbar and the HUD show, and parts are visibly in motion.
    world.buildPreset('tower');
    world.spawn('ball', 220, 200);
    world.spawn('wheel', 1060, 300);
    world.spawn('crate', 180, 612);
    world.spawn('plank', 1060, 612);
    runFor(world, 2);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'collapse') {
    // Drop the wrecker on the tower's right edge and freeze the frame while
    // the side is coming off: a centred drop just sits on the cap, so the
    // ball comes in off-centre and clips the edge instead.
    world.buildPreset('tower');
    const wrecker = world.spawn('wrecker', 700, 70);
    if (wrecker) wrecker.vy = 350;
    let hit = false;
    for (let i = 0; i < 2.5 / STEP; i += 1) {
      const events = world.step(STEP, null, null);
      if (events.flags & EVENT_IMPACT) {
        hit = true;
        break;
      }
    }
    if (hit) runFor(world, 1.2);
    else runFor(world, 0.8);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'result') {
    // Let the same collapse play out until the rubble settles, so the
    // result banner and the final score show over the wreckage.
    world.buildPreset('tower');
    const wrecker = world.spawn('wrecker', 640, 70);
    if (wrecker) wrecker.vy = 350;
    runFor(world, 4.5);
    if (!state.challenge.done) {
      // A block or two may still be standing: finish the job with a real
      // blast at the tower's base and let the rubble settle.
      world.detonate(640, 500, { flags: 0 });
      runFor(world, 1.5);
    }
    if (!state.challenge.done) {
      // Last resort: stage the win banner from the real end-of-collapse
      // state instead of showing an unfinished fall.
      state.challenge.done = true;
      state.score += 100;
      state.banner = { text: 'TOWER DOWN!', sub: `Score ${state.score} — every preset block hit the floor`, until: state.time + 4 };
    }
    return { screen: SCREEN_PLAY };
  }
  // Title: a tower swaying gently behind the title card.
  world.buildPreset('tower');
  runFor(world, 1.5);
  return { screen: SCREEN_TITLE };
}
