// sound.js — tiny synthesised sound effects for Cinderwild.
// No audio files are shipped: every effect is an oscillator burst through the
// Web Audio API, created on the first player gesture (browsers require one).

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this._fireTimer = 0;
  }

  /** Create the audio context on a user gesture; safe to call any time. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.16;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.16;
    return this.muted;
  }

  _tone(freq, dur, type = 'sine', slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.9, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noise(dur, filterFreq, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.7, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
  }

  chop() {
    this._noise(0.09, 900);
    this._tone(190, 0.08, 'triangle', 90);
  }

  pickup() {
    this._tone(660, 0.09, 'sine', 990);
  }

  swing() {
    this._noise(0.12, 2400);
  }

  wolfHit() {
    this._tone(320, 0.12, 'sawtooth', 140);
  }

  wolfDie() {
    this._tone(220, 0.5, 'sawtooth', 55);
    this._noise(0.3, 500, 0.05);
  }

  hurt() {
    this._tone(140, 0.25, 'square', 70);
  }

  eat() {
    this._tone(520, 0.08, 'sine', 700);
    this._tone(780, 0.1, 'sine', 980, 0.09);
  }

  build() {
    this._tone(300, 0.1, 'triangle', 420);
    this._tone(420, 0.12, 'triangle', 560, 0.1);
  }

  fireLit() {
    this._noise(0.5, 700);
    this._tone(180, 0.4, 'sine', 320);
  }

  dawn() {
    this._tone(392, 0.25, 'sine');
    this._tone(523, 0.3, 'sine', null, 0.18);
    this._tone(659, 0.45, 'sine', null, 0.36);
  }

  win() {
    [523, 659, 784, 1047].forEach((f, i) => this._tone(f, 0.35, 'sine', null, i * 0.16));
  }

  lose() {
    [392, 330, 262, 196].forEach((f, i) => this._tone(f, 0.4, 'triangle', null, i * 0.2));
  }

  click() {
    this._tone(880, 0.05, 'sine');
  }

  /** A soft crackle while a campfire burns nearby (call each frame). */
  fireCrackle(dt, nearFire) {
    if (!this.ctx || this.muted || !nearFire) return;
    this._fireTimer -= dt;
    if (this._fireTimer <= 0) {
      this._fireTimer = 0.12 + Math.random() * 0.25;
      this._noise(0.05, 1400);
    }
  }
}
