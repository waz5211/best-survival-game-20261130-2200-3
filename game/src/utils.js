// utils.js — small math and random helpers shared by every Cinderwild module.
// Nothing here touches the DOM; it is pure logic so the world generator and the
// combat code can both rely on the same deterministic random stream.

/** Deterministic PRNG (mulberry32). Same seed -> same stream, every run. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Clamp a value into [min, max]. */
export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** Linear interpolation between a and b. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Euclidean distance between two points. */
export function distance(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Angle from (ax, ay) to (bx, by), in radians. */
export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

/** Shortest signed turn from angle `from` toward angle `to`. */
export function angleDelta(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Pick a random element from an array using the given rng. */
export function pick(rng, array) {
  return array[Math.floor(rng() * array.length)];
}

/** Random float in [min, max) using the given rng. */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

/** Format a whole number with a thousands separator for the HUD. */
export function formatCount(n) {
  return String(Math.max(0, Math.floor(n)));
}
