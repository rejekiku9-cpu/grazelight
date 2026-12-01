// Input — pointer aim, WASD nudge axis, and the queued one-shot presses the
// screens consume (dash, start/restart, mute). Pointer coordinates are mapped
// from the letterboxed canvas back into the 1280x720 view.

import { VIEW, GLIDER } from './config.js';

export class Input {
  constructor(canvas, onWake = () => {}) {
    this.canvas = canvas;
    this.onWake = onWake;
    this.pointer = { x: VIEW.w * 0.5, y: VIEW.h * 0.64 };
    this.axis = { x: 0, y: 0 };
    this.keys = new Set();
    this.dashQueued = 0;
    this.pressQueued = 0;
    this.muteQueued = 0;
    this.held = false;

    this._onPointerMove = (e) => {
      this._aimFromEvent(e);
    };
    this._onPointerDown = (e) => {
      this._aimFromEvent(e);
      if (e.button !== undefined && e.button !== 0) return;
      this.pressQueued++;
      this.dashQueued++;
      this.held = true;
      this.onWake();
      e.preventDefault();
    };
    this._onPointerUp = () => { this.held = false; };
    this._onKeyDown = (e) => {
      const key = e.key.toLowerCase();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) e.preventDefault();
      if (e.repeat) {
        this.keys.add(key);
        return;
      }
      this.onWake();
      this.keys.add(key);
      if (key === ' ') {
        this.pressQueued++;
        this.dashQueued++;
      } else if (key === 'r') {
        this.pressQueued++;
      } else if (key === 'm') {
        this.muteQueued++;
      }
    };
    this._onKeyUp = (e) => {
      this.keys.delete(e.key.toLowerCase());
    };
    this._onBlur = () => { this.keys.clear(); this.held = false; };

    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  _aimFromEvent(e) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * VIEW.w;
    this.pointer.y = ((e.clientY - rect.top) / rect.height) * VIEW.h;
  }

  /** The chase target: pointer plus the WASD nudge. */
  aim() {
    return {
      x: this.pointer.x + this.axis.x * GLIDER.keyNudge,
      y: this.pointer.y + this.axis.y * GLIDER.keyNudge,
    };
  }

  /** Recompute the WASD axis; call once per frame. */
  tick() {
    let x = 0;
    let y = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1;
    const len = Math.hypot(x, y);
    if (len > 0) {
      this.axis.x = x / len;
      this.axis.y = y / len;
    } else {
      this.axis.x = 0;
      this.axis.y = 0;
    }
  }

  takeDash() {
    if (this.dashQueued > 0) {
      this.dashQueued--;
      return true;
    }
    return false;
  }

  consumeStart() {
    if (this.pressQueued > 0) {
      this.pressQueued--;
      return true;
    }
    return false;
  }

  consumeRestart() {
    return this.consumeStart();
  }

  consumeMute() {
    if (this.muteQueued > 0) {
      this.muteQueued--;
      return true;
    }
    return false;
  }

  clearPresses() {
    this.dashQueued = 0;
    this.pressQueued = 0;
  }

  /** Point the aim at a world position (the screenshot pilot drives through this). */
  setAim(x, y) {
    this.pointer.x = x;
    this.pointer.y = y;
  }
}
