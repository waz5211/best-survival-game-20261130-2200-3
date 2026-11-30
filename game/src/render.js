// render.js — every pixel of Cinderwild: the island, its creatures and fires,
// the day/night light, the rain and clouds, the HUD, and the title, pause,
// game-over and win screens. All art is drawn with canvas shapes; no images.

import { clamp, lerp } from './utils.js';
import { BUILDINGS } from './build.js';

const VIEW_W = 1280;
const VIEW_H = 800;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.lightCanvas = document.createElement('canvas');
    this.lightCanvas.width = VIEW_W;
    this.lightCanvas.height = VIEW_H;
    this.lightCtx = this.lightCanvas.getContext('2d');
    this.groundPattern = this._makeGroundPattern();
  }

  /** A 256px tile of mottled grass, repeated across the island. */
  _makeGroundPattern() {
    const tile = document.createElement('canvas');
    tile.width = 256;
    tile.height = 256;
    const c = tile.getContext('2d');
    c.fillStyle = '#69a24e';
    c.fillRect(0, 0, 256, 256);
    let seed = 4242;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 340; i++) {
      const g = 150 + Math.floor(rnd() * 40);
      c.fillStyle = `rgba(${58 + Math.floor(rnd() * 30)}, ${g}, ${52 + Math.floor(rnd() * 26)}, 0.5)`;
      const r = 2 + rnd() * 7;
      c.beginPath();
      c.arc(rnd() * 256, rnd() * 256, r, 0, Math.PI * 2);
      c.fill();
    }
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = 'rgba(46, 110, 52, 0.35)';
      c.lineWidth = 1.5;
      const x = rnd() * 256;
      const y = rnd() * 256;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 3, y - 8);
      c.moveTo(x + 5, y);
      c.lineTo(x + 8, y - 7);
      c.stroke();
    }
    return this.ctx.createPattern(tile, 'repeat');
  }

  draw(g) {
    const ctx = this.ctx;
    const cam = g.camera;
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    this._drawGround(ctx, cam, g);
    this._drawPonds(ctx, cam, g);
    this._drawDecor(ctx, cam, g);
    this._drawEntities(ctx, cam, g);
    this._drawParticles(ctx, g);
    ctx.restore();
    this._drawLighting(ctx, g);
    this._drawRain(ctx, g);
    this._drawClouds(ctx, cam, g);
    if (g.state === 'playing' || g.state === 'paused') this._drawHUD(ctx, g);
    if (g.state === 'title') this._drawTitle(ctx, g);
    if (g.state === 'paused') this._drawPaused(ctx);
    if (g.state === 'over') this._drawEnd(ctx, g, false);
    if (g.state === 'won') this._drawEnd(ctx, g, true);
    if (g.player.hurtFlash > 0 && g.state === 'playing') {
      ctx.fillStyle = `rgba(190, 30, 30, ${g.player.hurtFlash * 0.28})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  _inView(cam, x, y, pad = 80) {
    return x > cam.x - pad && x < cam.x + VIEW_W + pad && y > cam.y - pad && y < cam.y + VIEW_H + pad;
  }

  _drawGround(ctx, cam, g) {
    ctx.fillStyle = this.groundPattern;
    ctx.fillRect(cam.x - 4, cam.y - 4, VIEW_W + 8, VIEW_H + 8);
    // A soft darker rim where the island meets the sea.
    const grad = ctx.createRadialGradient(
      g.world.size / 2, g.world.size / 2, g.world.size * 0.32,
      g.world.size / 2, g.world.size / 2, g.world.size * 0.72,
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(20, 50, 70, 0.35)');
    ctx.fillStyle = grad;
    ctx.fillRect(cam.x - 4, cam.y - 4, VIEW_W + 8, VIEW_H + 8);
  }

  _drawPonds(ctx, cam, g) {
    for (const p of g.world.ponds) {
      if (!this._inView(cam, p.x, p.y, p.r + 20)) continue;
      ctx.fillStyle = '#3f7fb8';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.r, p.r * 0.78, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5b9bd4';
      ctx.beginPath();
      ctx.ellipse(p.x - p.r * 0.12, p.y - p.r * 0.1, p.r * 0.72, p.r * 0.55, 0.3, 0, Math.PI * 2);
      ctx.fill();
      // Shimmer arcs drifting with the clock.
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      const t = g.time * 0.7 + p.wobble;
      for (let i = 0; i < 3; i++) {
        const a = t * 0.3 + i * 2.1;
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * p.r * 0.3, p.y + Math.sin(a) * p.r * 0.2, 12 + i * 9, 0.4, 2.2);
        ctx.stroke();
      }
    }
  }

  _drawDecor(ctx, cam, g) {
    for (const tuft of g.world.grass) {
      if (!this._inView(cam, tuft.x, tuft.y, 20)) continue;
      ctx.strokeStyle = `rgba(52, 122, ${52 + tuft.hue}, 0.8)`;
      ctx.lineWidth = 1.6;
      const s = tuft.s;
      ctx.beginPath();
      ctx.moveTo(tuft.x, tuft.y);
      ctx.lineTo(tuft.x - 3 * s, tuft.y - 9 * s);
      ctx.moveTo(tuft.x + 2 * s, tuft.y);
      ctx.lineTo(tuft.x + 2 * s, tuft.y - 11 * s);
      ctx.moveTo(tuft.x + 5 * s, tuft.y);
      ctx.lineTo(tuft.x + 8 * s, tuft.y - 8 * s);
      ctx.stroke();
    }
    for (const f of g.world.flowers) {
      if (!this._inView(cam, f.x, f.y, 20)) continue;
      ctx.fillStyle = f.color;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(f.x + Math.cos(a) * 3.5, f.y + Math.sin(a) * 3.5, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath();
      ctx.arc(f.x, f.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Nodes, buildings, wolves and the player, painter-sorted by y. */
  _drawEntities(ctx, cam, g) {
    const items = [];
    for (const n of g.world.nodes) {
      if (n.hits >= n.maxHits) continue;
      if (n.kind === 'bush' && g.time < n.regrowAt) {
        items.push({ y: n.y, draw: () => this._drawBush(ctx, n, true) });
        continue;
      }
      items.push({ y: n.y, draw: () => this._drawNode(ctx, n, g.time) });
    }
    for (const f of g.build.campfires) items.push({ y: f.y, draw: () => this._drawCampfire(ctx, f, g.time) });
    for (const w of g.build.walls) items.push({ y: w.y, draw: () => this._drawWall(ctx, w) });
    for (const wolf of g.pack.living()) items.push({ y: wolf.y, draw: () => this._drawWolf(ctx, wolf, g) });
    items.push({ y: g.player.y, draw: () => this._drawPlayer(ctx, g) });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();

    // Build ghost: where the selected building would land.
    if (g.selectedBuild && g.state === 'playing') {
      const wx = cam.x + g.input.mouseX;
      const wy = cam.y + g.input.mouseY;
      const check = g.build.canPlace(g.selectedBuild, wx, wy, g.world, g.player);
      const def = BUILDINGS[g.selectedBuild];
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = check.ok ? '#7ed957' : '#e05252';
      ctx.beginPath();
      ctx.arc(wx, wy, def.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = check.ok ? '#dff5d0' : '#ffd9d9';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(check.ok ? def.name : check.reason, wx, wy - def.radius - 10);
    }
  }

  _drawNode(ctx, n, time) {
    if (n.kind === 'tree') {
      const sway = Math.sin(time * 1.1 + n.sway) * 2;
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(n.x - 5, n.y - 6, 10, 26);
      const pine = (n.x * 7 + n.y * 13) % 2 === 0;
      if (pine) {
        ctx.fillStyle = '#2f7a3d';
        for (let i = 0; i < 3; i++) {
          const w = 46 - i * 12;
          const y0 = n.y - 8 - i * 20;
          ctx.beginPath();
          ctx.moveTo(n.x + sway * (i + 1) * 0.4 - w / 2, y0);
          ctx.lineTo(n.x + sway * (i + 1) * 0.4, y0 - 26);
          ctx.lineTo(n.x + sway * (i + 1) * 0.4 + w / 2, y0);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        ctx.fillStyle = '#3f9148';
        ctx.beginPath();
        ctx.arc(n.x + sway, n.y - 26, 24, 0, Math.PI * 2);
        ctx.arc(n.x - 14 + sway, n.y - 14, 16, 0, Math.PI * 2);
        ctx.arc(n.x + 14 + sway, n.y - 14, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#57ab5a';
        ctx.beginPath();
        ctx.arc(n.x - 6 + sway, n.y - 32, 12, 0, Math.PI * 2);
        ctx.fill();
      }
      // Remaining hits show as small pips above the tree.
      if (n.hits > 0) {
        ctx.fillStyle = 'rgba(255, 220, 120, 0.95)';
        const left = n.maxHits - n.hits;
        for (let i = 0; i < left; i++) {
          ctx.beginPath();
          ctx.arc(n.x + (i - (left - 1) / 2) * 9, n.y - 66, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (n.kind === 'rock') {
      ctx.fillStyle = '#8d8d94';
      ctx.beginPath();
      ctx.moveTo(n.x - 22, n.y + 8);
      ctx.lineTo(n.x - 14, n.y - 16);
      ctx.lineTo(n.x + 4, n.y - 22);
      ctx.lineTo(n.x + 22, n.y - 6);
      ctx.lineTo(n.x + 16, n.y + 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a9a9b0';
      ctx.beginPath();
      ctx.moveTo(n.x - 14, n.y - 16);
      ctx.lineTo(n.x + 4, n.y - 22);
      ctx.lineTo(n.x + 10, n.y - 8);
      ctx.lineTo(n.x - 6, n.y - 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#6f6f76';
      const left = n.maxHits - n.hits;
      for (let i = 0; i < left; i++) {
        ctx.beginPath();
        ctx.arc(n.x + (i - (left - 1) / 2) * 9, n.y - 30, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      this._drawBush(ctx, n, false);
    }
  }

  _drawBush(ctx, n, regrowing) {
    ctx.fillStyle = regrowing ? '#4c7a44' : '#2e7d32';
    ctx.beginPath();
    ctx.arc(n.x - 9, n.y, 12, 0, Math.PI * 2);
    ctx.arc(n.x + 9, n.y, 12, 0, Math.PI * 2);
    ctx.arc(n.x, n.y - 9, 13, 0, Math.PI * 2);
    ctx.fill();
    if (!regrowing) {
      ctx.fillStyle = '#e05252';
      for (const [dx, dy] of [[-10, -4], [8, -10], [2, 2], [-2, -12]]) {
        ctx.beginPath();
        ctx.arc(n.x + dx, n.y + dy, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  _drawCampfire(ctx, f, time) {
    // Stone ring.
    ctx.fillStyle = '#8d8d94';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(f.x + Math.cos(a) * 22, f.y + Math.sin(a) * 18, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Crossed logs.
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(f.x - 12, f.y - 7);
    ctx.lineTo(f.x + 12, f.y + 7);
    ctx.moveTo(f.x + 12, f.y - 7);
    ctx.lineTo(f.x - 12, f.y + 7);
    ctx.stroke();
    // Flame, flickering with the clock.
    const fl = 1 + Math.sin(time * 9 + f.born) * 0.18 + Math.sin(time * 23) * 0.1;
    ctx.fillStyle = '#f28c1e';
    ctx.beginPath();
    ctx.moveTo(f.x - 13, f.y + 4);
    ctx.quadraticCurveTo(f.x - 10, f.y - 26 * fl, f.x, f.y - 34 * fl);
    ctx.quadraticCurveTo(f.x + 10, f.y - 26 * fl, f.x + 13, f.y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(f.x - 7, f.y + 4);
    ctx.quadraticCurveTo(f.x - 5, f.y - 14 * fl, f.x, f.y - 20 * fl);
    ctx.quadraticCurveTo(f.x + 5, f.y - 14 * fl, f.x + 7, f.y + 4);
    ctx.closePath();
    ctx.fill();
  }

  _drawWall(ctx, w) {
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(w.x - 26, w.y - 22, 52, 44);
    ctx.fillStyle = '#a9713f';
    ctx.fillRect(w.x - 26, w.y - 22, 52, 8);
    ctx.strokeStyle = '#5e3d20';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(w.x + i * 17, w.y - 22);
      ctx.lineTo(w.x + i * 17, w.y + 22);
      ctx.stroke();
    }
    ctx.fillStyle = '#5e3d20';
    ctx.beginPath();
    ctx.moveTo(w.x - 26, w.y - 22);
    ctx.lineTo(w.x, w.y - 30);
    ctx.lineTo(w.x + 26, w.y - 22);
    ctx.closePath();
    ctx.fill();
  }

  _drawWolf(ctx, wolf, g) {
    const bob = Math.sin(wolf.walkCycle) * 2;
    const dir = Math.cos(wolf.facing) >= 0 ? 1 : -1;
    ctx.save();
    ctx.translate(wolf.x, wolf.y + bob * 0.4);
    // Tail.
    ctx.strokeStyle = '#6e6e78';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-dir * 16, -2);
    ctx.lineTo(-dir * 26, -8 + Math.sin(g.time * 3 + wolf.walkCycle) * 3);
    ctx.stroke();
    // Body.
    ctx.fillStyle = wolf.hurtFlash > 0 ? '#d8d8de' : '#7d7d88';
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    // Legs.
    ctx.strokeStyle = '#5e5e68';
    ctx.lineWidth = 4;
    for (const [lx, ph] of [[-11, 0], [-4, Math.PI], [5, Math.PI], [12, 0]]) {
      ctx.beginPath();
      ctx.moveTo(lx, 6);
      ctx.lineTo(lx + Math.sin(wolf.walkCycle + ph) * 4, 14);
      ctx.stroke();
    }
    // Head.
    const hx = dir * 18;
    ctx.fillStyle = wolf.hurtFlash > 0 ? '#d8d8de' : '#8d8d98';
    ctx.beginPath();
    ctx.arc(hx, -6, 10, 0, Math.PI * 2);
    ctx.fill();
    // Ears.
    ctx.beginPath();
    ctx.moveTo(hx - 6, -13);
    ctx.lineTo(hx - 3, -21);
    ctx.lineTo(hx + 1, -13);
    ctx.moveTo(hx + 3, -13);
    ctx.lineTo(hx + 7, -21);
    ctx.lineTo(hx + 10, -13);
    ctx.fill();
    // Snout.
    ctx.fillStyle = '#6e6e78';
    ctx.beginPath();
    ctx.ellipse(hx + dir * 8, -4, 6, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Eyes glow at night.
    ctx.fillStyle = g.clock.isNight() ? '#ff5340' : '#2b2b33';
    ctx.beginPath();
    ctx.arc(hx + dir * 2, -8, 2, 0, Math.PI * 2);
    ctx.arc(hx + dir * 7, -8, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Health pips when hurt.
    if (wolf.hp < wolf.maxHp) {
      const w = 34;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(wolf.x - w / 2, wolf.y - 32, w, 5);
      ctx.fillStyle = '#e05252';
      ctx.fillRect(wolf.x - w / 2, wolf.y - 32, (w * wolf.hp) / wolf.maxHp, 5);
    }
  }

  _drawPlayer(ctx, g) {
    const p = g.player;
    const bob = p.moving ? Math.sin(p.walkCycle) * 2 : Math.sin(g.time * 2) * 1;
    ctx.save();
    ctx.translate(p.x, p.y + bob * 0.3);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 16 - bob * 0.3, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Legs.
    ctx.strokeStyle = '#3a3f4a';
    ctx.lineWidth = 5;
    for (const ph of [0, Math.PI]) {
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(Math.sin(p.walkCycle + ph) * 5, 15);
      ctx.stroke();
    }
    // Body (tunic).
    ctx.fillStyle = '#2e7d6b';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(-15, 4, 30, 5);
    // Head.
    ctx.fillStyle = '#f0c08c';
    ctx.beginPath();
    ctx.arc(0, -18, 10, 0, Math.PI * 2);
    ctx.fill();
    // Hair.
    ctx.fillStyle = '#5e3d20';
    ctx.beginPath();
    ctx.arc(0, -20, 10, Math.PI, Math.PI * 2);
    ctx.fill();
    // Facing nose.
    ctx.fillStyle = '#f0c08c';
    ctx.beginPath();
    ctx.arc(Math.cos(p.facing) * 10, -18 + Math.sin(p.facing) * 10, 3, 0, Math.PI * 2);
    ctx.fill();
    // Axe, swinging around the facing direction.
    const swingA = p.isSwinging() ? lerp(-1.1, 1.1, 1 - p.swing / 0.28) : 0.35;
    const axeA = p.facing + swingA;
    const ax = Math.cos(axeA) * 20;
    const ay = Math.sin(axeA) * 20;
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(ax, ay);
    ctx.stroke();
    ctx.fillStyle = '#b9bec8';
    ctx.beginPath();
    ctx.arc(ax + Math.cos(axeA) * 5, ay + Math.sin(axeA) * 5, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Hurt ring.
    if (p.hurtFlash > 0) {
      ctx.strokeStyle = `rgba(224, 82, 82, ${p.hurtFlash})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  _drawParticles(ctx, g) {
    for (const pt of g.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
  }

  /** Night darkening with holes of light around the player and the fires. */
  _drawLighting(ctx, g) {
    const dark = g.clock.darkness();
    if (dark <= 0.01) {
      // Dusk/dawn warmth even before true darkness.
      return;
    }
    const lc = this.lightCtx;
    lc.clearRect(0, 0, VIEW_W, VIEW_H);
    lc.globalCompositeOperation = 'source-over';
    lc.fillStyle = `rgba(7, 11, 38, ${dark * 0.78})`;
    lc.fillRect(0, 0, VIEW_W, VIEW_H);
    lc.globalCompositeOperation = 'destination-out';
    const cam = g.camera;
    const hole = (wx, wy, r, strength) => {
      const sx = wx - cam.x;
      const sy = wy - cam.y;
      const grad = lc.createRadialGradient(sx, sy, r * 0.15, sx, sy, r);
      grad.addColorStop(0, `rgba(0,0,0,${strength})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lc.fillStyle = grad;
      lc.beginPath();
      lc.arc(sx, sy, r, 0, Math.PI * 2);
      lc.fill();
    };
    hole(g.player.x, g.player.y, 240, 0.85);
    for (const f of g.build.campfires) {
      const flicker = 1 + Math.sin(g.time * 9 + f.born) * 0.08;
      hole(f.x, f.y, 235 * flicker, 0.95);
    }
    ctx.drawImage(this.lightCanvas, 0, 0);
    // Warm dusk tint while the light is changing.
    if (dark < 0.55) {
      ctx.fillStyle = `rgba(255, 140, 60, ${(0.55 - dark) * 0.12})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  _drawRain(ctx, g) {
    if (!g.rain.active) return;
    ctx.strokeStyle = 'rgba(180, 200, 230, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const d of g.rain.drops) {
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - 3, d.y + 14);
    }
    ctx.stroke();
  }

  _drawClouds(ctx, cam, g) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    for (const c of g.world.clouds) {
      const sx = ((c.x + g.time * c.speed) % (g.world.size + 400)) - 200;
      if (!this._inView(cam, sx, c.y, 160)) continue;
      const x = sx - cam.x;
      const y = c.y - cam.y;
      ctx.beginPath();
      ctx.ellipse(x, y, 90 * c.s, 26 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 50 * c.s, y + 8 * c.s, 60 * c.s, 20 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- HUD ----

  _bar(ctx, x, y, w, h, frac, fill, label, text) {
    ctx.fillStyle = 'rgba(10, 18, 12, 0.72)';
    this._roundRect(ctx, x - 6, y - 6, w + 12, h + 26, 8);
    ctx.fill();
    ctx.fillStyle = '#e8e4d8';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x, y - 8 + 12);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    this._roundRect(ctx, x, y + 8, w, h, 5);
    ctx.fill();
    ctx.fillStyle = fill;
    this._roundRect(ctx, x, y + 8, Math.max(0, w * clamp(frac, 0, 1)), h, 5);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(text, x + w, y + 8 + h - 2);
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  _drawHUD(ctx, g) {
    const p = g.player;
    // Health and hunger, top left.
    this._bar(ctx, 18, 26, 210, 14, p.hp / p.maxHp, p.hp > 30 ? '#4caf50' : '#e05252', 'HEALTH', `${Math.ceil(p.hp)}`);
    this._bar(ctx, 18, 72, 210, 14, p.hunger / p.maxHunger, '#e8912d', 'HUNGER', `${Math.ceil(p.hunger)}`);

    // Day / night dial, top centre.
    const cx = VIEW_W / 2;
    ctx.fillStyle = 'rgba(10, 18, 12, 0.72)';
    this._roundRect(ctx, cx - 130, 12, 260, 46, 10);
    ctx.fill();
    ctx.fillStyle = '#e8e4d8';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(g.clock.label(), cx, 32);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = '#c9c4b2';
    const goal = g.clock.nightsLeft() > 0
      ? `Survive ${g.clock.nightsLeft()} more night${g.clock.nightsLeft() === 1 ? '' : 's'}`
      : 'Hold on until dawn!';
    ctx.fillText(goal, cx, 50);
    // Phase progress arc.
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx + 108, 35, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = g.clock.isNight() ? '#9db4e8' : '#f2c14e';
    ctx.beginPath();
    ctx.arc(cx + 108, 35, 12, -Math.PI / 2, -Math.PI / 2 + g.clock.phaseProgress() * Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = g.clock.isNight() ? '#dfe8ff' : '#f2c14e';
    ctx.beginPath();
    ctx.arc(cx + 108, 35, 5, 0, Math.PI * 2);
    ctx.fill();

    // Objective and wolf count, top right.
    ctx.fillStyle = 'rgba(10, 18, 12, 0.72)';
    this._roundRect(ctx, VIEW_W - 228, 12, 210, 46, 10);
    ctx.fill();
    ctx.fillStyle = '#e8e4d8';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`Wolves near: ${g.pack.living().length}`, VIEW_W - 30, 32);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = '#c9c4b2';
    const built = g.build.counts();
    ctx.fillText(`Built: ${built.campfires} fires, ${built.walls} walls`, VIEW_W - 30, 50);

    // Hotbar: inventory, bottom centre.
    const slots = [
      { key: 'wood', label: 'Wood', color: '#8a5a33', count: p.inv.wood },
      { key: 'stone', label: 'Stone', color: '#9a9aa2', count: p.inv.stone },
      { key: 'berries', label: 'Berries', color: '#e05252', count: p.inv.berries },
      { key: 'meat', label: 'Meat', color: '#e89a8a', count: p.inv.meat },
    ];
    const bw = 74;
    const bh = 52;
    const bx0 = (VIEW_W - slots.length * (bw + 8)) / 2;
    const by = VIEW_H - bh - 14;
    slots.forEach((s, i) => {
      const x = bx0 + i * (bw + 8);
      ctx.fillStyle = 'rgba(10, 18, 12, 0.72)';
      this._roundRect(ctx, x, by, bw, bh, 8);
      ctx.fill();
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(x + 16, by + 16, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(String(s.count), x + 30, by + 21);
      ctx.fillStyle = '#c9c4b2';
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText(s.label, x + 8, by + 42);
    });

    // Build bar, bottom left.
    const builds = [
      { key: '1', kind: 'campfire', text: 'Campfire · 5 wood, 3 stone' },
      { key: '2', kind: 'wall', text: 'Wall · 4 wood' },
    ];
    let byy = VIEW_H - 92;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    for (const b of builds) {
      const def = BUILDINGS[b.kind];
      const afford = p.canAfford(def.cost);
      const selected = g.selectedBuild === b.kind;
      ctx.fillStyle = selected ? 'rgba(126, 217, 87, 0.35)' : 'rgba(10, 18, 12, 0.72)';
      this._roundRect(ctx, 18, byy - 16, 218, 24, 7);
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = '#7ed957';
        ctx.lineWidth = 2;
        this._roundRect(ctx, 18, byy - 16, 218, 24, 7);
        ctx.stroke();
      }
      ctx.fillStyle = afford ? '#ffffff' : '#9a9a92';
      ctx.fillText(`[${b.key}] ${b.text}`, 28, byy + 1);
      byy += 28;
    }
    ctx.fillStyle = '#e8e4d8';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('Q eat berries · F eat meat · P pause · M mute', 18, VIEW_H - 118);

    // Toasts, centre top under the dial.
    ctx.textAlign = 'center';
    let ty = 78;
    for (const t of g.toasts) {
      ctx.globalAlpha = clamp(t.life / 1.2, 0, 1);
      ctx.fillStyle = 'rgba(10, 18, 12, 0.75)';
      const w = ctx.measureText(t.text).width + 24;
      this._roundRect(ctx, cx - w / 2, ty, w, 26, 8);
      ctx.fill();
      ctx.fillStyle = t.color ?? '#ffffff';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText(t.text, cx, ty + 18);
      ty += 32;
    }
    ctx.globalAlpha = 1;
  }

  _drawTitle(ctx, g) {
    ctx.fillStyle = 'rgba(8, 16, 10, 0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 74px system-ui, sans-serif';
    ctx.fillText('CINDERWILD', VIEW_W / 2, 190);
    ctx.fillStyle = '#e8e4d8';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText('A castaway survival game — gather, build, and outlast the nights', VIEW_W / 2, 232);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#c9c4b2';
    const lines = [
      'You wake on a wild island with nothing but an axe. Chop trees, mine stone,',
      'pick berries — and raise a campfire before dark. Wolves hunt at night.',
      'Survive 3 nights to win. If your health reaches zero, the wilds claim you.',
      '',
      'Move: WASD / arrows      Gather & attack: click or E / Space',
      'Build: 1 campfire · 2 wall — click to place      Eat: Q berries · F meat',
      'Pause: P      Mute: M',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 300 + i * 26));
    const pulse = 0.65 + Math.sin(g.time * 3) * 0.35;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Click or press Enter to begin', VIEW_W / 2, 560);
    ctx.globalAlpha = 1;
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#9a9a92';
    ctx.fillText('An original game built for the make.fun best-survival-game bounty.', VIEW_W / 2, 620);
  }

  _drawPaused(ctx) {
    ctx.fillStyle = 'rgba(8, 16, 10, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = '#c9c4b2';
    ctx.fillText('Press P or click to keep surviving', VIEW_W / 2, VIEW_H / 2 + 30);
  }

  _drawEnd(ctx, g, won) {
    ctx.fillStyle = won ? 'rgba(10, 30, 16, 0.72)' : 'rgba(24, 8, 8, 0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? '#7ed957' : '#e05252';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText(won ? 'YOU SURVIVED THE WILDS' : 'THE WILDS CLAIM YOU', VIEW_W / 2, 250);
    ctx.fillStyle = '#e8e4d8';
    ctx.font = '20px system-ui, sans-serif';
    const s = g.stats;
    ctx.fillText(
      won
        ? `Dawn breaks on day ${g.clock.day} — three nights outlasted.`
        : `You fell on ${g.clock.label()}, after ${g.clock.nightsSurvived} night${g.clock.nightsSurvived === 1 ? '' : 's'} survived.`,
      VIEW_W / 2,
      300,
    );
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#c9c4b2';
    const built = g.build.counts();
    const lines = [
      `Gathered: ${s.gathered} resources · Wolves slain: ${s.wolvesSlain} · Built: ${built.campfires} campfires, ${built.walls} walls`,
      `Berries eaten: ${s.eaten} · Time survived: ${Math.floor(g.time / 60)}m ${Math.floor(g.time % 60)}s`,
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 350 + i * 28));
    const pulse = 0.65 + Math.sin(g.time * 3) * 0.35;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Press R to play again', VIEW_W / 2, 460);
    ctx.globalAlpha = 1;
  }
}
