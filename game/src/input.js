// Keyboard and pointer input: the game reads action bits every frame, so the
// world never sees a raw event, only what the player asked for this step.

export const ACTION_NONE = 0;
export const ACTION_PAUSE = 1 << 0;
export const ACTION_RESET = 1 << 1;
export const ACTION_CLEAR = 1 << 2;
export const ACTION_GRAVITY = 1 << 3;
export const ACTION_MUTE = 1 << 4;
export const ACTION_CONFIRM = 1 << 5;

/** Tool ids, in toolbar order, for the number keys. */
const TOOL_KEYS = ['hand', 'crate', 'ball', 'plank', 'wheel', 'wrecker', 'bomb', 'eraser'];

/**
 * Attach listeners to `canvas` and the window. `onTool` is called with a tool
 * id when the player picks one; `onPreset` with a preset id. `read()` returns
 * this frame's action bits plus the pointer state in logical coordinates.
 */
export function createInput(canvas, onTool, onPreset) {
  const pointer = { x: 0, y: 0, down: false, pressed: false, released: false, inside: false };
  let queued = ACTION_NONE;
  let toolKey = null;
  let presetKey = null;

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = 1280 / rect.width;
    const scaleY = 720 / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  canvas.addEventListener('pointerdown', (event) => {
    const p = toLogical(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.down = true;
    pointer.pressed = true;
    pointer.inside = true;
    canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = toLogical(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.inside = true;
  });
  canvas.addEventListener('pointerup', (event) => {
    const p = toLogical(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.down = false;
    pointer.released = true;
    event.preventDefault();
  });
  canvas.addEventListener('pointercancel', () => {
    pointer.down = false;
    pointer.inside = false;
  });
  canvas.addEventListener('pointerleave', () => {
    pointer.inside = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (key === ' ' || key === 'p') queued |= ACTION_PAUSE;
    else if (key === 'r') queued |= ACTION_RESET;
    else if (key === 'c') queued |= ACTION_CLEAR;
    else if (key === 'g') queued |= ACTION_GRAVITY;
    else if (key === 'm') queued |= ACTION_MUTE;
    else if (key === 'enter') queued |= ACTION_CONFIRM;
    else if (key >= '1' && key <= '8') toolKey = TOOL_KEYS[Number(key) - 1];
    else if (key === 't') presetKey = 'tower';
    else if (key === 'b') presetKey = 'bridge';
    else if (key === 'y') presetKey = 'pyramid';
    else return;
    event.preventDefault();
  });

  return {
    pointer,
    read() {
      const actions = queued;
      queued = ACTION_NONE;
      const tool = toolKey;
      toolKey = null;
      const preset = presetKey;
      presetKey = null;
      if (tool && onTool) onTool(tool);
      if (preset && onPreset) onPreset(preset);
      const pressed = pointer.pressed;
      const released = pointer.released;
      pointer.pressed = false;
      pointer.released = false;
      return { actions, pressed, released };
    },
  };
}
