// Entities — the glider, the ion shards, photon motes and particles.
// Pure simulation: nothing here touches the DOM.

import { VIEW, GLIDER, SHARD, MOTE, PALETTE } from './config.js';

const TAU = Math.PI * 2;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export class Glider {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.hit = GLIDER.hit;
    this.vx = 0;
    this.vy = 0;
    this.dash = 0;
    this.dashDirX = 1;
    this.dashDirY = 0;
    this.cooldown = 0;
    this.invuln = 0;
    this.alive = true;
    this.facing = -Math.PI / 2;
    this.trail = [];
    this.dashKills = 0;
    this.blink = 0;
  }

  get dashing() {
    return this.dash > 0;
  }

  get dashReady() {
    return this.dash <= 0 && this.cooldown <= 0;
  }

  get dashCharge() {
    if (this.dash > 0) return 1;
    if (this.cooldown <= 0) return 1;
    return 1 - this.cooldown / GLIDER.dashCooldown;
  }

  update(dt, input) {
    const aim = input.aim ? input.aim() : input.pointer;
    const tx = clamp(aim.x, GLIDER.margin, VIEW.w - GLIDER.margin);
    const ty = clamp(aim.y, GLIDER.margin, VIEW.h - GLIDER.margin);

    const wantsDash = input.takeDash ? input.takeDash() : false;
    if (wantsDash && this.dash <= 0 && this.cooldown <= 0) {
      const mag = Math.hypot(this.vx, this.vy);
      if (mag > 24) {
        this.dashDirX = this.vx / mag;
        this.dashDirY = this.vy / mag;
      } else {
        const ax = tx - this.x;
        const ay = ty - this.y;
        const am = Math.hypot(ax, ay);
        if (am > 1) {
          this.dashDirX = ax / am;
          this.dashDirY = ay / am;
        } else {
          this.dashDirX = 1;
          this.dashDirY = 0;
        }
      }
      this.dash = GLIDER.dashTime;
      this.dashKills = 0;
      if (input.onDash) input.onDash();
    }

    if (this.dash > 0) {
      this.dash = Math.max(0, this.dash - dt);
      this.vx = this.dashDirX * GLIDER.dashSpeed;
      this.vy = this.dashDirY * GLIDER.dashSpeed;
      if (this.dash === 0) this.cooldown = GLIDER.dashCooldown;
    } else {
      this.cooldown = Math.max(0, this.cooldown - dt);
      const k = GLIDER.chase;
      let dx = (tx - this.x) * k;
      let dy = (ty - this.y) * k;
      const sp = Math.hypot(dx, dy);
      if (sp > GLIDER.maxSpeed) {
        const f = GLIDER.maxSpeed / sp;
        dx *= f;
        dy *= f;
      }
      const blend = Math.min(1, dt * 12);
      this.vx += (dx - this.vx) * blend;
      this.vy += (dy - this.vy) * blend;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    if (this.x < GLIDER.margin) { this.x = GLIDER.margin; if (this.vx < 0) this.vx *= -0.15; }
    if (this.x > VIEW.w - GLIDER.margin) { this.x = VIEW.w - GLIDER.margin; if (this.vx > 0) this.vx *= -0.15; }
    if (this.y < GLIDER.margin) { this.y = GLIDER.margin; if (this.vy < 0) this.vy *= -0.15; }
    if (this.y > VIEW.h - GLIDER.margin) { this.y = VIEW.h - GLIDER.margin; if (this.vy > 0) this.vy *= -0.15; }

    const speed = Math.hypot(this.vx, this.vy);
    if (speed > 12) this.facing = Math.atan2(this.vy, this.vx);

    // dash trail samples
    if (this.dash > 0) {
      this.trail.push({ x: this.x, y: this.y, a: 1, hot: true });
    } else if (speed > 180) {
      this.trail.push({ x: this.x, y: this.y, a: 0.55, hot: false });
    }
    for (const p of this.trail) p.a -= dt / GLIDER.trailLife;
    while (this.trail.length && this.trail[0].a <= 0) this.trail.shift();
    if (this.trail.length > 26) this.trail.splice(0, this.trail.length - 26);

    this.invuln = Math.max(0, this.invuln - dt);
    this.blink += dt;
  }

  extendDash() {
    this.dash = Math.min(this.dash + GLIDER.dashExtend, GLIDER.dashTime + GLIDER.dashExtendCap);
  }
}

export const SHARD_KINDS = ['drift', 'weave', 'spike'];

export class Shard {
  constructor(x, y, vx, vy, kind = 'drift', opts = {}) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.kind = kind;
    this.hit = SHARD.hit;
    this.spin = opts.spin ?? Math.random() * TAU;
    this.spinRate = opts.spinRate ?? (Math.random() * 2 - 1) * SHARD.spinRate;
    this.wobble = opts.wobble ?? 0;
    this.weaveFreq = opts.weaveFreq ?? SHARD.weaveFreq;
    this.phase = opts.phase ?? Math.random() * TAU;
    this.age = 0;
    this.grazed = false;
    this.dead = false;
    this.scale = 0;
    this.flash = 0;
  }

  update(dt) {
    this.age += dt;
    this.spin += this.spinRate * dt;
    this.scale = Math.min(1, this.age / 0.16);
    this.flash = Math.max(0, this.flash - dt * 4);
    if (this.kind === 'weave') {
      const sp = Math.hypot(this.vx, this.vy) || 1;
      const px = -this.vy / sp;
      const py = this.vx / sp;
      const sway = Math.cos(this.age * this.weaveFreq + this.phase) * this.wobble;
      this.x += (this.vx + px * sway) * dt;
      this.y += (this.vy + py * sway) * dt;
    } else {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
    }
    if (this.x < -160 || this.x > VIEW.w + 160 || this.y < -160 || this.y > VIEW.h + 160) {
      this.dead = true;
    }
  }
}

export class Mote {
  constructor(x, y, vx, vy) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.life = MOTE.life;
    this.maxLife = MOTE.life;
    this.radius = MOTE.radius;
    this.phase = Math.random() * TAU;
    this.dead = false;
    this.pop = 0;
  }

  update(dt) {
    this.life -= dt;
    if (this.life <= 0) {
      this.dead = true;
      return;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const pad = 34;
    if (this.x < pad) { this.x = pad; this.vx = Math.abs(this.vx); }
    if (this.x > VIEW.w - pad) { this.x = VIEW.w - pad; this.vx = -Math.abs(this.vx); }
    if (this.y < pad) { this.y = pad; this.vy = Math.abs(this.vy); }
    if (this.y > VIEW.h - pad) { this.y = VIEW.h - pad; this.vy = -Math.abs(this.vy); }
    this.pop = Math.max(0, this.pop - dt * 5);
  }

  get alpha() {
    return Math.min(1, this.life / MOTE.fadeTime);
  }
}

export class Particle {
  constructor(x, y, vx, vy, life, color, size = 2, drag = 2.6) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.life = life;
    this.maxLife = life;
    this.color = color;
    this.size = size;
    this.drag = drag;
  }

  update(dt) {
    const f = Math.max(0, 1 - this.drag * dt);
    this.vx *= f;
    this.vy *= f;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
  }

  get alpha() {
    return Math.max(0, this.life / this.maxLife);
  }
}

export function burst(list, x, y, count, color, speed, life = 0.6, size = 2.2) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * TAU;
    const s = speed * (0.25 + Math.random() * 1.0);
    const p = new Particle(x, y, Math.cos(a) * s, Math.sin(a) * s, life * (0.6 + Math.random() * 0.7), color, size * (0.5 + Math.random()));
    list.push(p);
  }
  if (list.length > 700) list.splice(0, list.length - 700);
}

export function ringBurst(list, x, y, count, color, speed, life = 0.55, size = 2) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + Math.random() * 0.2;
    const s = speed * (0.7 + Math.random() * 0.5);
    list.push(new Particle(x, y, Math.cos(a) * s, Math.sin(a) * s, life * (0.7 + Math.random() * 0.5), color, size));
  }
  if (list.length > 700) list.splice(0, list.length - 700);
}

export { PALETTE };
