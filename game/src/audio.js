// Sound made from nothing: every effect is a small WebAudio synth, so the
// game ships no audio files at all. Nothing plays until the player first
// interacts (the browser's autoplay rule), and M toggles mute.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

  function tone(freq, seconds, type, gainValue, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
      gain.gain.setValueAtTime(gainValue, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + seconds);
    } catch {
      // Audio is decoration; a failure never stops the game.
    }
  }

  function noise(seconds, filterFreq, gainValue) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    try {
      const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainValue, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start();
    } catch {
      // Audio is decoration; a failure never stops the game.
    }
  }

  return {
    /** Call from any user gesture so later sounds are allowed to play. */
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    /** A soft wooden knock when a part is placed. */
    place() {
      tone(220, 0.08, 'triangle', 0.12, 160);
    },
    /** A dull thud, louder for harder hits. */
    thud(strength) {
      const s = Math.max(0.05, Math.min(0.3, strength));
      noise(0.12, 320, s);
      tone(90, 0.12, 'sine', s * 0.8, 55);
    },
    /** A springy boing for the bouncy ball. */
    boing() {
      tone(300, 0.16, 'sine', 0.12, 620);
    },
    /** A deep blast for the bomb. */
    boom() {
      noise(0.5, 900, 0.4);
      tone(70, 0.45, 'sine', 0.35, 32);
    },
    /** A click for toolbar buttons. */
    click() {
      tone(660, 0.05, 'square', 0.05);
    },
    /** A rising arpeggio when the tower comes down. */
    fanfare() {
      [523, 659, 784, 1047].forEach((freq, i) => {
        window.setTimeout(() => tone(freq, 0.22, 'triangle', 0.12), i * 110);
      });
    },
  };
}
