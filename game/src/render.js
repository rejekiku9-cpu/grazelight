// Renderer — every pixel of GRAZELIGHT, drawn from the world state.
// No image assets: gradients, paths and the canvas text API only.

import { VIEW, PALETTE, SHARD, MOTE, MULT, DIRECTOR, GLIDER, SHIMMER } from './config.js';
import { SCREEN_TITLE, SCREEN_OVER } from './world.js';

const TAU = Math.PI * 2;
const MONO = 'ui-monospace, "SF Mono", "Roboto Mono", Menlo, Consolas, monospace';

function pad6(n) {
  return String(Math.max(0, Math.floor(n))).padStart(6, '0');
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.stars = [];
    this.rings = [];
    this.motesSeed = 0;
    const rng = (() => {
      let a = 0x51ed270b;
      return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    })();
    for (let i = 0; i < SHIMMER.stars; i++) {
      this.stars.push({
        x: rng() * VIEW.w,
        y: rng() * VIEW.h,
        z: 0.25 + rng() * 0.75,
        r: 0.5 + rng() * 1.5,
        phase: rng() * TAU,
        warm: rng() < 0.12,
      });
    }
  }

  frame(game) {
    const ctx = this.ctx;
    const world = game.world;
    const screen = game.screen;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, VIEW.w, VIEW.h);
    this.backdrop(game.clock, world, screen);

    if (screen === SCREEN_TITLE) {
      this.title(game);
      this.vignette();
      return;
    }
    if (!world) return;

    ctx.save();
    if (world.shake > 0) {
      const s = world.shake * world.shake * 9;
      ctx.translate((Math.random() * 2 - 1) * s, (Math.random() * 2 - 1) * s);
    }
    this.markers(world);
    this.motes(world, game.clock);
    this.shards(world, game.clock);
    this.particles(world);
    this.glider(world, game.clock);
    this.texts(world);
    ctx.restore();

    this.hud(world, game);
    this.banner(world, game.clock);
    this.eventFeed(world);

    if (screen === SCREEN_OVER) this.over(game);
    this.vignette();
    if (world.flash > 0) {
      ctx.fillStyle = `rgba(255, 54, 74, ${world.flash * 0.34})`;
      ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    }
  }

  // ------------------------------------------------------------ backdrop

  backdrop(t, world, screen) {
    const ctx = this.ctx;
    const g = ctx.createLinearGradient(0, 0, VIEW.w * 0.35, VIEW.h);
    g.addColorStop(0, PALETTE.space0);
    g.addColorStop(0.5, PALETTE.space1);
    g.addColorStop(1, PALETTE.space0);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);

    const pulse = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, 20, VIEW.w / 2, VIEW.h / 2, 560);
    pulse.addColorStop(0, 'rgba(28, 96, 116, 0.20)');
    pulse.addColorStop(0.55, 'rgba(12, 46, 72, 0.10)');
    pulse.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = pulse;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);

    // parallax starfield
    const gx = world ? world.glider.x : VIEW.w / 2;
    const gy = world ? world.glider.y : VIEW.h / 2;
    const ox = (gx - VIEW.w / 2) * 0.02;
    const oy = (gy - VIEW.h / 2) * 0.02;
    for (const s of this.stars) {
      const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * (0.5 + s.z) + s.phase));
      const x = (s.x + ox * s.z + VIEW.w) % VIEW.w;
      const y = (s.y + oy * s.z + VIEW.h) % VIEW.h;
      ctx.fillStyle = s.warm
        ? `rgba(255, 205, 150, ${0.16 * tw * s.z})`
        : `rgba(180, 238, 255, ${0.24 * tw * s.z})`;
      ctx.beginPath();
      ctx.arc(x, y, s.r * s.z, 0, TAU);
      ctx.fill();
    }

    // faint concentric ring grid
    ctx.save();
    ctx.strokeStyle = PALETTE.grid;
    ctx.lineWidth = 1;
    const cx = VIEW.w / 2;
    const cy = VIEW.h / 2;
    for (let i = 1; i <= SHIMMER.gridRings; i++) {
      const r = i * 68 + ((t * 5) % 68);
      ctx.globalAlpha = 0.55 - i * 0.032;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.22;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.21;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 90, cy + Math.sin(a) * 90);
      ctx.lineTo(cx + Math.cos(a) * 860, cy + Math.sin(a) * 860);
      ctx.stroke();
    }
    ctx.restore();
  }

  vignette() {
    const ctx = this.ctx;
    const v = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.34, VIEW.w / 2, VIEW.h / 2, VIEW.w * 0.72);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0, 0, 0, 0.62)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }

  // ------------------------------------------------------------ world pieces

  markers(world) {
    const ctx = this.ctx;
    for (const m of world.director.markers) {
      const p = m.progress;
      const scale = m.scale;
      const r = 8 + m.radius * scale;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.globalAlpha = 0.25 + 0.55 * p;
      ctx.strokeStyle = m.color;
      ctx.lineWidth = 2 + p;
      ctx.shadowColor = m.color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.5 + 0.4 * p;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1.5, r * 0.28), 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.62 * p;
      ctx.beginPath();
      ctx.moveTo(-r - 5, 0);
      ctx.lineTo(-r + 3, 0);
      ctx.moveTo(r - 3, 0);
      ctx.lineTo(r + 5, 0);
      ctx.moveTo(0, -r - 5);
      ctx.lineTo(0, -r + 3);
      ctx.moveTo(0, r - 3);
      ctx.lineTo(0, r + 5);
      ctx.stroke();
      ctx.restore();
    }
  }

  shards(world, t) {
    const ctx = this.ctx;
    for (const s of world.shards) {
      const scale = s.scale;
      if (scale <= 0.01) continue;
      const long = SHARD.radius * 1.75 * scale;
      const wide = SHARD.radius * 0.72 * scale;
      const spike = s.kind === 'spike';
      const weave = s.kind === 'weave';

      // A short smear behind each shard makes its travel direction readable.
      ctx.save();
      ctx.globalAlpha = 0.22 * scale;
      ctx.strokeStyle = spike ? 'rgba(255, 122, 30, 0.8)' : 'rgba(255, 176, 65, 0.55)';
      ctx.lineWidth = spike ? 5 : 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 0.085, s.y - s.vy * 0.085);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.spin);
      ctx.shadowColor = spike ? '#ff8a1e' : PALETTE.amber;
      ctx.shadowBlur = spike ? 22 : 15;

      ctx.beginPath();
      ctx.moveTo(long * (spike ? 1.35 : 1), 0);
      ctx.lineTo(0, wide);
      ctx.lineTo(-long * 0.7, 0);
      ctx.lineTo(0, -wide);
      ctx.closePath();
      const fill = ctx.createLinearGradient(-long, 0, long, 0);
      fill.addColorStop(0, 'rgba(150, 58, 10, 0.92)');
      fill.addColorStop(0.45, spike ? 'rgba(255, 122, 30, 0.98)' : 'rgba(240, 150, 52, 0.96)');
      fill.addColorStop(1, 'rgba(255, 214, 150, 0.95)');
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = weave ? '#ffd58a' : 'rgba(255, 236, 200, 0.9)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // bright core
      ctx.shadowBlur = 10;
      ctx.fillStyle = PALETTE.shardCore;
      ctx.beginPath();
      ctx.moveTo(long * 0.42, 0);
      ctx.lineTo(0, wide * 0.3);
      ctx.lineTo(-long * 0.22, 0);
      ctx.lineTo(0, -wide * 0.3);
      ctx.closePath();
      ctx.fill();

      if (s.flash > 0) {
        ctx.globalAlpha = s.flash * 0.8;
        ctx.strokeStyle = PALETTE.graze;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, long * 1.5, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  motes(world, t) {
    const ctx = this.ctx;
    for (const m of world.motes) {
      const a = m.alpha;
      if (a <= 0.02) continue;
      const pulse = 1 + Math.sin(t * 3.1 + m.phase) * MOTE.pulse * 0.18;
      const r = MOTE.radius * pulse;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.shadowColor = PALETTE.mint;
      ctx.shadowBlur = 18;
      const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, r * 2.6);
      g.addColorStop(0, 'rgba(210, 255, 231, 0.95)');
      g.addColorStop(0.35, 'rgba(116, 255, 180, 0.55)');
      g.addColorStop(1, 'rgba(116, 255, 180, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(m.x, m.y, r * 2.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = PALETTE.mintSoft;
      ctx.beginPath();
      ctx.arc(m.x, m.y, r * 0.55, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = `rgba(116, 255, 180, ${0.5 * a})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(m.x, m.y, r * 1.55, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  particles(world) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of world.particles) {
      const a = p.alpha;
      if (a <= 0.02) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.4, p.size * a), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  glider(world, t) {
    const ctx = this.ctx;
    const g = world.glider;
    if (!g.alive) return;

    // dash / motion trail
    if (g.trail.length > 1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < g.trail.length; i++) {
        const p = g.trail[i];
        const k = i / g.trail.length;
        const a = Math.max(0, p.a);
        ctx.globalAlpha = a * (p.hot ? 0.85 : 0.25) * k;
        ctx.fillStyle = p.hot ? '#ffffff' : PALETTE.cyanSoft;
        ctx.beginPath();
        ctx.arc(p.x, p.y, (p.hot ? 9 : 4.5) * k + 1, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    const blink = g.invuln > 0 ? 0.4 + 0.6 * Math.abs(Math.sin(g.blink * 18)) : 1;
    const dashing = g.dashing;

    // A soft halo keeps the ship findable over a busy shard field.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = blink;
    const auraR = dashing ? 44 : 30;
    const aura = ctx.createRadialGradient(g.x, g.y, 2, g.x, g.y, auraR);
    aura.addColorStop(0, 'rgba(90, 243, 255, 0.20)');
    aura.addColorStop(0.55, 'rgba(90, 243, 255, 0.06)');
    aura.addColorStop(1, 'rgba(90, 243, 255, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(g.x, g.y, auraR, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.facing);
    ctx.globalAlpha = blink;

    ctx.shadowColor = dashing ? '#ffffff' : PALETTE.cyan;
    ctx.shadowBlur = dashing ? 34 : 22;

    // outer diamond
    ctx.beginPath();
    ctx.moveTo(26, 0);
    ctx.lineTo(-2, 11);
    ctx.lineTo(-15, 0);
    ctx.lineTo(-2, -11);
    ctx.closePath();
    const body = ctx.createLinearGradient(-16, 0, 27, 0);
    body.addColorStop(0, 'rgba(20, 96, 122, 0.9)');
    body.addColorStop(0.5, dashing ? '#d8ffff' : '#57eafc');
    body.addColorStop(1, '#ffffff');
    ctx.fillStyle = body;
    ctx.fill();
    ctx.strokeStyle = dashing ? '#ffffff' : PALETTE.cyanSoft;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // wing accents
    ctx.beginPath();
    ctx.moveTo(-2, 11);
    ctx.lineTo(-11, 18);
    ctx.moveTo(-2, -11);
    ctx.lineTo(-11, -18);
    ctx.strokeStyle = `rgba(108, 240, 255, ${dashing ? 0.95 : 0.55})`;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    // white core dot
    ctx.save();
    ctx.globalAlpha = blink;
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(g.x, g.y, 3.1, 0, TAU);
    ctx.fill();
    ctx.restore();

    // dash cooldown ring around the ship
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.globalAlpha = blink;
    const ready = g.dashReady;
    ctx.strokeStyle = ready ? 'rgba(90, 243, 255, 0.28)' : 'rgba(90, 243, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = ready ? PALETTE.cyan : 'rgba(150, 210, 230, 0.8)';
    ctx.lineWidth = 2.4;
    ctx.shadowColor = PALETTE.cyan;
    ctx.shadowBlur = ready ? 10 : 0;
    ctx.beginPath();
    if (g.dashing) {
      ctx.arc(0, 0, 21, -Math.PI / 2, -Math.PI / 2 + TAU);
    } else {
      const charge = g.dashCharge;
      ctx.arc(0, 0, 21, -Math.PI / 2, -Math.PI / 2 + TAU * charge);
    }
    ctx.stroke();
    if (ready) {
      ctx.globalAlpha = 0.25 + 0.2 * Math.sin(t * 6);
      ctx.strokeStyle = PALETTE.cyanSoft;
      ctx.beginPath();
      ctx.arc(0, 0, 24.5, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  texts(world) {
    const ctx = this.ctx;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const tx of world.texts) {
      const a = Math.min(1, (1 - tx.t / tx.dur) * 1.6);
      ctx.globalAlpha = Math.max(0, a);
      ctx.font = `600 ${tx.size}px ${MONO}`;
      ctx.fillStyle = tx.color;
      ctx.shadowColor = tx.color;
      ctx.shadowBlur = 8;
      ctx.fillText(tx.text, tx.x, tx.y);
    }
    ctx.restore();
  }

  // ------------------------------------------------------------ hud

  hud(world, game) {
    const ctx = this.ctx;
    const g = world.glider;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';

    // score
    ctx.font = `700 42px ${MONO}`;
    ctx.fillStyle = PALETTE.cyan;
    ctx.shadowColor = PALETTE.cyan;
    ctx.shadowBlur = 20;
    ctx.fillText(pad6(world.score), VIEW.w / 2, 58);
    ctx.shadowBlur = 0;
    ctx.font = `600 10px ${MONO}`;
    ctx.fillStyle = 'rgba(182, 253, 255, 0.65)';
    ctx.fillText('S C O R E', VIEW.w / 2, 26);

    // multiplier
    ctx.font = `700 25px ${MONO}`;
    ctx.fillStyle = world.mult >= MULT.max - 0.05 ? PALETTE.mintSoft : PALETTE.cyanSoft;
    ctx.shadowColor = PALETTE.cyan;
    ctx.shadowBlur = 10;
    ctx.fillText(`×${world.mult.toFixed(1)}`, VIEW.w / 2, 96);
    ctx.shadowBlur = 0;

    const barW = 248;
    const barX = VIEW.w / 2 - barW / 2;
    const barY = 106;
    ctx.fillStyle = 'rgba(90, 243, 255, 0.13)';
    ctx.fillRect(barX, barY, barW, 5);
    const frac = (world.mult - MULT.min) / (MULT.max - MULT.min);
    const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    grad.addColorStop(0, PALETTE.cyanDeep);
    grad.addColorStop(0.5, PALETTE.cyan);
    grad.addColorStop(1, PALETTE.mint);
    ctx.fillStyle = grad;
    const fillW = barW * Math.max(0, Math.min(1, frac));
    ctx.fillRect(barX, barY, fillW, 5);
    if (fillW > 2) {
      ctx.fillStyle = PALETTE.mintSoft;
      ctx.shadowColor = PALETTE.mint;
      ctx.shadowBlur = 8;
      ctx.fillRect(barX + fillW - 2, barY - 1.5, 3, 8);
      ctx.shadowBlur = 0;
    }
    if (world.grazeStreak > 1) {
      ctx.font = `600 10px ${MONO}`;
      ctx.fillStyle = 'rgba(73, 255, 212, 0.72)';
      ctx.fillText(`GRAZE STREAK ${world.grazeStreak}`, VIEW.w / 2, 128);
    }

    // wave, top-left
    ctx.textAlign = 'left';
    ctx.font = `700 21px ${MONO}`;
    ctx.fillStyle = world.director.surge ? PALETTE.amber : PALETTE.cyanSoft;
    ctx.shadowColor = world.director.surge ? PALETTE.amber : PALETTE.cyan;
    ctx.shadowBlur = 10;
    ctx.fillText(`WAVE ${world.wave}`, 36, 46);
    ctx.shadowBlur = 0;
    ctx.font = `600 11px ${MONO}`;
    ctx.fillStyle = 'rgba(159, 196, 219, 0.72)';
    ctx.fillText(`next in ${Math.ceil(world.waveRemaining)}s`, 36, 66);

    // hull, top-right
    ctx.textAlign = 'right';
    ctx.font = `600 10px ${MONO}`;
    ctx.fillStyle = 'rgba(159, 196, 219, 0.72)';
    ctx.fillText('H U L L', VIEW.w - 36, 34);
    for (let i = 0; i < 3; i++) {
      const x = VIEW.w - 52 - i * 30;
      this.heart(x, 56, 10, i < world.lives);
    }

    // dash label, bottom-right
    const cr = Math.max(0, g.cooldown);
    ctx.textAlign = 'right';
    ctx.font = `700 15px ${MONO}`;
    ctx.fillStyle = g.dashReady ? PALETTE.cyan : 'rgba(125, 158, 182, 0.9)';
    ctx.shadowColor = PALETTE.cyan;
    ctx.shadowBlur = g.dashReady ? 12 : 0;
    ctx.fillText(g.dashing ? 'DASHING' : g.dashReady ? 'DASH READY' : `DASH ${cr.toFixed(1)}s`, VIEW.w - 36, VIEW.h - 34);
    ctx.shadowBlur = 0;
    ctx.font = `600 10px ${MONO}`;
    ctx.fillStyle = 'rgba(159, 196, 219, 0.55)';
    ctx.fillText('CLICK / SPACE', VIEW.w - 36, VIEW.h - 18);
    ctx.restore();
  }

  heart(x, y, size, filled) {
    const ctx = this.ctx;
    const s = size;
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.72);
    ctx.bezierCurveTo(x - s * 1.25, y, x - s * 0.6, y - s * 0.85, x, y - s * 0.22);
    ctx.bezierCurveTo(x + s * 0.6, y - s * 0.85, x + s * 1.25, y, x, y + s * 0.72);
    ctx.closePath();
    if (filled) {
      ctx.fillStyle = PALETTE.red;
      ctx.shadowColor = PALETTE.red;
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 220, 220, 0.65)';
      ctx.beginPath();
      ctx.arc(x - s * 0.34, y - s * 0.18, s * 0.2, 0, TAU);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(255, 78, 96, 0.34)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  banner(world, t) {
    if (!world.banner) return;
    const b = world.banner;
    const p = b.t / b.dur;
    const inT = Math.min(1, b.t / 0.22);
    const outT = Math.min(1, (b.dur - b.t) / 0.45);
    const alpha = Math.min(inT, outT);
    const scale = 1.08 - 0.08 * Math.min(1, b.t / 0.4);
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.translate(VIEW.w / 2, VIEW.h * 0.36);
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 62px ${MONO}`;
    ctx.fillStyle = b.surge ? PALETTE.amber : PALETTE.cyanSoft;
    ctx.shadowColor = b.surge ? PALETTE.amber : PALETTE.cyan;
    ctx.shadowBlur = 30;
    ctx.fillText(b.text, 0, 0);
    ctx.shadowBlur = 0;
    ctx.font = `600 13px ${MONO}`;
    ctx.fillStyle = b.surge ? 'rgba(255, 176, 65, 0.8)' : 'rgba(182, 253, 255, 0.6)';
    ctx.fillText(b.sub.toUpperCase(), 0, 46);
    const lineW = 260 * Math.min(1, b.t / 0.35);
    ctx.strokeStyle = b.surge ? 'rgba(255, 176, 65, 0.5)' : 'rgba(90, 243, 255, 0.42)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-lineW / 2, 26);
    ctx.lineTo(lineW / 2, 26);
    ctx.stroke();
    ctx.restore();
  }

  eventFeed(world) {
    const ctx = this.ctx;
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `600 12px ${MONO}`;
    for (let i = 0; i < world.feed.length; i++) {
      const f = world.feed[i];
      const a = Math.min(1, (1 - f.t / f.dur) * 2.2) * Math.min(1, f.t / 0.12 + 0.2);
      if (a <= 0) continue;
      const y = VIEW.h - 156 + i * 21;
      ctx.globalAlpha = Math.max(0, a) * 0.9;
      ctx.fillStyle = f.color;
      ctx.fillText(`› ${f.text}`, 36, y);
    }
    ctx.restore();
  }

  // ------------------------------------------------------------ screens

  title(game) {
    const ctx = this.ctx;
    const t = game.clock;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // halo ring behind the wordmark
    ctx.strokeStyle = 'rgba(90, 243, 255, 0.10)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(VIEW.w / 2, VIEW.h * 0.36, 210 + i * 42 + Math.sin(t * 0.7 + i) * 6, 0, TAU);
      ctx.stroke();
    }

    const y = VIEW.h * 0.34;
    ctx.font = `700 92px ${MONO}`;
    ctx.fillStyle = PALETTE.cyanSoft;
    ctx.shadowColor = PALETTE.cyan;
    ctx.shadowBlur = 40;
    ctx.fillText('GRAZELIGHT', VIEW.w / 2, y);
    ctx.shadowBlur = 0;

    // inner bright pass
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 92px ${MONO}`;
    ctx.fillText('GRAZELIGHT', VIEW.w / 2, y - 1);
    ctx.globalAlpha = 1;

    ctx.font = `600 16px ${MONO}`;
    ctx.fillStyle = 'rgba(223, 246, 255, 0.78)';
    ctx.fillText('collect motes — graze shards to charge the multiplier — dash through everything', VIEW.w / 2, y + 66);

    ctx.font = `600 12px ${MONO}`;
    ctx.fillStyle = 'rgba(159, 196, 219, 0.6)';
    ctx.fillText('MOUSE steers · CLICK / SPACE dashes · M mute', VIEW.w / 2, VIEW.h - 62);

    const blink = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.4));
    ctx.globalAlpha = blink;
    ctx.font = `700 20px ${MONO}`;
    ctx.fillStyle = PALETTE.cyan;
    ctx.shadowColor = PALETTE.cyan;
    ctx.shadowBlur = 18;
    ctx.fillText('PRESS SPACE OR CLICK TO LAUNCH', VIEW.w / 2, VIEW.h * 0.63);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;

    ctx.font = `600 14px ${MONO}`;
    ctx.fillStyle = 'rgba(223, 246, 255, 0.5)';
    ctx.fillText(game.best > 0 ? `BEST ${pad6(game.best)}` : 'NO RECORD YET', VIEW.w / 2, VIEW.h * 0.76);

    // decorative glider drifting above the prompt
    this.titleGlider(VIEW.w / 2, VIEW.h * 0.49, t);
    ctx.restore();
  }

  titleGlider(x, y, t) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y + Math.sin(t * 1.4) * 4);
    ctx.rotate(Math.sin(t * 0.8) * 0.12);
    ctx.shadowColor = PALETTE.cyan;
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-2, 9);
    ctx.lineTo(-12, 0);
    ctx.lineTo(-2, -9);
    ctx.closePath();
    ctx.fillStyle = PALETTE.cyan;
    ctx.fill();
    ctx.strokeStyle = PALETTE.cyanSoft;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(0, 0, 2.6, 0, TAU);
    ctx.fill();
    ctx.restore();

    // orbiting motes
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const a = t * 0.8 + (i / 3) * TAU;
      const r = 46 + i * 12;
      const mx = x + Math.cos(a) * r;
      const my = y + Math.sin(a) * r * 0.5;
      ctx.fillStyle = PALETTE.mint;
      ctx.shadowColor = PALETTE.mint;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(mx, my, 2.4, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  over(game) {
    const ctx = this.ctx;
    const world = game.world;
    const t = game.clock;
    ctx.save();
    ctx.fillStyle = 'rgba(3, 5, 12, 0.62)';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = `700 64px ${MONO}`;
    ctx.fillStyle = PALETTE.red;
    ctx.shadowColor = PALETTE.red;
    ctx.shadowBlur = 34;
    ctx.fillText('GAME OVER', VIEW.w / 2, 208);
    ctx.shadowBlur = 0;

    ctx.strokeStyle = 'rgba(255, 78, 96, 0.38)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(VIEW.w / 2 - 150, 250);
    ctx.lineTo(VIEW.w / 2 + 150, 250);
    ctx.stroke();

    ctx.font = `600 11px ${MONO}`;
    ctx.fillStyle = 'rgba(255, 154, 166, 0.7)';
    ctx.fillText('F I N A L   S C O R E', VIEW.w / 2, 272);

    ctx.font = `700 58px ${MONO}`;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = PALETTE.cyan;
    ctx.shadowBlur = 22;
    ctx.fillText(pad6(world ? world.score : game.lastScore), VIEW.w / 2, 330);
    ctx.shadowBlur = 0;

    if (world) {
      ctx.font = `600 15px ${MONO}`;
      ctx.fillStyle = 'rgba(223, 246, 255, 0.74)';
      ctx.fillText(`WAVE ${world.wave} · MULTIPLIER ×${world.mult.toFixed(1)}`, VIEW.w / 2, 384);
    }

    ctx.font = `600 14px ${MONO}`;
    ctx.fillStyle = 'rgba(223, 246, 255, 0.5)';
    ctx.fillText(game.best > 0 ? `BEST ${pad6(game.best)}` : 'BEST 000000', VIEW.w / 2, 414);

    if (game.newBest) {
      const pulse = 0.6 + 0.4 * Math.abs(Math.sin(t * 3));
      ctx.globalAlpha = pulse;
      ctx.font = `700 18px ${MONO}`;
      ctx.fillStyle = PALETTE.amber;
      ctx.shadowColor = PALETTE.amber;
      ctx.shadowBlur = 16;
      ctx.fillText('NEW BEST', VIEW.w / 2, 452);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }

    const blink = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.4));
    ctx.globalAlpha = blink;
    ctx.font = `700 18px ${MONO}`;
    ctx.fillStyle = PALETTE.cyan;
    ctx.shadowColor = PALETTE.cyan;
    ctx.shadowBlur = 16;
    ctx.fillText('PRESS R OR CLICK TO RETRY', VIEW.w / 2, 524);
    ctx.restore();
    void DIRECTOR;
  }
}
