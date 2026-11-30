// build.js — what the castaway builds: campfires and wooden walls.
// A campfire costs wood and stone, lights the night, keeps wolves at bay and
// mends anyone resting beside it. A wall costs wood and blocks wolves (and the
// castaway). Both are placed with the mouse while a build is selected.

import { distance } from './utils.js';

export const BUILDINGS = {
  campfire: {
    name: 'Campfire',
    cost: { wood: 5, stone: 3 },
    radius: 26,
    light: 235,
    hint: 'Warmth, light, healing — wolves keep their distance',
  },
  wall: {
    name: 'Wooden Wall',
    cost: { wood: 4 },
    radius: 30,
    hint: 'Blocks wolves. Build a ring and hide inside it',
  },
};

export const BUILD_KEYS = { 1: 'campfire', 2: 'wall' };

export class Build {
  constructor() {
    this.campfires = []; // {x, y, born}
    this.walls = []; // {x, y}
  }

  /** True when the circle at (x, y, r) overlaps a wall. */
  blocksCircle(x, y, r) {
    for (const w of this.walls) {
      if (distance(x, y, w.x, w.y) < w.radius + r - 8) return true;
    }
    return false;
  }

  /** The campfire nearest a point, or null. */
  nearestFire(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const f of this.campfires) {
      const d = distance(x, y, f.x, f.y);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    return best;
  }

  /** True when a point is within range of any campfire. */
  nearFire(x, y, range) {
    return this.campfires.some((f) => distance(x, y, f.x, f.y) < range);
  }

  /** Can `kind` be placed at (x, y)? Returns {ok, reason}. */
  canPlace(kind, x, y, world, player) {
    const def = BUILDINGS[kind];
    if (distance(x, y, player.x, player.y) > 190) return { ok: false, reason: 'Too far away — build close by' };
    if (world.hitsPond(x, y, def.radius)) return { ok: false, reason: 'Too wet — not in the water' };
    if (distance(x, y, player.x, player.y) < def.radius + player.radius + 6) {
      return { ok: false, reason: 'Too close to you' };
    }
    for (const f of this.campfires) {
      if (distance(x, y, f.x, f.y) < def.radius + 26 + 14) return { ok: false, reason: 'Too close to another building' };
    }
    for (const w of this.walls) {
      if (distance(x, y, w.x, w.y) < def.radius + w.radius + 8) return { ok: false, reason: 'Too close to another building' };
    }
    const node = world.nodeAtPoint(x, y, def.radius + 24, 0);
    if (node) return { ok: false, reason: 'Something grows there — clear it first' };
    return { ok: true, reason: '' };
  }

  /** Place a building, spending its cost. Returns the building or null. */
  place(kind, x, y, world, player, now) {
    const def = BUILDINGS[kind];
    if (!player.canAfford(def.cost)) return null;
    const check = this.canPlace(kind, x, y, world, player);
    if (!check.ok) return null;
    player.spend(def.cost);
    if (kind === 'campfire') {
      const fire = { x, y, born: now };
      this.campfires.push(fire);
      return fire;
    }
    const wall = { x, y };
    this.walls.push(wall);
    return wall;
  }

  /** How much has been built (for the win screen and the HUD). */
  counts() {
    return { campfires: this.campfires.length, walls: this.walls.length };
  }
}
