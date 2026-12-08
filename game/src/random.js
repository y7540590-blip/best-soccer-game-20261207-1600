// A tiny seeded generator (mulberry32) so a match played from a fixed seed always
// unfolds the same way: the screenshots stay reproducible and the sim never reads
// the wall clock. Every random choice in the match goes through the world's own
// generator; the crowd and other decoration use their own fixed seeds.

export function createRandom(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random number in [min, max) from a generator. */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** Pick one element of an array at random. */
export function pick(random, items) {
  return items[Math.floor(random() * items.length)];
}

/** Clamp a value into [min, max]. */
export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}
