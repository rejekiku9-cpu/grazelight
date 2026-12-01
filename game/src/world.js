// World — the simulation: score, multiplier, lives, waves, collisions, grazes.
// update(dt, input) is deterministic for a given seed; only particle and star
// cosmetics use Math.random.

import { VIEW, GLIDER, SHARD, MOTE, SCORE, MULT, DIRECTOR, PALETTE } from './config.js';
import { makeRandom } from './random.js';
import { Glider, Mote, burst, ringBurst } from './entities.js';
import { Director } from './director.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;

export class World {
  constructor(seed, sound = null) {
    this.seed = seed >>> 0;
    this.sound = sound;
    this.rng = makeRandom((this.seed ^ 0x9e3779b9) >>> 0);
    this.director = new Director((this.seed ^ 0x85ebca6b) >>> 0);

    this.glider = new Glider(VIEW.w * 0.5, VIEW.h * 0.64);
    this.shards = [];
    this.motes = [];
    this.particles = [];
    this.texts = [];
    this.feed = [];

    this.score = 0;
    this.mult = MULT.min;
    this.lives = 3;
    this.wave = 1;
    this.waveTimer = 0;
    this.sinceGraze = 99;
    this.grazeStreak = 0;
    this.grazeCount = 0;
    this.shake = 0;
    this.flash = 0;
    this.time = 0;
    this.dead = false;
    this.banner = null;
    this.moteClock = 0.8;
    this.spawnedThisWave = 0;

    this.director.beginWave(1);
    this.announceWave(1, true);
    this.feedEvent('SYSTEMS LIVE', PALETTE.cyan);
  }

  announceWave(n, quiet = false) {
    const surge = n % DIRECTOR.surgeEvery === 0;
    this.banner = {
      text: surge ? `WAVE ${n} — SURGE` : `WAVE ${n}`,
      sub: surge ? 'density rising' : 'hold the line',
      t: 0,
      dur: 2.4,
      surge,
    };
    if (!quiet) this.feedEvent(surge ? `WAVE ${n} — SURGE` : `WAVE ${n}`, surge ? PALETTE.amber : PALETTE.cyan);
  }

  feedEvent(text, color = PALETTE.ink) {
    const last = this.feed[this.feed.length - 1];
    if (last && last.text === text && last.t < 1.2) {
      last.t = 0;
      last.color = color;
      return;
    }
    this.feed.push({ text, color, t: 0, dur: 3.6 });
    if (this.feed.length > 5) this.feed.shift();
  }

  float(text, x, y, color = PALETTE.ink, size = 14) {
    this.texts.push({ text, x, y, color, size, t: 0, dur: 0.95, vy: -34 });
    if (this.texts.length > 26) this.texts.shift();
  }

  get waveRemaining() {
    return Math.max(0, DIRECTOR.waveTime - this.waveTimer);
  }

  /** What the next graze is worth, before it lands. */
  grazePayout() {
    const boost = MULT.graze + Math.min(MULT.streakCap, this.grazeStreak) * MULT.streakBonus;
    const gain = Math.max(0, Math.min(MULT.max, this.mult + boost) - this.mult);
    return { gain, points: SCORE.graze * this.mult };
  }

  update(dt, input) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 3.2);
    this.flash = Math.max(0, this.flash - dt * 2.4);
    this.updateCosmetics(dt);

    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t >= this.banner.dur) this.banner = null;
    }

    if (this.dead) return;

    this.waveTimer += dt;
    this.sinceGraze += dt;

    if (this.waveTimer >= DIRECTOR.waveTime) this.completeWave();

    this.director.update(dt, this);
    this.glider.update(dt, input);

    for (const s of this.shards) s.update(dt);
    this.collide();

    this.moteClock -= dt;
    if (this.moteClock <= 0) this.spawnMotes();
    for (const m of this.motes) m.update(dt);
    this.collectMotes();

    this.shards = this.shards.filter((s) => !s.dead);
    this.motes = this.motes.filter((m) => !m.dead);

    if (this.sinceGraze > MULT.idle) {
      this.mult = Math.max(MULT.min, this.mult - MULT.decay * dt);
    }
    if (this.grazeStreak > 0 && this.sinceGraze > MULT.idle + 2.5) {
      this.grazeStreak = 0;
    }
  }

  updateCosmetics(dt) {
    for (const p of this.particles) p.update(dt);
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const t of this.texts) {
      t.t += dt;
      t.y += t.vy * dt;
      t.vy *= 0.96;
    }
    this.texts = this.texts.filter((t) => t.t < t.dur);
    for (const f of this.feed) f.t += dt;
    this.feed = this.feed.filter((f) => f.t < f.dur);
  }

  collide() {
    const g = this.glider;
    for (const s of this.shards) {
      if (s.dead) continue;
      const dx = s.x - g.x;
      const dy = s.y - g.y;
      const d = Math.hypot(dx, dy);
      if (g.dashing && d < g.hit + s.hit + GLIDER.dashHitPad) {
        this.shatter(s);
        continue;
      }
      if (d < g.hit + s.hit) {
        if (g.invuln <= 0) this.hurt(s);
        continue;
      }
      if (!s.grazed && d < SHARD.graze && g.invuln <= 0.15) {
        s.grazed = true;
        this.graze(s);
      }
    }
  }

  graze(shard) {
    const g = this.glider;
    const payout = this.grazePayout();
    this.grazeStreak += 1;
    this.grazeCount += 1;
    this.mult = Math.min(MULT.max, this.mult + payout.gain);
    this.score += payout.points;
    this.sinceGraze = 0;
    shard.flash = 1;

    burst(this.particles, shard.x, shard.y, 7, PALETTE.graze, 130, 0.45, 1.7);
    const grazes = this.texts.filter((x) => x.text.startsWith('GRAZE'));
    if (grazes.length >= 2) {
      const oldest = grazes.reduce((a, b) => (a.t > b.t ? a : b));
      const idx = this.texts.indexOf(oldest);
      if (idx >= 0) this.texts.splice(idx, 1);
    }
    const stacked = grazes.length >= 2 ? 1 : grazes.length;
    this.float(
      `GRAZE +${Math.round(payout.points)}`,
      g.x + (Math.random() - 0.5) * 16,
      g.y - 26 - stacked * 20,
      PALETTE.graze,
      14,
    );
    if (this.grazeStreak === 12 || this.grazeStreak === 30 || this.grazeStreak === 60) {
      this.feedEvent(`GRAZE STREAK ×${this.grazeStreak}`, PALETTE.graze);
    }
    this.sound?.graze();
  }

  shatter(shard) {
    if (shard.dead) return;
    shard.dead = true;
    const pts = SCORE.dash * this.mult;
    this.score += pts;
    this.glider.extendDash();
    this.glider.dashKills += 1;
    burst(this.particles, shard.x, shard.y, 16, PALETTE.amber, 280, 0.55, 2.6);
    burst(this.particles, shard.x, shard.y, 6, PALETTE.white, 150, 0.3, 1.6);
    this.float(`+${Math.round(pts)}`, shard.x, shard.y - 8, PALETTE.amberSoft, 15);
    this.sound?.shatter();
  }

  hurt(shard) {
    if (this.lives <= 0) return;
    const g = this.glider;
    this.lives -= 1;
    g.invuln = GLIDER.invulnTime;
    this.mult = Math.max(MULT.min, this.mult * MULT.hitFactor);
    this.grazeStreak = 0;
    this.sinceGraze = 0;
    this.shake = 1;
    this.flash = 1;
    burst(this.particles, g.x, g.y, 30, PALETTE.red, 330, 0.85, 3);
    ringBurst(this.particles, g.x, g.y, 18, PALETTE.redSoft, 190, 0.6, 2);
    burst(this.particles, shard.x, shard.y, 8, PALETTE.amberSoft, 200, 0.5, 2);
    this.float('HULL HIT', g.x, g.y - 34, PALETTE.redSoft, 15);
    this.feedEvent(`HULL ${this.lives}/3 · MULTIPLIER HALVED`, PALETTE.red);
    this.sound?.hurt();
    if (this.lives <= 0) this.gameOver();
  }

  gameOver() {
    this.dead = true;
    this.lives = 0;
    this.glider.alive = false;
    this.banner = null;
    const g = this.glider;
    burst(this.particles, g.x, g.y, 44, PALETTE.red, 380, 1.1, 3);
    burst(this.particles, g.x, g.y, 18, PALETTE.white, 220, 0.6, 2);
    this.sound?.gameOver();
  }

  spawnMotes() {
    if (this.motes.length < MOTE.max) {
      const n = 1 + (this.rng() < MOTE.doubleChance ? 1 : 0);
      for (let i = 0; i < n && this.motes.length < MOTE.max; i++) {
        const x = 90 + this.rng() * (VIEW.w - 180);
        const y = 90 + this.rng() * (VIEW.h - 180);
        const a = this.rng() * TAU;
        const sp = MOTE.speedMin + this.rng() * (MOTE.speedMax - MOTE.speedMin);
        this.motes.push(new Mote(x, y, Math.cos(a) * sp, Math.sin(a) * sp));
      }
    }
    this.moteClock = MOTE.spawnMin + this.rng() * (MOTE.spawnMax - MOTE.spawnMin);
  }

  collectMotes() {
    const g = this.glider;
    for (const m of this.motes) {
      if (m.dead) continue;
      if (Math.hypot(m.x - g.x, m.y - g.y) < MOTE.collect) {
        m.dead = true;
        const pts = SCORE.mote * this.mult;
        this.score += pts;
        burst(this.particles, m.x, m.y, 12, PALETTE.mint, 150, 0.55, 2.1);
        this.float(`+${Math.round(pts)}`, m.x, m.y - 8, PALETTE.mintSoft, 13);
        this.sound?.mote();
      }
    }
  }

  completeWave() {
    const cleared = this.wave;
    const bonus = Math.round(SCORE.waveClear * cleared * this.mult);
    this.score += bonus;
    this.waveTimer = 0;
    this.wave += 1;
    this.director.beginWave(this.wave);
    this.announceWave(this.wave);
    this.feedEvent(`WAVE ${cleared} CLEAR  +${bonus}`, PALETTE.mint);
    burst(this.particles, VIEW.w * 0.5, VIEW.h * 0.5, 24, PALETTE.cyanSoft, 260, 0.8, 2.2);
    this.sound?.waveClear();
  }
}
