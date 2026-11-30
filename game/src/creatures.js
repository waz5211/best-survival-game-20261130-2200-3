// creatures.js — the wolves of Cinderwild, the threat on screen.
// Wolves prowl the dark: they spawn at night at the edge of sight, close in on
// the castaway, and bite. They shy away from campfire light, and a slain wolf
// leaves meat behind. One lone wolf may roam by day; the pack grows each night.

import { clamp, distance, angleTo, angleDelta } from './utils.js';

export const WOLF_HP = 50;
export const WOLF_DAMAGE = 9;

export class Wolf {
  constructor(x, y, night) {
    this.x = x;
    this.y = y;
    this.radius = 17;
    this.hp = WOLF_HP + (night - 1) * 10; // later nights, tougher wolves
    this.maxHp = this.hp;
    this.speed = 148 + Math.min(42, (night - 1) * 12);
    this.facing = 0;
    this.biteCooldown = 0;
    this.hurtFlash = 0;
    this.walkCycle = Math.random() * 6;
    this.alive = true;
    this.growlAt = 0;
    this.wanderX = x;
    this.wanderY = y;
    this.wanderTimer = 0;
  }

  /** Chase the player, keep out of campfire light, bite in range. By day the
   *  wolf only wanders its own ground and leaves the castaway alone; at night
   *  (hunting) it closes in and bites. */
  update(dt, player, world, build, hunting) {
    if (!this.alive) return;
    const d = distance(this.x, this.y, player.x, player.y);
    let tx;
    let ty;
    let speed = this.speed;
    if (!hunting) {
      // Wander: pick a new nearby spot every few seconds, amble to it.
      this.wanderTimer -= dt;
      if (this.wanderTimer <= 0) {
        this.wanderTimer = 3 + Math.random() * 3;
        const a = Math.random() * Math.PI * 2;
        const r = 120 + Math.random() * 160;
        const spot = world.clampToWorld(this.wanderX + Math.cos(a) * r, this.wanderY + Math.sin(a) * r, 40);
        this.wanderX = spot.x;
        this.wanderY = spot.y;
      }
      tx = this.wanderX;
      ty = this.wanderY;
      speed = this.speed * 0.45;
      if (d < 90) {
        // Shy of people by day: drift away instead of closing in.
        tx = this.x + (this.x - player.x);
        ty = this.y + (this.y - player.y);
      }
    } else {
      tx = player.x;
      ty = player.y;
      const fire = build.nearestFire(this.x, this.y);
      if (fire && distance(this.x, this.y, fire.x, fire.y) < 150) {
        // Circle the fire at a wary distance instead of walking through it.
        const a = angleTo(fire.x, fire.y, this.x, this.y) + dt * 0.9;
        tx = fire.x + Math.cos(a) * 165;
        ty = fire.y + Math.sin(a) * 165;
      }
    }
    const want = angleTo(this.x, this.y, tx, ty);
    this.facing += angleDelta(this.facing, want) * Math.min(1, dt * 6);
    const step = speed * dt;
    let nx = this.x + Math.cos(this.facing) * step;
    let ny = this.y + Math.sin(this.facing) * step;
    const clamped = world.clampToWorld(nx, ny, this.radius + 4);
    nx = clamped.x;
    ny = clamped.y;
    const afterPond = world.resolvePonds(nx, ny, this.radius);
    nx = afterPond.x;
    ny = afterPond.y;
    if (!build.blocksCircle(nx, ny, this.radius)) {
      this.x = nx;
      this.y = ny;
    }
    this.walkCycle += dt * 9;
    this.biteCooldown = Math.max(0, this.biteCooldown - dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    if (hunting && d < this.radius + 24 && this.biteCooldown <= 0 && player.alive) {
      this.biteCooldown = 1.0;
      return 'bite';
    }
    return null;
  }

  /** Take axe damage. Returns true when the wolf dies. */
  takeDamage(amount) {
    if (!this.alive) return false;
    this.hp -= amount;
    this.hurtFlash = 0.25;
    if (this.hp <= 0) {
      this.alive = false;
      return true;
    }
    return false;
  }
}

export class WolfPack {
  constructor() {
    this.wolves = [];
    this.spawnTimer = 0;
  }

  /** How many wolves the current night should hold. */
  targetCount(isNight, night) {
    if (!isNight) return 1;
    return Math.min(2 + night, 6);
  }

  /** Keep the pack topped up, spawning at the edge of sight. */
  update(dt, player, world, build, clock) {
    const isNight = clock.isNight();
    const target = this.targetCount(isNight, clock.day);
    this.spawnTimer -= dt;
    const alive = this.wolves.filter((w) => w.alive).length;
    if (alive < target && this.spawnTimer <= 0) {
      this.spawnTimer = isNight ? 2.5 : 9;
      const a = Math.random() * Math.PI * 2;
      const r = 720 + Math.random() * 180;
      const spot = world.clampToWorld(player.x + Math.cos(a) * r, player.y + Math.sin(a) * r, 40);
      if (!world.hitsPond(spot.x, spot.y, 30)) {
        this.wolves.push(new Wolf(spot.x, spot.y, clock.day));
      }
    }
    let bites = 0;
    for (const wolf of this.wolves) {
      if (!wolf.alive) continue;
      if (wolf.update(dt, player, world, build, isNight) === 'bite') bites += 1;
    }
    // Prune the dead so the array stays short.
    if (this.wolves.length > 24) {
      this.wolves = this.wolves.filter((w) => w.alive);
    }
    return bites;
  }

  /** The closest living wolf within maxDist of a point, or null. */
  nearestTo(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const w of this.wolves) {
      if (!w.alive) continue;
      const d = distance(x, y, w.x, w.y);
      if (d < bestD) {
        bestD = d;
        best = w;
      }
    }
    return best;
  }

  /** Living wolves, for the renderer. */
  living() {
    return this.wolves.filter((w) => w.alive);
  }
}
