// Director — wave pacing, pattern choice, telegraphs and shard spawning.
// Every random value here comes from the seeded generator, so a seed replays.

import { VIEW, SHARD, DIRECTOR } from './config.js';
import { makeRandom, range, pick, weightedPick } from './random.js';
import { Shard } from './entities.js';

export class Marker {
  constructor(x, y, delay, radius = 42, color = '#ffb041') {
    this.x = x;
    this.y = y;
    this.delay = Math.max(0.05, delay);
    this.t = this.delay;
    this.radius = radius;
    this.color = color;
    this.dead = false;
  }

  update(dt) {
    this.t -= dt;
    if (this.t <= 0) {
      this.dead = true;
      this.t = 0;
    }
  }

  get progress() {
    return 1 - this.t / this.delay;
  }

  get scale() {
    return Math.max(0, this.t / this.delay);
  }
}

const EDGES = ['left', 'right', 'top', 'bottom'];

export class Director {
  constructor(seed) {
    this.rng = makeRandom(seed >>> 0);
    this.seed = seed >>> 0;
    this.wave = 1;
    this.clock = 0;
    this.waveClock = 0;
    this.spawnClock = 1.1;
    this.intervalValue = DIRECTOR.spawnBase;
    this.markers = [];
    this.pending = [];
    this.patterns = [];
    this.lastPattern = '';
  }

  beginWave(n) {
    this.wave = n;
    this.waveClock = 0;
    this.spawnClock = Math.max(0.85, this.interval() * 0.7);
  }

  get surge() {
    return this.wave % DIRECTOR.surgeEvery === 0;
  }

  interval() {
    const base = Math.max(DIRECTOR.spawnMin, DIRECTOR.spawnBase - DIRECTOR.spawnFalloff * (this.wave - 1));
    return base * (this.surge ? DIRECTOR.surgeFactor : 1);
  }

  baseSpeed() {
    return SHARD.baseSpeed + SHARD.speedPerWave * (this.wave - 1);
  }

  mark(x, y, delay = SHARD.telegraph, radius = 42, color = '#ffb041') {
    this.markers.push(new Marker(x, y, delay, radius, color));
  }

  queue(desc, delay = SHARD.telegraph) {
    this.pending.push({ at: delay, desc });
  }

  update(dt, world) {
    this.clock += dt;
    this.waveClock += dt;

    for (const m of this.markers) m.update(dt);
    this.markers = this.markers.filter((m) => !m.dead);

    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      p.at -= dt;
      if (p.at <= 0) {
        const d = p.desc;
        world.shards.push(new Shard(d.x, d.y, d.vx, d.vy, d.kind, d));
        this.pending.splice(i, 1);
      }
    }

    this.spawnClock -= dt;
    if (this.spawnClock <= 0) {
      this.spawn(world);
      this.spawnClock = this.interval() * range(this.rng, 0.82, 1.18);
    }
  }

  spawn(world) {
    const w = this.wave;
    const choices = [
      ['stream', 30],
      ['weave', 18],
      ['crossfire', 12],
      ['wall', 11],
      ['ring', 15],
      ['spiral', 9],
    ];
    if (w < 2) {
      // The first wave teaches: streams and weaves only.
      choices[2][1] = 5;
      choices[3][1] = 0;
      choices[4][1] = 0;
      choices[5][1] = 0;
    } else if (w < 4) {
      choices[3][1] = 7;
      choices[4][1] = 10;
    }
    const pattern = weightedPick(this.rng, choices);
    this.lastPattern = pattern;
    this.patterns.push(pattern);
    if (this.patterns.length > 12) this.patterns.shift();

    switch (pattern) {
      case 'weave': this.spawnWeave(world); break;
      case 'crossfire': this.spawnCrossfire(world); break;
      case 'wall': this.spawnWall(world); break;
      case 'ring': this.spawnRing(world); break;
      case 'spiral': this.spawnSpiral(world); break;
      default: this.spawnStream(world); break;
    }
  }

  // ---- geometry helpers

  edgePoint(edge) {
    const inset = 62;
    switch (edge) {
      case 'left': return { x: inset, y: range(this.rng, 96, VIEW.h - 96), nx: 1, ny: 0 };
      case 'right': return { x: VIEW.w - inset, y: range(this.rng, 96, VIEW.h - 96), nx: -1, ny: 0 };
      case 'top': return { x: range(this.rng, 110, VIEW.w - 110), y: inset, nx: 0, ny: 1 };
      default: return { x: range(this.rng, 110, VIEW.w - 110), y: VIEW.h - inset, nx: 0, ny: -1 };
    }
  }

  spawnAt(edge) {
    switch (edge) {
      case 'left': return { x: -40, y: range(this.rng, 84, VIEW.h - 84) };
      case 'right': return { x: VIEW.w + 40, y: range(this.rng, 84, VIEW.h - 84) };
      case 'top': return { x: range(this.rng, 96, VIEW.w - 96), y: -40 };
      default: return { x: range(this.rng, 96, VIEW.w - 96), y: VIEW.h + 40 };
    }
  }

  aimPoint(edge) {
    switch (edge) {
      case 'left': return { x: range(this.rng, 620, 1120), y: range(this.rng, 100, 620) };
      case 'right': return { x: range(this.rng, 160, 660), y: range(this.rng, 100, 620) };
      case 'top': return { x: range(this.rng, 120, 1160), y: range(this.rng, 380, 640) };
      default: return { x: range(this.rng, 120, 1160), y: range(this.rng, 80, 340) };
    }
  }

  interiorPoint(world, minFromPlayer = 300) {
    const g = world.glider;
    let x = VIEW.w * 0.5;
    let y = VIEW.h * 0.5;
    for (let attempt = 0; attempt < 8; attempt++) {
      x = range(this.rng, 190, VIEW.w - 190);
      y = range(this.rng, 150, VIEW.h - 150);
      if (Math.hypot(x - g.x, y - g.y) >= minFromPlayer) break;
    }
    return { x, y };
  }

  // ---- patterns

  spawnStream(world) {
    const edge = pick(this.rng, EDGES);
    const entry = this.edgePoint(edge);
    this.mark(entry.x, entry.y, SHARD.telegraph, 38);

    const start = this.spawnAt(edge);
    const aim = this.aimPoint(edge);
    let baseAngle = Math.atan2(aim.y - start.y, aim.x - start.x);
    const count = 3 + Math.floor(this.rng() * 2) + (this.wave >= 5 ? 1 : 0);
    const perpAngle = baseAngle + Math.PI / 2;
    const spacing = 26;
    const speed = this.baseSpeed() * range(this.rng, 0.92, 1.08);

    for (let i = 0; i < count; i++) {
      const off = (i - (count - 1) / 2) * spacing;
      const x = start.x + Math.cos(perpAngle) * off;
      const y = start.y + Math.sin(perpAngle) * off;
      const a = baseAngle + range(this.rng, -0.1, 0.1);
      const roll = this.rng();
      const k = roll < 0.1 ? 'spike' : roll < 0.36 ? 'weave' : 'drift';
      const spd = k === 'spike' ? speed * 1.9 : speed;
      this.queue({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        kind: k,
        wobble: k === 'weave' ? spd * SHARD.weaveAmount : 0,
        phase: this.rng() * Math.PI * 2,
      }, SHARD.telegraph + i * 0.055);
    }
  }

  spawnWeave(world) {
    const edge = pick(this.rng, EDGES);
    const entry = this.edgePoint(edge);
    this.mark(entry.x, entry.y, SHARD.telegraph, 40);
    const start = this.spawnAt(edge);
    const aim = this.aimPoint(edge);
    const baseAngle = Math.atan2(aim.y - start.y, aim.x - start.x);
    const perp = baseAngle + Math.PI / 2;
    const speed = this.baseSpeed() * 0.9;
    const count = 4;
    for (let i = 0; i < count; i++) {
      const off = (i - (count - 1) / 2) * 42;
      this.queue({
        x: start.x + Math.cos(perp) * off,
        y: start.y + Math.sin(perp) * off,
        vx: Math.cos(baseAngle) * speed,
        vy: Math.sin(baseAngle) * speed,
        kind: 'weave',
        wobble: speed * SHARD.weaveAmount * 1.15,
        weaveFreq: SHARD.weaveFreq * range(this.rng, 0.85, 1.15),
        phase: this.rng() * Math.PI * 2,
      }, SHARD.telegraph + i * 0.07);
    }
  }

  spawnWall(world) {
    const horizontal = this.rng() < 0.72;
    const fromLeft = this.rng() < 0.5;
    const speed = this.baseSpeed() * 0.8;
    const n = 11;
    const span = horizontal ? VIEW.h - 60 : VIEW.w - 60;
    const gapStart = Math.floor(this.rng() * (n - 2));
    const slot = span / (n - 1);

    for (let i = 0; i < n; i++) {
      if (horizontal) {
        const y = 30 + i * slot;
        const x = fromLeft ? 56 : VIEW.w - 56;
        this.mark(x, y, SHARD.telegraph, 26);
      } else {
        const x = 30 + i * slot;
        const y = fromLeft ? 56 : VIEW.h - 56;
        this.mark(x, y, SHARD.telegraph, 26);
      }
    }

    for (let i = 0; i < n; i++) {
      if (i === gapStart || i === gapStart + 1) continue;
      let x;
      let y;
      let vx;
      let vy;
      if (horizontal) {
        y = 30 + i * slot;
        x = fromLeft ? -30 : VIEW.w + 30;
        vx = fromLeft ? speed : -speed;
        vy = 0;
      } else {
        x = 30 + i * slot;
        y = fromLeft ? -30 : VIEW.h + 30;
        vx = 0;
        vy = fromLeft ? speed : -speed;
      }
      this.queue({ x, y, vx, vy, kind: 'drift' }, SHARD.telegraph + (i % 2) * 0.04);
    }
  }

  spawnRing(world) {
    const c = this.interiorPoint(world, 320);
    const n = 12 + Math.floor(this.rng() * 5);
    const gapStart = Math.floor(this.rng() * n);
    const speed = this.baseSpeed() * range(this.rng, 0.8, 0.95);
    this.mark(c.x, c.y, SHARD.telegraph, 58, '#ffc76a');
    for (let i = 0; i < n; i++) {
      if (i === gapStart || i === (gapStart + 1) % n) continue;
      const a = (i / n) * Math.PI * 2;
      const rad = DIRECTOR.ringRadius;
      this.queue({
        x: c.x + Math.cos(a) * rad,
        y: c.y + Math.sin(a) * rad,
        vx: Math.cos(a) * speed * range(this.rng, 0.9, 1.1),
        vy: Math.sin(a) * speed * range(this.rng, 0.9, 1.1),
        kind: 'drift',
      }, SHARD.telegraph + 0.05);
    }
  }

  spawnSpiral(world) {
    const c = this.interiorPoint(world, 340);
    const speed = this.baseSpeed() * 0.72;
    const steps = DIRECTOR.spiralSteps;
    let angle = this.rng() * Math.PI * 2;
    const spin = (this.rng() < 0.5 ? -1 : 1) * 0.95;
    this.mark(c.x, c.y, SHARD.telegraph, 52, '#ffb041');
    for (let i = 0; i < steps; i++) {
      const a = angle + spin * i;
      this.queue({
        x: c.x + Math.cos(a) * 24,
        y: c.y + Math.sin(a) * 24,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        kind: 'spike',
      }, SHARD.telegraph + i * DIRECTOR.spiralStep);
    }
  }

  spawnCrossfire(world) {
    const vertical = this.rng() < 0.35;
    const aEdge = vertical ? 'top' : 'left';
    const bEdge = vertical ? 'bottom' : 'right';
    const ea = this.edgePoint(aEdge);
    const eb = this.edgePoint(bEdge);
    this.mark(ea.x, ea.y, SHARD.telegraph, 38);
    this.mark(eb.x, eb.y, SHARD.telegraph, 38);

    const speed = this.baseSpeed();
    const count = 3;
    for (const edge of [aEdge, bEdge]) {
      const start = this.spawnAt(edge);
      const aim = { x: VIEW.w - start.x, y: VIEW.h - start.y };
      const baseAngle = Math.atan2(aim.y - start.y, aim.x - start.x);
      const perp = baseAngle + Math.PI / 2;
      for (let i = 0; i < count; i++) {
        const off = (i - (count - 1) / 2) * 38;
        const a = baseAngle + range(this.rng, -0.08, 0.08);
        const roll = this.rng();
        const k = roll < 0.08 ? 'spike' : roll < 0.3 ? 'weave' : 'drift';
        const spd = k === 'spike' ? speed * 1.9 : speed;
        this.queue({
          x: start.x + Math.cos(perp) * off,
          y: start.y + Math.sin(perp) * off,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          kind: k,
          wobble: k === 'weave' ? spd * SHARD.weaveAmount * 0.8 : 0,
          phase: this.rng() * Math.PI * 2,
        }, SHARD.telegraph + i * 0.06);
      }
    }
  }
}
