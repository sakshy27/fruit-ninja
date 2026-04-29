export interface Point {
  x: number;
  y: number;
}

export interface ScaleConfig {
  factor: number;    // General scale (min of width/height ratios)
  scaleX: number;    // width / 1920
  scaleY: number;    // height / 1080
}

export function computeScale(width: number, height: number): ScaleConfig {
  const scaleX = width / 1920;
  const scaleY = height / 1080;
  return {
    factor: Math.max(Math.min(scaleX, scaleY), 0.5),
    scaleX,
    scaleY,
  };
}

export interface Fruit {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  type: FruitType;
  rotation: number;
  rotationSpeed: number;
  sliced: boolean;
  offScreen: boolean;
}

export interface SlicedFruit {
  id: number;
  type: FruitType;
  x: number;
  y: number;
  radius: number;
  rotation: number;
  // Left half
  leftX: number;
  leftY: number;
  leftVx: number;
  leftVy: number;
  leftRotation: number;
  leftRotationSpeed: number;
  // Right half
  rightX: number;
  rightY: number;
  rightVx: number;
  rightVy: number;
  rightRotation: number;
  rightRotationSpeed: number;
  // Slice angle
  sliceAngle: number;
  opacity: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface Splash {
  x: number;
  y: number;
  color: string;
  radius: number;
  opacity: number;
  // Random splatter blob offsets for organic look
  blobs: { dx: number; dy: number; r: number }[];
  sliceAngle: number;
}

export interface HitSpark {
  x: number;
  y: number;
  angle: number;
  color: string;
  age: number;
  maxAge: number;
  size: number;
}

export interface Bomb {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rotation: number;
  rotationSpeed: number;
  offScreen: boolean;
  exploded: boolean;
}

export interface BladePoint {
  x: number;
  y: number;
  time: number;
}

export type FruitType = 'watermelon' | 'apple' | 'orange' | 'banana' | 'kiwi';

export interface GameEvent {
  type: 'slice' | 'bomb' | 'combo';
  fruitType?: FruitType;
  combo?: number;
}

export interface ScorePopup {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;     // seconds elapsed
  maxAge: number;  // total lifetime
}

export interface ScreenShake {
  intensity: number; // max px offset
  duration: number;  // total seconds
  elapsed: number;   // seconds elapsed so far
}

export interface GameState {
  status: 'start' | 'countdown' | 'playing' | 'paused' | 'gameover';
  countdownStart: number;
  score: number;
  highScore: number;
  lives: number;
  combo: number;
  comboTimer: number;
  fruits: Fruit[];
  slicedFruits: SlicedFruit[];
  bombs: Bomb[];
  particles: Particle[];
  splashes: Splash[];
  hitSparks: HitSpark[];
  bladeTrail: BladePoint[];
  spawnTimer: number;
  difficulty: number;
  lastFrameTime: number;
  events: GameEvent[];
  screenShake: ScreenShake | null;
  scorePopups: ScorePopup[];
  comboFlash: number;
  slowMoTimer: number;
}

export const FRUIT_COLORS: Record<FruitType, { outer: string; inner: string; juice: string }> = {
  watermelon: { outer: '#2d5a27', inner: '#ff4d4d', juice: '#ff6b6b' },
  apple: { outer: '#cc0000', inner: '#ffffcc', juice: '#ff4444' },
  orange: { outer: '#ff8c00', inner: '#ffcc66', juice: '#ffaa33' },
  banana: { outer: '#ffe135', inner: '#fffacd', juice: '#fff44f' },
  kiwi: { outer: '#8B4513', inner: '#90EE90', juice: '#7CFC00' },
};

export const FRUIT_TYPES: FruitType[] = ['watermelon', 'apple', 'orange', 'banana', 'kiwi'];

// Physics constants (per-second rates, used with delta-time)
// Tuned so fruit arcs peak quickly and fall back down like Fruit Ninja.
export const GRAVITY = 960; // px/s²
export const MAX_LIVES = 3;
export const BLADE_TRAIL_LENGTH = 12;
export const BLADE_MIN_SPEED = 5;
export const COMBO_TIMEOUT = 500; // ms
export const SPAWN_INTERVAL_MIN = 1.5; // seconds (was 90 frames)
export const SPAWN_INTERVAL_MAX = 2.67; // seconds (was 160 frames)

// Per-second decay rates (converted from per-frame)
export const SLICED_OPACITY_DECAY = 0.72; // per second (was 0.012/frame * 60)
export const SPLASH_OPACITY_DECAY = 0.36; // per second (was 0.006/frame * 60)
export const PARTICLE_SHRINK_BASE = 0.97; // per-frame base, raised to (60*dt)
