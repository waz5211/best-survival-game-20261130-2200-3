// clock.js — the day/night cycle that drives Cinderwild's whole rhythm.
// Days are for gathering and building; nights are when the wolves come out.
// The clock owns the current day, the phase, and how dark the world is.

import { clamp } from './utils.js';

export const DAY_LENGTH = 90; // seconds of daylight per day
export const NIGHT_LENGTH = 60; // seconds of night per night
export const CYCLE_LENGTH = DAY_LENGTH + NIGHT_LENGTH;
export const NIGHTS_TO_WIN = 3; // survive this many nights, then dawn wins the game

export class DayNightClock {
  constructor() {
    this.day = 1;
    this.time = 0; // seconds into the current cycle (0..CYCLE_LENGTH)
    this.nightsSurvived = 0;
    this._wasNight = false;
  }

  /** Advance the clock by dt seconds. Returns 'dawn' when a night ends. */
  update(dt) {
    const wasNight = this.isNight();
    this.time += dt;
    if (this.time >= CYCLE_LENGTH) {
      this.time -= CYCLE_LENGTH;
      this.day += 1;
    }
    const nowNight = this.isNight();
    if (wasNight && !nowNight) {
      this.nightsSurvived += 1;
      this._wasNight = false;
      return 'dawn';
    }
    this._wasNight = nowNight;
    return null;
  }

  /** True while the sun is up. */
  isDay() {
    return this.time < DAY_LENGTH;
  }

  /** True while it is night. */
  isNight() {
    return !this.isDay();
  }

  /** 0..1 progress through the current phase (day or night). */
  phaseProgress() {
    if (this.isDay()) return this.time / DAY_LENGTH;
    return (this.time - DAY_LENGTH) / NIGHT_LENGTH;
  }

  /** 0 in full daylight, 1 in the dead of night. Smooth at both edges. */
  darkness() {
    if (this.isDay()) {
      const p = this.time / DAY_LENGTH;
      if (p < 0.82) return 0;
      return clamp((p - 0.82) / 0.18, 0, 1) * 0.55;
    }
    const p = (this.time - DAY_LENGTH) / NIGHT_LENGTH;
    if (p < 0.12) return 0.55 + (p / 0.12) * 0.45;
    if (p > 0.88) return 1 - ((p - 0.88) / 0.12) * 0.45;
    return 1;
  }

  /** Short label for the HUD, e.g. "Day 2" or "Night 2". */
  label() {
    return this.isDay() ? `Day ${this.day}` : `Night ${this.day}`;
  }

  /** How many nights remain before the win dawn. */
  nightsLeft() {
    return Math.max(0, NIGHTS_TO_WIN - this.nightsSurvived);
  }

  /** True once the player has survived the required nights and dawn breaks. */
  hasWon() {
    return this.nightsSurvived >= NIGHTS_TO_WIN && this.isDay();
  }

  /** Jump straight to the start of the coming night (used by the playtest driver). */
  skipToNight() {
    if (this.isDay()) this.time = DAY_LENGTH + 0.01;
  }
}
