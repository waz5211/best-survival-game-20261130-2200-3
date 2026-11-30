// input.js — keyboard and mouse state for Cinderwild.
// The game reads this one object: which keys are held, where the mouse is in
// canvas pixels, and a queue of clicks (each consumed once by the game loop).

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set(); // currently held key codes, lower-cased
    this.mouseX = canvas.width / 2;
    this.mouseY = canvas.height / 2;
    this.mouseDown = false;
    this.clicks = []; // {x, y, button} waiting to be consumed
    this._pressed = new Set(); // keys pressed since the last consume

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) this._pressed.add(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDown = false;
    });
    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = (e.clientX - rect.left) * (canvas.width / rect.width);
      this.mouseY = (e.clientY - rect.top) * (canvas.height / rect.height);
    });
    canvas.addEventListener('mousedown', (e) => {
      this.mouseDown = true;
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (canvas.width / rect.width);
      const y = (e.clientY - rect.top) * (canvas.height / rect.height);
      this.clicks.push({ x, y, button: e.button });
    });
    window.addEventListener('mouseup', () => {
      this.mouseDown = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** True while the given key (e.key, lower-cased) is held. */
  held(key) {
    return this.keys.has(key.toLowerCase());
  }

  /** True only on the frame after the key went down. Consumed on read. */
  pressed(key) {
    const k = key.toLowerCase();
    if (this._pressed.has(k)) {
      this._pressed.delete(k);
      return true;
    }
    return false;
  }

  /** Movement vector from WASD / arrow keys, normalised. */
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.held('a') || this.held('arrowleft')) x -= 1;
    if (this.held('d') || this.held('arrowright')) x += 1;
    if (this.held('w') || this.held('arrowup')) y -= 1;
    if (this.held('s') || this.held('arrowdown')) y += 1;
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  }

  /** Take the oldest queued click, or null when there is none. */
  takeClick() {
    return this.clicks.shift() ?? null;
  }

  /** Drop queued clicks (used when leaving the play state). */
  clearClicks() {
    this.clicks.length = 0;
  }
}
