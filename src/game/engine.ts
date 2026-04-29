import {
  GameState,
  ScaleConfig,
  Fruit,
  SlicedFruit,
  Bomb,
  Particle,
  Splash,
  Point,
  FRUIT_TYPES,
  FRUIT_COLORS,
  GRAVITY,
  MAX_LIVES,
  BLADE_TRAIL_LENGTH,
  BLADE_MIN_SPEED,
  COMBO_TIMEOUT,
  SPAWN_INTERVAL_MIN,
  SPAWN_INTERVAL_MAX,
  SLICED_OPACITY_DECAY,
  SPLASH_OPACITY_DECAY,
  PARTICLE_SHRINK_BASE,
  GameEvent,
} from './types';

let nextId = 0;

export function createInitialState(): GameState {
  const highScore = typeof window !== 'undefined'
    ? parseInt(localStorage.getItem('fruitNinjaHighScore') || '0', 10)
    : 0;

  return {
    status: 'start',
    countdownStart: 0,
    score: 0,
    highScore,
    lives: MAX_LIVES,
    combo: 0,
    comboTimer: 0,
    fruits: [],
    slicedFruits: [],
    bombs: [],
    particles: [],
    splashes: [],
    hitSparks: [],
    bladeTrail: [],
    spawnTimer: 1.0,
    difficulty: 1,
    lastFrameTime: Date.now(),
    events: [],
    screenShake: null,
    scorePopups: [],
    comboFlash: 0,
    slowMoTimer: 0,
  };
}

export function startCountdown(state: GameState): GameState {
  return {
    ...state,
    status: 'countdown',
    countdownStart: Date.now(),
  };
}

export function resetGame(state: GameState): GameState {
  return {
    ...state,
    status: 'playing',
    countdownStart: 0,
    score: 0,
    lives: MAX_LIVES,
    combo: 0,
    comboTimer: 0,
    fruits: [],
    slicedFruits: [],
    bombs: [],
    particles: [],
    splashes: [],
    hitSparks: [],
    bladeTrail: [],
    spawnTimer: 1.0,
    difficulty: 1,
    lastFrameTime: Date.now(),
    events: [],
    screenShake: null,
    scorePopups: [],
    comboFlash: 0,
    slowMoTimer: 0,
  };
}

export function updateGame(
  state: GameState,
  width: number,
  height: number,
  fingerTip: Point | null,
  scale: ScaleConfig
): GameState {
  if (state.status !== 'playing') return state;

  const now = Date.now();
  const rawDt = Math.min((now - state.lastFrameTime) / 1000, 0.05);
  const dt = rawDt * (state.slowMoTimer > 0 ? 0.35 : 1);

  const newState = { ...state, lastFrameTime: now, events: [] as GameEvent[] };
  newState.slowMoTimer = Math.max(0, state.slowMoTimer - rawDt);
  newState.comboFlash = Math.max(0, state.comboFlash - rawDt * 2.6);

  // Update blade trail
  updateBladeTrail(newState, fingerTip);

  // Spawn fruits
  newState.spawnTimer -= dt;
  if (newState.spawnTimer <= 0) {
    spawnWave(newState, width, height, scale);
    const minInterval = Math.max(SPAWN_INTERVAL_MIN, SPAWN_INTERVAL_MAX - newState.difficulty * 0.05);
    newState.spawnTimer = minInterval + Math.random() * (SPAWN_INTERVAL_MAX - minInterval);
    newState.difficulty += 0.1;
  }

  // Update fruits
  newState.fruits = newState.fruits.filter((f) => {
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.vy += GRAVITY * scale.scaleY * dt;
    f.rotation += f.rotationSpeed * dt;

    // Check if fruit fell off screen without being sliced
    if (f.y > height + 100 && !f.sliced) {
      f.offScreen = true;
      if (!f.sliced) {
        newState.lives--;
        if (newState.lives <= 0) {
          endGame(newState);
        }
      }
      return false;
    }

    return !f.sliced;
  });

  // Update bombs
  newState.bombs = newState.bombs.filter((b) => {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vy += GRAVITY * scale.scaleY * dt;
    b.rotation += b.rotationSpeed * dt;

    if (b.y > height + 100) {
      return false;
    }

    return !b.exploded;
  });

  // Check slicing
  checkSlicing(newState, width, height, scale);

  // Update sliced fruits
  newState.slicedFruits = newState.slicedFruits.filter((sf) => {
    sf.leftX += sf.leftVx * dt;
    sf.leftY += sf.leftVy * dt;
    sf.leftVy += GRAVITY * scale.scaleY * dt;
    sf.leftRotation += sf.leftRotationSpeed * dt;
    sf.rightX += sf.rightVx * dt;
    sf.rightY += sf.rightVy * dt;
    sf.rightVy += GRAVITY * scale.scaleY * dt;
    sf.rightRotation += sf.rightRotationSpeed * dt;
    sf.opacity -= SLICED_OPACITY_DECAY * dt;
    return sf.opacity > 0;
  });

  // Update particles
  newState.particles = newState.particles.filter((p) => {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += GRAVITY * 0.3 * scale.scaleY * dt;
    p.life -= dt;
    p.radius *= Math.pow(PARTICLE_SHRINK_BASE, 60 * dt);
    return p.life > 0 && p.radius > 0.3;
  });

  // Update splashes (fade out slowly)
  newState.splashes = newState.splashes.filter((s) => {
    s.opacity -= SPLASH_OPACITY_DECAY * dt;
    return s.opacity > 0;
  });

  newState.hitSparks = newState.hitSparks.filter((spark) => {
    spark.age += rawDt;
    return spark.age < spark.maxAge;
  });

  // Update screen shake
  if (newState.screenShake) {
    newState.screenShake.elapsed += dt;
    if (newState.screenShake.elapsed >= newState.screenShake.duration) {
      newState.screenShake = null;
    }
  }

  // Update score popups
  newState.scorePopups = newState.scorePopups.filter((p) => {
    p.age += dt;
    p.y -= 80 * dt; // float upward
    return p.age < p.maxAge;
  });

  // Combo timeout
  if (newState.combo > 0 && Date.now() - newState.comboTimer > COMBO_TIMEOUT) {
    newState.combo = 0;
  }

  return newState;
}

function updateBladeTrail(state: GameState, fingerTip: Point | null) {
  const now = Date.now();

  if (fingerTip) {
    state.bladeTrail.push({ x: fingerTip.x, y: fingerTip.y, time: now });
  }

  // Remove old points
  state.bladeTrail = state.bladeTrail.filter((p) => now - p.time < 150);

  // Keep trail length limited
  if (state.bladeTrail.length > BLADE_TRAIL_LENGTH) {
    state.bladeTrail = state.bladeTrail.slice(-BLADE_TRAIL_LENGTH);
  }
}

function spawnWave(state: GameState, width: number, height: number, scale: ScaleConfig) {
  const s = scale.factor;
  const sy = scale.scaleY;
  const count = 1 + Math.floor(Math.random() * Math.min(3, 1 + state.difficulty * 0.3));
  const lateralSpeedMultiplier = Math.min(1 + state.difficulty * 0.025, 1.2);
  const apexOffset = Math.min(state.difficulty * 0.01, 0.08);

  for (let i = 0; i < count; i++) {
    // Spawn from the bottom and solve initial velocity so each fruit reaches
    // a random apex near the upper half of the screen before falling back down.
    const spawnX = width * 0.15 + Math.random() * width * 0.7;
    const spawnY = height + 50;
    const apexY = height * (0.22 + apexOffset + Math.random() * 0.16);
    const rise = Math.max(spawnY - apexY, height * 0.35);
    const gravity = GRAVITY * sy;
    const vy = -Math.sqrt(2 * gravity * rise);
    const timeToApex = Math.abs(vy) / gravity;
    const targetX = width * 0.2 + Math.random() * width * 0.6;
    const totalFlightTime = timeToApex * (1.85 + Math.random() * 0.16);
    const vx =
      (targetX - spawnX) / totalFlightTime +
      (Math.random() - 0.5) * 24 * scale.scaleX * lateralSpeedMultiplier;

    const fruit: Fruit = {
      id: nextId++,
      x: spawnX,
      y: spawnY,
      vx,
      vy,
      radius: (34 + Math.random() * 18) * s,
      type: FRUIT_TYPES[Math.floor(Math.random() * FRUIT_TYPES.length)],
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 6,
      sliced: false,
      offScreen: false,
    };

    state.fruits.push(fruit);
  }

  // Occasionally spawn a bomb
  if (Math.random() < 0.15 + state.difficulty * 0.02) {
    const spawnX = width * 0.2 + Math.random() * width * 0.6;
    const spawnY = height + 50;
    const apexY = height * (0.24 + apexOffset + Math.random() * 0.14);
    const rise = Math.max(spawnY - apexY, height * 0.35);
    const gravity = GRAVITY * sy;
    const bomb: Bomb = {
      id: nextId++,
      x: spawnX,
      y: spawnY,
      vx: (Math.random() - 0.5) * 220 * scale.scaleX * Math.min(lateralSpeedMultiplier, 1.15),
      vy: -Math.sqrt(2 * gravity * rise),
      radius: 30 * s,
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 4.8,
      offScreen: false,
      exploded: false,
    };
    state.bombs.push(bomb);
  }
}

function checkSlicing(state: GameState, width: number, height: number, scale: ScaleConfig) {
  if (state.bladeTrail.length < 2) return;

  const s = scale.factor;
  const trail = state.bladeTrail;
  const tip = trail[trail.length - 1];
  const prev = trail[trail.length - 2];

  const speed = Math.sqrt((tip.x - prev.x) ** 2 + (tip.y - prev.y) ** 2);
  if (speed < BLADE_MIN_SPEED) return;

  const sliceAngle = Math.atan2(tip.y - prev.y, tip.x - prev.x);

  // Check fruits
  for (const fruit of state.fruits) {
    if (fruit.sliced) continue;

    const dist = distSegmentToPoint(prev.x, prev.y, tip.x, tip.y, fruit.x, fruit.y);
    if (dist < fruit.radius + 15 * s) {
      fruit.sliced = true;

      // Create sliced fruit halves (velocities per-second)
      const perpX = Math.cos(sliceAngle + Math.PI / 2) * 120 * s;

      const slicedFruit: SlicedFruit = {
        id: fruit.id,
        type: fruit.type,
        x: fruit.x,
        y: fruit.y,
        radius: fruit.radius,
        rotation: fruit.rotation,
        leftX: fruit.x,
        leftY: fruit.y,
        leftVx: fruit.vx - perpX,
        leftVy: fruit.vy - 120 * s,
        leftRotation: fruit.rotation,
        leftRotationSpeed: -(6 + Math.random() * 6),
        rightX: fruit.x,
        rightY: fruit.y,
        rightVx: fruit.vx + perpX,
        rightVy: fruit.vy - 120 * s,
        rightRotation: fruit.rotation,
        rightRotationSpeed: 6 + Math.random() * 6,
        sliceAngle,
        opacity: 1,
      };

      state.slicedFruits.push(slicedFruit);

      // Spawn juice particles (velocities per-second, life in seconds)
      const colors = FRUIT_COLORS[fruit.type];
      for (let j = 0; j < 20; j++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = (180 + Math.random() * 380) * s;
        state.particles.push({
          x: fruit.x,
          y: fruit.y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd - 220 * s,
          radius: (2 + Math.random() * 5) * s,
          color: Math.random() > 0.5 ? colors.juice : colors.inner,
          life: 0.58 + Math.random() * 0.38,
          maxLife: 0.96,
        });
      }

      // Spawn juice splash
      const blobCount = 5 + Math.floor(Math.random() * 4);
      const blobs: { dx: number; dy: number; r: number }[] = [];
      for (let j = 0; j < blobCount; j++) {
        const spreadAngle = sliceAngle + (Math.random() - 0.5) * Math.PI;
        const blobDist = fruit.radius * 0.4 + Math.random() * fruit.radius * 1.2;
        blobs.push({
          dx: Math.cos(spreadAngle) * blobDist,
          dy: Math.sin(spreadAngle) * blobDist,
          r: (4 + Math.random() * 10) * s,
        });
      }
      state.splashes.push({
        x: fruit.x,
        y: fruit.y,
        color: colors.juice,
        radius: fruit.radius,
        opacity: 0.7,
        blobs,
        sliceAngle,
      });

      state.hitSparks.push({
        x: fruit.x,
        y: fruit.y,
        angle: sliceAngle,
        color: colors.inner,
        age: 0,
        maxAge: 0.12,
        size: fruit.radius * 1.35,
      });

      // Score
      state.combo++;
      state.comboTimer = Date.now();
      const points = 10 * state.combo;
      state.score += points;
      state.slowMoTimer = Math.max(state.slowMoTimer, state.combo > 1 ? 0.06 : 0.03);
      state.comboFlash = state.combo > 1 ? 0.55 : Math.max(state.comboFlash, 0.16);
      if (state.combo > 1) {
        state.screenShake = { intensity: 8 * s, duration: 0.12, elapsed: 0 };
      }

      // Score popup
      const popupText = state.combo > 1 ? `+${points} x${state.combo}` : `+${points}`;
      state.scorePopups.push({
        x: fruit.x,
        y: fruit.y - fruit.radius,
        text: popupText,
        color: state.combo > 1 ? '#ffcd75' : '#f4f4f4',
        age: 0,
        maxAge: 0.8,
      });

      // Events
      state.events.push({ type: 'slice', fruitType: fruit.type, combo: state.combo });
      if (state.combo > 1) state.events.push({ type: 'combo', combo: state.combo });
    }
  }

  // Check bombs
  for (const bomb of state.bombs) {
    if (bomb.exploded) continue;

    const dist = distSegmentToPoint(prev.x, prev.y, tip.x, tip.y, bomb.x, bomb.y);
    if (dist < bomb.radius + 15 * s) {
      bomb.exploded = true;

      // Explosion particles (velocities per-second, life in seconds)
      for (let j = 0; j < 25; j++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = (180 + Math.random() * 360) * s;
        state.particles.push({
          x: bomb.x,
          y: bomb.y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd - 120 * s,
          radius: (3 + Math.random() * 5) * s,
          color: ['#ff4400', '#ff8800', '#ffcc00', '#333'][Math.floor(Math.random() * 4)],
          life: 0.67 + Math.random() * 0.33,
          maxLife: 1.0,
        });
      }

      state.events.push({ type: 'bomb' });
      state.screenShake = { intensity: 18 * s, duration: 0.35, elapsed: 0 };
      endGame(state);
    }
  }
}

function distSegmentToPoint(ax: number, ay: number, bx: number, by: number, px: number, py: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - ax, py - ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function endGame(state: GameState) {
  state.status = 'gameover';
  if (state.score > state.highScore) {
    state.highScore = state.score;
    if (typeof window !== 'undefined') {
      localStorage.setItem('fruitNinjaHighScore', state.score.toString());
    }
  }
}
