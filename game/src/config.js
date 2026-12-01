// GRAZELIGHT — tuning constants. Everything the game balances on lives here.

export const STEP = 1 / 120;
export const TAU = Math.PI * 2;

export const VIEW = {
  w: 1280,
  h: 720,
};

export const PALETTE = {
  space0: '#02040b',
  space1: '#06101d',
  space2: '#0b1526',
  cyan: '#5af3ff',
  cyanSoft: '#b6fdff',
  cyanDeep: '#1a8fa8',
  white: '#ffffff',
  amber: '#ffb041',
  amberSoft: '#ffd9a0',
  amberDeep: '#b85a12',
  shardCore: '#fff4d6',
  mint: '#74ffb4',
  mintSoft: '#d2ffe7',
  mintDeep: '#1f9e6a',
  red: '#ff4e60',
  redSoft: '#ff9aa6',
  graze: '#49ffd4',
  ink: '#dff6ff',
  dim: '#59748f',
  grid: 'rgba(90, 243, 255, 0.05)',
};

export const GLIDER = {
  chase: 9.5,          // exponential chase factor, per second
  maxSpeed: 560,       // px/s
  hit: 6,              // fair hitbox radius, smaller than the sprite
  dashSpeed: 1450,
  dashTime: 0.17,
  dashCooldown: 0.95,
  dashExtend: 0.035,   // each shard shattered during a dash
  dashExtendCap: 0.14,
  dashHitPad: 9,       // extra reach while dashing
  invulnTime: 1.5,
  margin: 26,
  trailLife: 0.4,
  keyNudge: 190,       // how far WASD shifts the chase target
};

export const SHARD = {
  hit: 8,              // shard body radius for collision
  graze: 32,           // graze band, centre distance
  radius: 10,          // drawn rhombus half-length
  baseSpeed: 168,
  speedPerWave: 9,
  telegraph: 0.55,
  spinRate: 1.7,
  weaveFreq: 2.9,
  weaveAmount: 0.62,   // perpendicular wobble as a fraction of forward speed
};

export const MOTE = {
  radius: 6,
  collect: 22,
  life: 13,
  max: 16,
  spawnMin: 0.95,
  spawnMax: 1.6,
  speedMin: 14,
  speedMax: 54,
  fadeTime: 2.4,
  pulse: 1.6,
  doubleChance: 0.52,
};

export const SCORE = {
  mote: 10,
  graze: 6,
  dash: 30,
  waveClear: 60,
};

export const MULT = {
  min: 1.0,
  max: 9.9,
  graze: 0.05,        // base gain per graze
  streakBonus: 0.019, // extra per graze in the current streak, capped
  streakCap: 12,
  decay: 0.15,        // per second
  idle: 2.6,          // seconds without a graze before decay starts
  hitFactor: 0.5,
};

export const DIRECTOR = {
  waveTime: 19,
  surgeEvery: 5,
  spawnBase: 1.45,    // wave 1 seconds between pattern calls
  spawnFalloff: 0.08,
  spawnMin: 0.48,
  surgeFactor: 0.62,
  waveCount: 1,       // points of pattern-count growth each wave, optional flourish
  ringRadius: 26,
  spiralSteps: 7,
  spiralStep: 0.24,
};

export const SHIMMER = {
  stars: 150,
  gridRings: 12,
  gridStep: 68,
};
