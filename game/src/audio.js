// SoundKit — every sound is synthesized with WebAudio; no files, no network.
// The context is created lazily on the first gesture so browsers allow it.

export class SoundKit {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.noiseBuffer = null;
  }

  wake() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  /** A shaped oscillator voice. */
  voice({ type = 'sine', from = 440, to = from, dur = 0.15, gain = 0.16, delay = 0, glide = 'exp' }) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, from), t);
    if (to !== from) {
      if (glide === 'exp') osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
      else osc.frequency.linearRampToValueAtTime(Math.max(20, to), t + dur);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  /** A filtered noise burst, optionally swept. */
  noise({ dur = 0.2, gain = 0.22, from = 1800, to = 400, q = 0.8, delay = 0, type = 'bandpass' }) {
    if (!this.ctx || this.muted) return;
    if (!this.noiseBuffer) {
      const rate = this.ctx.sampleRate;
      const len = Math.floor(rate * 0.6);
      const buf = this.ctx.createBuffer(1, len, rate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = last * 0.22 + white * 0.78;
        data[i] = last;
      }
      this.noiseBuffer = buf;
    }
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(60, from), t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, to), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.03);
  }

  mote() {
    this.voice({ type: 'sine', from: 880, to: 1320, dur: 0.1, gain: 0.09 });
    this.voice({ type: 'triangle', from: 1320, to: 1760, dur: 0.09, gain: 0.05, delay: 0.04 });
  }

  graze() {
    this.voice({ type: 'sine', from: 2650, to: 3100, dur: 0.045, gain: 0.045 });
    this.noise({ dur: 0.035, gain: 0.03, from: 6000, to: 4000, q: 1.2 });
  }

  shatter() {
    this.noise({ dur: 0.13, gain: 0.16, from: 4200, to: 700, q: 0.6 });
    this.voice({ type: 'triangle', from: 240, to: 90, dur: 0.16, gain: 0.1 });
  }

  dash() {
    this.noise({ dur: 0.24, gain: 0.13, from: 500, to: 3600, q: 0.9, type: 'highpass' });
    this.voice({ type: 'sawtooth', from: 160, to: 620, dur: 0.2, gain: 0.035 });
  }

  hurt() {
    this.noise({ dur: 0.34, gain: 0.26, from: 900, to: 120, q: 0.5, type: 'lowpass' });
    this.voice({ type: 'sine', from: 150, to: 42, dur: 0.42, gain: 0.22 });
    this.voice({ type: 'square', from: 88, to: 40, dur: 0.3, gain: 0.05, delay: 0.02 });
  }

  waveClear() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.voice({ type: 'triangle', from: f, to: f * 1.005, dur: 0.16, gain: 0.07, delay: i * 0.085 });
      this.voice({ type: 'sine', from: f * 2, to: f * 2, dur: 0.12, gain: 0.025, delay: i * 0.085 });
    });
  }

  gameOver() {
    const notes = [392, 329.63, 261.63, 196, 130.81];
    notes.forEach((f, i) => {
      this.voice({ type: 'triangle', from: f, to: f * 0.995, dur: 0.34, gain: 0.09, delay: i * 0.16 });
    });
    this.noise({ dur: 1.0, gain: 0.05, from: 800, to: 90, q: 0.4, type: 'lowpass', delay: 0.1 });
  }

  start() {
    this.voice({ type: 'sine', from: 220, to: 880, dur: 0.34, gain: 0.1 });
    this.noise({ dur: 0.3, gain: 0.08, from: 300, to: 2400, q: 0.7, type: 'highpass' });
    this.voice({ type: 'triangle', from: 440, to: 1100, dur: 0.28, gain: 0.05, delay: 0.06 });
  }
}
