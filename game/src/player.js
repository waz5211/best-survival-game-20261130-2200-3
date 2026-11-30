// player.js — the castaway: movement, health, hunger, inventory and actions.
// Hunger drains as time passes; eat berries or cooked meat to refill it.
// Health slowly returns while well fed, and drains when starving or mauled.

import { clamp, distance, angleTo } from './utils.js';

export const PLAYER_RADIUS = 20;
export const PLAYER_SPEED = 225;
export const GATHER_RANGE = 135;
export const ATTACK_RANGE = 118;
export const ATTACK_DAMAGE = 25;

export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = PLAYER_RADIUS;
    this.speed = PLAYER_SPEED;
    this.facing = -Math.PI / 2; // looking up at the start
    this.hp = 100;
    this.maxHp = 100;
    this.hunger = 100;
    this.maxHunger = 100;
    this.inv = { wood: 0, stone: 0, berries: 0, meat: 0 };
    this.swing = 0; // attack animation timer
    this.swingCooldown = 0;
    this.gatherCooldown = 0;
    this.hurtFlash = 0; // red vignette timer after taking a hit
    this.walkCycle = 0;
    this.moving = false;
    this.alive = true;
  }

  /** Per-frame update: movement, hunger, health and timers. */
  update(dt, move, world, build, clock) {
    if (!this.alive) return;
    this.moving = move.x !== 0 || move.y !== 0;
    if (this.moving) {
      const nx = this.x + move.x * this.speed * dt;
      const ny = this.y + move.y * this.speed * dt;
      const clamped = world.clampToWorld(nx, ny, this.radius + 6);
      let px = clamped.x;
      let py = clamped.y;
      const afterPond = world.resolvePonds(px, py, this.radius);
      px = afterPond.x;
      py = afterPond.y;
      const blocked = build.blocksCircle(px, py, this.radius);
      if (!blocked) {
        this.x = px;
        this.y = py;
      } else {
        // Slide along a wall instead of sticking: try each axis alone.
        const tx = build.blocksCircle(px, this.y, this.radius) ? this.x : px;
        const ty = build.blocksCircle(this.x, py, this.radius) ? this.y : py;
        this.x = tx;
        this.y = ty;
      }
      this.walkCycle += dt * 11;
    }

    // Hunger drains steadily; starvation drains health.
    this.hunger = clamp(this.hunger - 0.45 * dt, 0, this.maxHunger);
    if (this.hunger <= 0) {
      this.hp = clamp(this.hp - 2.5 * dt, 0, this.maxHp);
    } else if (this.hunger > 55) {
      this.hp = clamp(this.hp + 1.2 * dt, 0, this.maxHp);
    }
    // A campfire's warmth mends the castaway faster.
    if (build.nearFire(this.x, this.y, 140)) {
      this.hp = clamp(this.hp + 2.5 * dt, 0, this.maxHp);
    }
    if (this.hp <= 0) {
      this.alive = false;
    }

    this.swing = Math.max(0, this.swing - dt);
    this.swingCooldown = Math.max(0, this.swingCooldown - dt);
    this.gatherCooldown = Math.max(0, this.gatherCooldown - dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
  }

  /** Aim the castaway toward a world point (the mouse). */
  aimAt(wx, wy) {
    this.facing = angleTo(this.x, this.y, wx, wy);
  }

  /** Swing the axe. Returns true when a swing actually started. */
  startSwing() {
    if (this.swingCooldown > 0 || !this.alive) return false;
    this.swing = 0.28;
    this.swingCooldown = 0.42;
    return true;
  }

  /** Is the axe mid-swing right now (for the renderer's swing arc)? */
  isSwinging() {
    return this.swing > 0;
  }

  /** Take a hit from a wolf. Returns true when the player just died. */
  takeDamage(amount) {
    if (!this.alive) return false;
    this.hp = clamp(this.hp - amount, 0, this.maxHp);
    this.hurtFlash = 0.5;
    if (this.hp <= 0) {
      this.alive = false;
      return true;
    }
    return false;
  }

  /** Eat one berry: +25 hunger. Returns false when none are held. */
  eatBerry() {
    if (this.inv.berries <= 0 || !this.alive) return false;
    this.inv.berries -= 1;
    this.hunger = clamp(this.hunger + 25, 0, this.maxHunger);
    return true;
  }

  /** Eat one piece of wolf meat: +40 hunger, +6 health. */
  eatMeat() {
    if (this.inv.meat <= 0 || !this.alive) return false;
    this.inv.meat -= 1;
    this.hunger = clamp(this.hunger + 40, 0, this.maxHunger);
    this.hp = clamp(this.hp + 6, 0, this.maxHp);
    return true;
  }

  /** Add gathered goods to the pack. */
  collect(kind, amount) {
    this.inv[kind] = (this.inv[kind] ?? 0) + amount;
  }

  /** Spend resources; returns false when the pack is short. */
  spend(cost) {
    for (const [kind, amount] of Object.entries(cost)) {
      if ((this.inv[kind] ?? 0) < amount) return false;
    }
    for (const [kind, amount] of Object.entries(cost)) {
      this.inv[kind] -= amount;
    }
    return true;
  }

  /** Can the pack afford this cost? */
  canAfford(cost) {
    return Object.entries(cost).every(([kind, amount]) => (this.inv[kind] ?? 0) >= amount);
  }

  /** Distance from the castaway to a world point. */
  distanceTo(x, y) {
    return distance(this.x, this.y, x, y);
  }
}
