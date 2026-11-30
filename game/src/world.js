// world.js — the procedurally generated island of Cinderwild.
// One fixed seed grows the same island every load: pine stands, boulder fields,
// berry bushes, ponds, grass and wildflowers, with a clear camp at the centre
// where the castaway wakes up. The world also answers collision and
// nearest-resource questions for the player and the wolves.

import { mulberry32, range, clamp, distance } from './utils.js';

export const WORLD_SIZE = 2600; // the island is a square, WORLD_SIZE px on a side
export const WORLD_SEED = 20261130;

const SPAWN_CLEAR = 170; // nothing solid spawns this close to the camp

/** A gatherable node: a tree, a rock or a berry bush. */
export function makeNode(kind, x, y, rng) {
  const base = { kind, x, y, hits: 0, regrowAt: 0, sway: rng() * Math.PI * 2 };
  if (kind === 'tree') return { ...base, r: 20, maxHits: 3, yieldPerHit: 1, yieldKind: 'wood' };
  if (kind === 'rock') return { ...base, r: 22, maxHits: 2, yieldPerHit: 1, yieldKind: 'stone' };
  return { ...base, r: 18, maxHits: 1, yieldPerHit: 3, yieldKind: 'berries' };
}

export class World {
  constructor(seed = WORLD_SEED) {
    this.size = WORLD_SIZE;
    this.rng = mulberry32(seed);
    this.nodes = []; // gatherable trees, rocks and bushes
    this.ponds = []; // water circles: scenery that blocks movement
    this.grass = []; // decorative tufts
    this.flowers = []; // decorative flowers
    this.clouds = []; // drifting cloud puffs
    this.generate();
  }

  generate() {
    const rng = this.rng;
    const cx = this.size / 2;
    const cy = this.size / 2;
    const farFromCamp = (x, y) => distance(x, y, cx, cy) > SPAWN_CLEAR;

    // Ponds first, so later scatter can keep clear of the water.
    for (let i = 0; i < 8; i++) {
      const x = range(rng, 220, this.size - 220);
      const y = range(rng, 220, this.size - 220);
      if (!farFromCamp(x, y)) continue;
      this.ponds.push({ x, y, r: range(rng, 70, 130), wobble: rng() * Math.PI * 2 });
    }
    const inPond = (x, y, pad) => this.ponds.some((p) => distance(x, y, p.x, p.y) < p.r + pad);

    const scatter = (count, fn) => {
      for (let i = 0; i < count; i++) {
        const x = range(rng, 90, this.size - 90);
        const y = range(rng, 90, this.size - 90);
        if (!farFromCamp(x, y) || inPond(x, y, 40)) continue;
        fn(x, y);
      }
    };

    scatter(95, (x, y) => this.nodes.push(makeNode('tree', x, y, rng)));
    scatter(48, (x, y) => this.nodes.push(makeNode('rock', x, y, rng)));
    scatter(38, (x, y) => this.nodes.push(makeNode('bush', x, y, rng)));
    scatter(260, (x, y) => this.grass.push({ x, y, s: range(rng, 0.7, 1.4), hue: range(rng, -8, 8) }));
    scatter(46, (x, y) => this.flowers.push({ x, y, color: ['#e86a92', '#f2d06b', '#ffffff', '#c58ae0'][Math.floor(rng() * 4)] }));
    for (let i = 0; i < 9; i++) {
      this.clouds.push({ x: rng() * this.size, y: rng() * this.size, s: range(rng, 0.8, 1.8), speed: range(rng, 6, 14) });
    }
  }

  /** Centre of the island: where the castaway wakes. */
  spawnPoint() {
    return { x: this.size / 2, y: this.size / 2 };
  }

  /** Clamp a point inside the island, leaving a margin for the sprite. */
  clampToWorld(x, y, margin = 30) {
    return {
      x: clamp(x, margin, this.size - margin),
      y: clamp(y, margin, this.size - margin),
    };
  }

  /** True when the circle at (x, y, r) touches water. */
  hitsPond(x, y, r) {
    return this.ponds.some((p) => distance(x, y, p.x, p.y) < p.r + r - 6);
  }

  /** Push a circle out of every pond it overlaps. Returns corrected {x, y}. */
  resolvePonds(x, y, r) {
    for (const p of this.ponds) {
      const d = distance(x, y, p.x, p.y);
      const min = p.r + r - 6;
      if (d < min && d > 0.01) {
        const push = (min - d) / d;
        x += (x - p.x) * push;
        y += (y - p.y) * push;
      }
    }
    return { x, y };
  }

  /** The closest live gatherable node within maxDist of (x, y), or null. */
  nearestNode(x, y, maxDist, now) {
    let best = null;
    let bestD = maxDist;
    for (const n of this.nodes) {
      if (n.hits >= n.maxHits) continue;
      if (n.kind === 'bush' && now < n.regrowAt) continue;
      const d = distance(x, y, n.x, n.y);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  /** The closest live node within maxDist of a world point, or null. */
  nodeAtPoint(wx, wy, maxDist, now) {
    let best = null;
    let bestD = maxDist;
    for (const n of this.nodes) {
      if (n.hits >= n.maxHits) continue;
      if (n.kind === 'bush' && now < n.regrowAt) continue;
      const d = distance(wx, wy, n.x, n.y);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  /** A node is spent once all its hits are used; bushes regrow instead. */
  spendNode(node, now) {
    node.hits += 1;
    if (node.kind === 'bush') {
      node.regrowAt = now + 75; // berries grow back after a while
      node.hits = 0;
    }
    return { kind: node.yieldKind, amount: node.yieldPerHit };
  }

  /** Count of nodes still standing, for the HUD's foraging hint. */
  standingCounts() {
    let trees = 0;
    let rocks = 0;
    let bushes = 0;
    for (const n of this.nodes) {
      if (n.hits >= n.maxHits) continue;
      if (n.kind === 'tree') trees += 1;
      else if (n.kind === 'rock') rocks += 1;
      else bushes += 1;
    }
    return { trees, rocks, bushes };
  }
}
