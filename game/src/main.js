// main.js — Cinderwild's bootstrap and game loop.
// Wires the world, the castaway, the wolves, the buildables, the input, the
// sound and the renderer together, and runs the title -> playing -> paused ->
// won / over state machine. Exposes a small read-only handle on window so a
// playtest driver can watch the game state (window.Cinderwild).

import { World } from './world.js';
import { Player, GATHER_RANGE, ATTACK_RANGE, ATTACK_DAMAGE } from './player.js';
import { WolfPack, WOLF_DAMAGE } from './creatures.js';
import { Build, BUILDINGS, BUILD_KEYS } from './build.js';
import { DayNightClock } from './clock.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { SoundBank } from './sound.js';
import { clamp, distance, angleTo } from './utils.js';

const VIEW_W = 1280;
const VIEW_H = 800;

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.input = new Input(canvas);
    this.renderer = new Renderer(canvas);
    this.sound = new SoundBank();
    this.state = 'title'; // title | playing | paused | over | won
    this.time = 0; // wall-clock seconds since load (drives animation)
    this.playTime = 0; // seconds spent playing
    this.particles = [];
    this.toasts = [];
    this.selectedBuild = null;
    this.stats = { gathered: 0, wolvesSlain: 0, eaten: 0 };
    this.rain = { active: false, drops: [], timer: 14, duration: 0 };
    this._nightToastDay = 0;
    this.reset();
  }

  reset() {
    this.world = new World();
    const spawn = this.world.spawnPoint();
    this.player = new Player(spawn.x, spawn.y);
    this.pack = new WolfPack();
    this.build = new Build();
    this.clock = new DayNightClock();
    this.camera = { x: spawn.x - VIEW_W / 2, y: spawn.y - VIEW_H / 2 };
    this.particles = [];
    this.toasts = [];
    this.selectedBuild = null;
    this.stats = { gathered: 0, wolvesSlain: 0, eaten: 0 };
    this.playTime = 0;
    this._nightToastDay = 0;
    this._clampCamera();
  }

  _clampCamera() {
    this.camera.x = clamp(this.camera.x, 0, this.world.size - VIEW_W);
    this.camera.y = clamp(this.camera.y, 0, this.world.size - VIEW_H);
  }

  toast(text, color) {
    this.toasts.push({ text, color: color ?? '#ffffff', life: 3.2 });
    if (this.toasts.length > 4) this.toasts.shift();
  }

  burst(x, y, color, count, speed = 90) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 30,
        life: 0.5 + Math.random() * 0.4,
        maxLife: 0.9,
        color,
        size: 3 + Math.random() * 4,
      });
    }
  }

  embers(x, y) {
    this.particles.push({
      x: x + (Math.random() - 0.5) * 16,
      y,
      vx: (Math.random() - 0.5) * 12,
      vy: -28 - Math.random() * 30,
      life: 0.7 + Math.random() * 0.6,
      maxLife: 1.3,
      color: Math.random() < 0.5 ? '#f28c1e' : '#ffd23e',
      size: 2 + Math.random() * 3,
    });
  }

  start() {
    this.reset();
    this.state = 'playing';
    this.sound.ensure();
    this.sound.click();
    this.toast('Gather wood and stone before dark — wolves hunt at night', '#ffd23e');
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.input.clearClicks();
    } else if (this.state === 'paused') {
      this.state = 'playing';
    }
  }

  // ---- actions ----

  /** Click handling while playing: build, gather or attack. */
  handleClick(click) {
    const p = this.player;
    const wx = this.camera.x + click.x;
    const wy = this.camera.y + click.y;
    p.aimAt(wx, wy);
    if (this.selectedBuild) {
      const kind = this.selectedBuild;
      const def = BUILDINGS[kind];
      const check = this.build.canPlace(kind, wx, wy, this.world, p);
      if (!p.canAfford(def.cost)) {
        this.toast(`Not enough for a ${def.name}`, '#e05252');
        this.sound.click();
        return;
      }
      if (!check.ok) {
        this.toast(check.reason, '#e05252');
        this.sound.click();
        return;
      }
      const placed = this.build.place(kind, wx, wy, this.world, p, this.time);
      if (placed) {
        this.sound.build();
        if (kind === 'campfire') {
          this.sound.fireLit();
          this.toast('Campfire lit — its light keeps wolves away', '#ffd23e');
        } else {
          this.toast('Wall raised', '#7ed957');
        }
        this.burst(wx, wy, '#c9a06a', 10, 60);
      }
      return;
    }
    // Attack first when a wolf is in range of the click.
    const wolf = this.pack.nearestTo(wx, wy, 70);
    if (wolf && p.distanceTo(wolf.x, wolf.y) < ATTACK_RANGE + 30) {
      this.attackWolf(wolf);
      return;
    }
    // Gather the node nearest the click, when it is in reach.
    const node = this.world.nodeAtPoint(wx, wy, 60, this.time);
    if (node && p.distanceTo(node.x, node.y) < GATHER_RANGE) {
      this.gatherNode(node);
      return;
    }
    // Otherwise swing the axe toward the click (a whiff, or a wolf nearby).
    const nearWolf = this.pack.nearestTo(p.x, p.y, ATTACK_RANGE);
    if (p.startSwing()) {
      this.sound.swing();
      if (nearWolf) this.attackWolf(nearWolf);
    }
  }

  gatherNode(node) {
    const p = this.player;
    if (p.gatherCooldown > 0) return;
    p.gatherCooldown = 0.35;
    p.startSwing();
    this.sound.chop();
    const got = this.world.spendNode(node, this.time);
    p.collect(got.kind, got.amount);
    this.stats.gathered += got.amount;
    const names = { wood: 'Wood', stone: 'Stone', berries: 'Berries' };
    this.burst(node.x, node.y - 10, node.kind === 'tree' ? '#57ab5a' : node.kind === 'rock' ? '#a9a9b0' : '#e05252', 8, 70);
    this.toast(`+${got.amount} ${names[got.kind]}`, '#ffffff');
    this.sound.pickup();
    if (node.kind === 'tree' && node.hits >= node.maxHits) this.toast('Tree felled', '#c9c4b2');
    if (node.kind === 'rock' && node.hits >= node.maxHits) this.toast('Rock mined out', '#c9c4b2');
  }

  attackWolf(wolf) {
    const p = this.player;
    if (!p.startSwing()) return;
    this.sound.swing();
    const died = wolf.takeDamage(ATTACK_DAMAGE);
    this.sound.wolfHit();
    this.burst(wolf.x, wolf.y - 6, '#e05252', 10, 110);
    if (died) {
      this.stats.wolvesSlain += 1;
      p.collect('meat', 2);
      this.sound.wolfDie();
      this.toast('Wolf slain! +2 Meat (press F to eat)', '#7ed957');
    }
  }

  gatherNearest() {
    const node = this.world.nearestNode(this.player.x, this.player.y, GATHER_RANGE, this.time);
    if (node) this.gatherNode(node);
  }

  // ---- per-frame update ----

  update(dt) {
    this.time += dt;
    for (const t of this.toasts) t.life -= dt;
    this.toasts = this.toasts.filter((t) => t.life > 0);
    for (const pt of this.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 60 * dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);

    // Rain comes and goes in showers.
    this.rain.timer -= dt;
    if (!this.rain.active && this.rain.timer <= 0) {
      this.rain.active = Math.random() < 0.5;
      this.rain.duration = 8 + Math.random() * 8;
      this.rain.timer = 12 + Math.random() * 20;
      if (this.rain.active) {
        this.rain.drops = Array.from({ length: 90 }, () => ({
          x: Math.random() * (VIEW_W + 100),
          y: Math.random() * VIEW_H,
        }));
      }
    }
    if (this.rain.active) {
      this.rain.duration -= dt;
      for (const d of this.rain.drops) {
        d.y += 520 * dt;
        d.x -= 60 * dt;
        if (d.y > VIEW_H) {
          d.y = -20;
          d.x = Math.random() * (VIEW_W + 100);
        }
      }
      if (this.rain.duration <= 0) this.rain.active = false;
    }

    if (this.state === 'paused') {
      // Resume with P, Escape or a click; stale clicks are dropped.
      const esc = this.input.pressed('escape');
      if (this.input.pressed('p') || esc || this.input.takeClick()) {
        this.togglePause();
      } else {
        this.input.clearClicks();
      }
      return;
    }
    if (this.state !== 'playing') return;
    this.playTime += dt;

    // Keyboard shortcuts.
    const esc = this.input.pressed('escape');
    if (this.input.pressed('p') || esc) {
      if (esc) this.selectedBuild = null;
      this.togglePause();
      return;
    }
    if (this.input.pressed('m')) {
      const muted = this.sound.toggleMute();
      this.toast(muted ? 'Sound muted' : 'Sound on');
    }
    if (this.input.pressed('q')) {
      if (this.player.eatBerry()) {
        this.stats.eaten += 1;
        this.sound.eat();
        this.toast('Ate berries (+25 hunger)', '#7ed957');
      } else {
        this.toast('No berries — pick some from the bushes', '#e05252');
      }
    }
    if (this.input.pressed('f')) {
      if (this.player.eatMeat()) {
        this.stats.eaten += 1;
        this.sound.eat();
        this.toast('Ate meat (+40 hunger, +6 health)', '#7ed957');
      } else {
        this.toast('No meat — slay a wolf for some', '#e05252');
      }
    }
    for (const [key, kind] of Object.entries(BUILD_KEYS)) {
      if (this.input.pressed(key)) {
        this.selectedBuild = this.selectedBuild === kind ? null : kind;
        this.sound.click();
        if (this.selectedBuild) {
          const def = BUILDINGS[kind];
          this.toast(`${def.name} selected — click to place. ${def.hint}`, '#ffd23e');
        }
      }
    }
    if (this.input.pressed('0')) this.selectedBuild = null;
    if (this.input.pressed('e')) this.gatherNearest();
    if (this.input.pressed(' ')) {
      const nearWolf = this.pack.nearestTo(this.player.x, this.player.y, ATTACK_RANGE);
      if (this.player.startSwing()) {
        this.sound.swing();
        if (nearWolf) this.attackWolf(nearWolf);
      }
    }

    // Mouse aim and clicks.
    const wx = this.camera.x + this.input.mouseX;
    const wy = this.camera.y + this.input.mouseY;
    this.player.aimAt(wx, wy);
    let click;
    while ((click = this.input.takeClick()) !== null) {
      this.sound.ensure();
      this.handleClick(click);
    }

    // World simulation.
    const event = this.clock.update(dt);
    if (event === 'dawn') {
      this.sound.dawn();
      if (this.clock.hasWon()) {
        this.state = 'won';
        this.sound.win();
        return;
      }
      this.toast(`Dawn of day ${this.clock.day} — ${this.clock.nightsLeft()} night${this.clock.nightsLeft() === 1 ? '' : 's'} to go`, '#ffd23e');
    }
    if (this.clock.isNight() && this._nightToastDay !== this.clock.day) {
      this._nightToastDay = this.clock.day;
      this.toast('Night falls — stay near your fire!', '#e05252');
    }
    this.player.update(dt, this.input.moveVector(), this.world, this.build, this.clock);
    const bites = this.pack.update(dt, this.player, this.world, this.build, this.clock);
    for (let i = 0; i < bites; i++) {
      if (this.player.takeDamage(WOLF_DAMAGE)) break;
      this.sound.hurt();
      this.toast('A wolf bites you! (-9 health)', '#e05252');
    }
    this.sound.fireCrackle(dt, this.build.nearFire(this.player.x, this.player.y, 260));
    for (const f of this.build.campfires) {
      if (Math.random() < dt * 14) this.embers(f.x, f.y - 8);
    }

    // Camera follows the castaway.
    const tx = clamp(this.player.x - VIEW_W / 2, 0, this.world.size - VIEW_W);
    const ty = clamp(this.player.y - VIEW_H / 2, 0, this.world.size - VIEW_H);
    this.camera.x += (tx - this.camera.x) * Math.min(1, dt * 5);
    this.camera.y += (ty - this.camera.y) * Math.min(1, dt * 5);
    this._clampCamera();

    if (!this.player.alive) {
      this.state = 'over';
      this.sound.lose();
    }
  }

  frame(now) {
    const dt = Math.min(0.05, (now - this._last) / 1000 || 0.016);
    this._last = now;
    // Title / end screens still take input.
    if (this.state === 'title') {
      this.time += dt;
      if (this.input.pressed('enter') || this.input.takeClick()) this.start();
    } else if (this.state === 'over' || this.state === 'won') {
      this.time += dt;
      if (this.input.pressed('r')) this.start();
      this.input.clearClicks();
    } else {
      this.update(dt);
    }
    this.renderer.draw(this);
  }

  run() {
    this._last = performance.now();
    const loop = (now) => {
      this.frame(now);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}

const canvas = document.getElementById('game');
const game = new Game(canvas);
window.Cinderwild = game; // playtest handle: state, player, clock, world, pack, build
game.run();
