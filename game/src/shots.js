// Shot staging — deterministic replays for screenshot URLs.
//   ?shot=start|play|over&seed=N&t=seconds
// The autopilot dodges first and collects second; it dashes only in panic range.

import { STEP, VIEW, GLIDER, SHARD } from './config.js';

const TAU = Math.PI * 2;
const DIR_COUNT = 24;
const DIRS = [];
for (let i = 0; i < DIR_COUNT; i++) {
  DIRS.push({ x: Math.cos((i / DIR_COUNT) * TAU), y: Math.sin((i / DIR_COUNT) * TAU) });
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Parse the screenshot query; null when this is not a shot URL. */
export function shotPlan(query) {
  const scene = query.get('shot');
  if (scene !== 'start' && scene !== 'play' && scene !== 'over') return null;
  const rawSeed = Number(query.get('seed'));
  const seed = Number.isFinite(rawSeed) ? Math.floor(rawSeed) : 729;
  const rawT = Number(query.get('t'));
  const t = Number.isFinite(rawT) ? rawT : 45;
  return { scene, seed, t: clamp(t, 0, 600) };
}

/** Closest approach between a chosen heading and every shard over a short horizon. */
function clearanceFor(gx, gy, dir, shards, horizon, speed) {
  let worst = 260;
  for (const s of shards) {
    const rx = s.x - gx;
    const ry = s.y - gy;
    const vx = s.vx - dir.x * speed;
    const vy = s.vy - dir.y * speed;
    const vv = vx * vx + vy * vy;
    let t = 0;
    if (vv > 1) t = -(rx * vx + ry * vy) / vv;
    t = clamp(t, 0, horizon);
    const dx = rx + vx * t;
    const dy = ry + vy * t;
    // Fast shards get a wider berth; the spike kind travels at 1.9x.
    const margin = Math.max(0, (Math.hypot(s.vx, s.vy) - 220) * 0.14);
    const clear = Math.hypot(dx, dy) - s.hit - GLIDER.hit - margin;
    if (clear < worst) worst = clear;
  }
  return worst;
}

/** The pilot: survive, graze incidentally, pick up motes when it is safe. */
export function pilotPlay(world, input) {
  const g = world.glider;
  if (world.dead || !g.alive) return;

  const shards = world.shards;
  const speed = GLIDER.maxSpeed;
  const horizon = 0.62;

  let nearest = Infinity;
  let closest = null;
  for (const s of shards) {
    const d = Math.hypot(s.x - g.x, s.y - g.y);
    if (d < nearest) {
      nearest = d;
      closest = s;
    }
  }
  // Panic dash only: dashing shatters what it touches, so it is the escape hatch.
  if (closest && g.dashReady) {
    const headingLen = Math.hypot(g.vx, g.vy) || 1;
    const heading = { x: g.vx / headingLen, y: g.vy / headingLen };
    const panic = clearanceFor(g.x, g.y, heading, shards, 0.3, speed);
    if (panic < 12 || nearest < 34) input.dashQueued++;
  }

  // nearest mote worth going for
  let mote = null;
  let moteDist = Infinity;
  for (const m of world.motes) {
    const d = Math.hypot(m.x - g.x, m.y - g.y);
    if (d < moteDist && m.alpha > 0.35) {
      moteDist = d;
      mote = m;
    }
  }

  const cx = VIEW.w / 2;
  const cy = VIEW.h / 2;
  const vlen = Math.hypot(g.vx, g.vy) || 1;

  let best = DIRS[0];
  let bestScore = -Infinity;
  for (const dir of DIRS) {
    const clear = clearanceFor(g.x, g.y, dir, shards, horizon, speed);
    // Hug the graze band: 30 px of surface clearance is a safe graze, under 14 hurts.
    let score;
    if (clear < 16) score = (clear - 16) * 10;
    else if (clear < 60) score = 72 - Math.abs(clear - 32) * 1.1;
    else score = 72 - (clear - 60) * 0.5;

    // Staying inside the arena matters more than a perfect dodge.
    const px = g.x + dir.x * speed * 0.5;
    const py = g.y + dir.y * speed * 0.5;
    const edge = Math.min(px, VIEW.w - px, py, VIEW.h - py);
    if (edge < 58) score -= (58 - edge) * 2.4;

    // gentle center bias so it never hugs a corner
    const toCenter = Math.hypot(cx - g.x, cy - g.y) || 1;
    score += ((cx - g.x) * dir.x + (cy - g.y) * dir.y) / toCenter * 6;

    // keep momentum, cut jitter
    score += ((g.vx * dir.x + g.vy * dir.y) / vlen) * 9;

    if (mote) {
      const mx = mote.x - g.x;
      const my = mote.y - g.y;
      const md = Math.hypot(mx, my) || 1;
      const pull = 8 + 20 * Math.max(0, 1 - md / 520);
      score += ((mx * dir.x + my * dir.y) / md) * pull;
    }

    if (score > bestScore) {
      bestScore = score;
      best = dir;
    }
  }

  const reach = 190;
  input.setAim(
    clamp(g.x + best.x * reach, GLIDER.margin, VIEW.w - GLIDER.margin),
    clamp(g.y + best.y * reach, GLIDER.margin, VIEW.h - GLIDER.margin),
  );
}

/** The crash pilot: fly straight at the nearest shard until the hull gives out. */
export function pilotCrash(world, input) {
  const g = world.glider;
  if (world.dead) return;
  input.dashQueued = 0;
  let target = world.crashTarget;
  if (!target || target.dead || world.shards.indexOf(target) < 0) {
    target = null;
    let best = Infinity;
    for (const s of world.shards) {
      const d = Math.hypot(s.x - g.x, s.y - g.y);
      if (d < best) {
        best = d;
        target = s;
      }
    }
    world.crashTarget = target;
  }
  if (target) {
    // Lead the shard: the chase lags a moving target, and the crash must connect.
    const lead = 0.1;
    input.setAim(
      clamp(target.x + target.vx * lead, 8, VIEW.w - 8),
      clamp(target.y + target.vy * lead, 8, VIEW.h - 8),
    );
  } else {
    input.setAim(VIEW.w / 2, VIEW.h / 2);
  }
}

/** Advance the world at the fixed step, steering with the chosen pilot. */
export function simulate(world, input, seconds, steer = 'play') {
  const steps = Math.max(0, Math.round(seconds / STEP));
  for (let i = 0; i < steps; i++) {
    if (steer === 'play') {
      if (world.dead) break;
      pilotPlay(world, input);
    } else if (steer === 'crash') {
      if (world.dead) break;
      pilotCrash(world, input);
    } else {
      input.dashQueued = 0;
    }
    world.update(STEP, input);
  }
  return world;
}

/** Small helper for scans: the run's summary after N seconds of play. */
export function scanSummary(world) {
  return {
    score: Math.floor(world.score),
    wave: world.wave,
    lives: world.lives,
    mult: Number(world.mult.toFixed(1)),
    grazes: world.grazeCount,
    shards: world.shards.length,
    dead: world.dead,
  };
}

void SHARD;
