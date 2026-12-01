// Game — screen state machine, fixed-step loop, best score, shot staging.
// Shot mode (?shot=...) runs entirely synchronously and draws exactly one frame.

import { VIEW, STEP } from './config.js';
import { World, SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundKit } from './audio.js';
import { shotPlan, simulate } from './shots.js';

const BEST_KEY = 'grazelight-best';

function readBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    const value = Number.parseInt(raw || '0', 10);
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function writeBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(Math.max(0, Math.floor(value))));
  } catch {
    // private mode: the run still plays, the record just does not persist
  }
}

export function fit(canvas) {
  const scale = Math.min(window.innerWidth / VIEW.w, window.innerHeight / VIEW.h);
  canvas.style.width = `${Math.max(1, Math.floor(VIEW.w * scale))}px`;
  canvas.style.height = `${Math.max(1, Math.floor(VIEW.h * scale))}px`;
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.sound = new SoundKit();
    this.input = new Input(canvas, () => this.sound.wake());
    this.input.onDash = () => this.sound.dash();
    this.best = readBest();
    this.lastScore = 0;
    this.newBest = false;
    this.screen = SCREEN_TITLE;
    this.world = null;
    this.clock = 0;
    this.accum = 0;
    this.last = 0;
    this.raf = 0;
  }

  newWorld(seed) {
    const resolved = seed === undefined ? ((Math.random() * 0x7fffffff) | 0) : seed;
    this.world = new World(resolved, this.sound);
    return this.world;
  }

  launch(seed) {
    this.newWorld(seed);
    this.screen = SCREEN_PLAY;
    this.newBest = false;
    this.input.clearPresses();
    this.sound.start();
  }

  update(dt) {
    this.clock += dt;
    this.input.tick();

    if (this.input.consumeMute()) this.sound.toggleMute();

    if (this.screen === SCREEN_TITLE) {
      if (this.input.consumeStart()) this.launch();
      return;
    }

    if (this.screen === SCREEN_PLAY) {
      this.input.consumeStart(); // menu presses do not linger into the over screen
      const world = this.world;
      if (!world) return;
      world.update(dt, this.input);
      if (world.dead) {
        this.lastScore = Math.floor(world.score);
        this.newBest = this.lastScore > this.best;
        if (this.newBest) {
          this.best = this.lastScore;
          writeBest(this.best);
        }
        this.screen = SCREEN_OVER;
        this.input.clearPresses();
      }
      return;
    }

    if (this.input.consumeRestart()) this.launch();
  }

  start() {
    this.last = performance.now();
    const loop = (now) => {
      const elapsed = Math.max(0, (now - this.last) / 1000);
      this.last = now;
      this.accum = Math.min(this.accum + elapsed, 0.25);
      let steps = 0;
      while (this.accum >= STEP && steps < 48) {
        this.update(STEP);
        this.accum -= STEP;
        steps += 1;
      }
      if (steps === 48) this.accum = 0;
      this.renderer.frame(this);
      this.raf = window.requestAnimationFrame(loop);
    };
    this.raf = window.requestAnimationFrame(loop);
  }
}

/** Stage one screen for a screenshot and stamp it into the document title. */
export function runShot(game, plan) {
  const { scene, seed, t } = plan;
  let world = null;
  game.screen = SCREEN_TITLE;

  if (scene === 'start') {
    game.world = null;
    game.clock = 0.654; // prompt at full blink
    game.renderer.frame(game);
  } else {
    world = new World(seed, null);
    game.world = world;
    game.screen = SCREEN_PLAY;
    const input = new Input(game.canvas, () => {});
    if (scene === 'play') {
      simulate(world, input, t, 'play');
      game.screen = world.dead ? SCREEN_OVER : SCREEN_PLAY;
      game.clock = 1.963;
    } else {
      simulate(world, input, t, 'play');
      if (!world.dead) simulate(world, input, 120, 'crash');
      simulate(world, input, 1.4, 'settle');
      game.screen = SCREEN_OVER;
      game.clock = 1.963;
      game.lastScore = Math.floor(world.score);
      game.newBest = game.lastScore > game.best;
      game.best = Math.max(game.best, game.lastScore);
    }
    game.renderer.frame(game);
  }

  const score = world ? Math.floor(world.score) : 0;
  const wave = world ? world.wave : 1;
  const lives = world ? world.lives : 3;
  const mult = world ? Number(world.mult.toFixed(1)) : 1;

  const title = `GRAZELIGHT shot=${scene} score=${String(score).padStart(6, '0')} wave=${wave} lives=${lives} mult=${mult.toFixed(1)}`;
  document.title = title;
  window.__grazelight = {
    ready: true,
    shot: scene,
    seed,
    score,
    wave,
    lives,
    mult,
    screen: game.screen,
    grazes: world ? world.grazeCount : 0,
  };
  return title;
}

export function main() {
  const canvas = document.getElementById('stage');
  fit(canvas);
  window.addEventListener('resize', () => fit(canvas));

  const game = new Game(canvas);
  const plan = shotPlan(new URLSearchParams(window.location.search));
  if (plan) {
    runShot(game, plan);
    return game;
  }
  game.start();
  return game;
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', main, { once: true });
  } else {
    main();
  }
}
