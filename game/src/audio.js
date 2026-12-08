// Synthesised sound, no audio files: a kick thump, the referee's whistle and a crowd
// swell on a goal, all made with the Web Audio API. The context starts on the first
// user gesture, so a screenshot run (no gesture) stays silent and never fails.

export function createAudio() {
  let context = null;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, dur, type, gainValue, slideTo) {
    const ctx = ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    gain.gain.setValueAtTime(gainValue, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  function noise(dur, gainValue, filterFreq) {
    const ctx = ensure();
    if (!ctx) return;
    const length = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();
  }

  return {
    /** Warm the context up on a gesture so later sounds play at once. */
    unlock() {
      ensure();
    },
    /** A boot meeting the ball: low thump plus a touch of noise. */
    kick(power) {
      tone(140, 0.09, 'sine', 0.25 + power * 0.2, 55);
      noise(0.05, 0.08, 900);
    },
    /** The referee's whistle: two short blasts. */
    whistle(long) {
      const blast = long ? 0.7 : 0.28;
      tone(2350, blast, 'square', 0.06);
      if (long) {
        window.setTimeout(() => tone(2350, 0.5, 'square', 0.06), 850);
      }
    },

    /** The crowd rising as the ball crosses the line: a noise swell, then a whistle. */
    cheer() {
      noise(1.4, 0.22, 1100);
      window.setTimeout(() => tone(2350, 0.3, 'square', 0.05), 900);
    },
    /** A soft UI click for menus. */
    click() {
      tone(660, 0.05, 'triangle', 0.08);
    },
  };
}
