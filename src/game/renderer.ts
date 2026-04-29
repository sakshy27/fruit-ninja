import {
  GameState,
  Fruit,
  SlicedFruit,
  Bomb,
  Particle,
  Splash,
  HitSpark,
  ScorePopup,
  BladePoint,
  FRUIT_COLORS,
  FruitType,
  ScaleConfig,
} from './types';

// Retro pixel palette
const P = {
  bgPrimary: '#1a1c2c',
  bgSecondary: '#262b44',
  bgCard: '#333c57',
  red: '#b13e53',
  orange: '#ef7d57',
  yellow: '#ffcd75',
  green: '#38b764',
  darkGreen: '#257953',
  blue: '#29adff',
  indigo: '#3b5dc9',
  purple: '#7e2553',
  pink: '#ff77a8',
  white: '#f4f4f4',
  light: '#a7b5c6',
  mid: '#5d6a7a',
  dark: '#3a4466',
};

// Pixel-perfect rendering helpers
function pixelRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function pixelBorder(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, thickness = 4) {
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.strokeRect(Math.round(x) + thickness / 2, Math.round(y) + thickness / 2, Math.round(w) - thickness, Math.round(h) - thickness);
}

export function drawGame(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  width: number,
  height: number,
  _scale?: ScaleConfig
) {
  ctx.clearRect(0, 0, width, height);

  // Scanline overlay on the game
  drawScanlines(ctx, width, height);

  // Apply screen shake offset to game elements (not HUD)
  let shakeX = 0;
  let shakeY = 0;
  if (state.screenShake) {
    const progress = state.screenShake.elapsed / state.screenShake.duration;
    const decay = 1 - progress;
    const amp = state.screenShake.intensity * decay;
    shakeX = (Math.random() * 2 - 1) * amp;
    shakeY = (Math.random() * 2 - 1) * amp;
  }

  ctx.save();
  ctx.translate(shakeX, shakeY);

  // Draw splashes (behind everything else)
  for (const splash of state.splashes) {
    drawSplash(ctx, splash);
  }

  for (const spark of state.hitSparks) {
    drawHitSpark(ctx, spark);
  }

  // Draw fruits
  for (const fruit of state.fruits) {
    if (!fruit.sliced && !fruit.offScreen) {
      drawFruit(ctx, fruit);
    }
  }

  // Draw sliced fruit halves
  for (const sf of state.slicedFruits) {
    drawSlicedFruit(ctx, sf);
  }

  // Draw bombs
  for (const bomb of state.bombs) {
    if (!bomb.exploded && !bomb.offScreen) {
      drawBomb(ctx, bomb);
    }
  }

  // Draw particles
  for (const p of state.particles) {
    drawParticle(ctx, p);
  }

  // Draw blade trail
  drawBladeTrail(ctx, state.bladeTrail);

  // Draw score popups
  for (const popup of state.scorePopups) {
    drawScorePopup(ctx, popup);
  }

  ctx.restore(); // Remove shake offset before HUD

  if (state.comboFlash > 0) {
    drawComboFlash(ctx, width, height, state.comboFlash);
  }

  // Draw HUD (stable, no shake)
  drawHUD(ctx, state, width);
}

function drawScanlines(ctx: CanvasRenderingContext2D, width: number, height: number) {
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
  for (let y = 0; y < height; y += 4) {
    ctx.fillRect(0, y, width, 2);
  }
  ctx.restore();
}

function drawFruit(ctx: CanvasRenderingContext2D, fruit: Fruit) {
  const colors = FRUIT_COLORS[fruit.type];
  ctx.save();
  ctx.translate(Math.round(fruit.x), Math.round(fruit.y));
  ctx.rotate(fruit.rotation);

  // Drop shadow
  ctx.beginPath();
  ctx.arc(3, 3, fruit.radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fill();

  // Main fruit body (round)
  ctx.beginPath();
  ctx.arc(0, 0, fruit.radius, 0, Math.PI * 2);
  ctx.fillStyle = colors.outer;
  ctx.fill();

  // Pixel-art border (thick, dark)
  ctx.strokeStyle = P.dark;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Inner color circle
  ctx.beginPath();
  ctx.arc(0, 0, fruit.radius * 0.75, 0, Math.PI * 2);
  ctx.fillStyle = colors.inner;
  ctx.globalAlpha = 0.35;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Fruit-specific details
  drawFruitDetail(ctx, fruit.type, fruit.radius);

  // Pixel shine blocks (top-left)
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(-fruit.radius * 0.55, -fruit.radius * 0.55, 5, 5);
  ctx.fillRect(-fruit.radius * 0.35, -fruit.radius * 0.7, 4, 4);

  ctx.restore();
}

function drawFruitDetail(ctx: CanvasRenderingContext2D, type: FruitType, radius: number) {
  switch (type) {
    case 'watermelon':
      // Dark stripes curving over the round shape
      ctx.strokeStyle = '#1a3a15';
      ctx.lineWidth = 3;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.arc(i * radius * 0.35, 0, radius * 0.9, -Math.PI * 0.4, Math.PI * 0.4);
        ctx.stroke();
      }
      break;
    case 'banana':
      // Curved highlight
      ctx.beginPath();
      ctx.arc(0, -radius * 0.3, radius * 0.6, 0.4, Math.PI - 0.4);
      ctx.strokeStyle = '#d4a800';
      ctx.lineWidth = 3;
      ctx.stroke();
      // Tip dots
      ctx.fillStyle = '#8B6914';
      ctx.fillRect(-radius * 0.1, -radius * 0.8, 4, 4);
      ctx.fillRect(-radius * 0.05, radius * 0.7, 4, 4);
      break;
    case 'apple':
      // Stem
      ctx.fillStyle = '#4a2800';
      ctx.fillRect(-2, -radius - 6, 4, 10);
      // Leaf
      ctx.fillStyle = P.green;
      ctx.beginPath();
      ctx.ellipse(6, -radius - 2, 7, 4, 0.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'orange':
      // Navel dot
      ctx.beginPath();
      ctx.arc(0, radius * 0.3, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#cc7000';
      ctx.fill();
      // Texture dots
      ctx.fillStyle = 'rgba(200, 120, 0, 0.3)';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.5;
        ctx.fillRect(Math.cos(a) * radius * 0.45 - 1.5, Math.sin(a) * radius * 0.45 - 1.5, 3, 3);
      }
      break;
    case 'kiwi':
      // Fuzzy texture pixel dots around edge
      ctx.fillStyle = '#6B3710';
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const r = radius * 0.7;
        ctx.fillRect(Math.cos(angle) * r - 1.5, Math.sin(angle) * r - 1.5, 3, 3);
      }
      // Inner seed ring
      ctx.fillStyle = '#2d5a27';
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const r = radius * 0.35;
        ctx.fillRect(Math.cos(angle) * r - 1, Math.sin(angle) * r - 1, 3, 3);
      }
      break;
  }
}

function drawSlicedFruit(ctx: CanvasRenderingContext2D, sf: SlicedFruit) {
  const colors = FRUIT_COLORS[sf.type];

  ctx.save();
  ctx.globalAlpha = sf.opacity;

  // Left half (semi-circle)
  ctx.save();
  ctx.translate(Math.round(sf.leftX), Math.round(sf.leftY));
  ctx.rotate(sf.leftRotation);
  drawSliceSmear(ctx, sf.leftVx, sf.leftVy, sf.radius, sf.opacity, colors.juice);
  ctx.beginPath();
  ctx.arc(0, 0, sf.radius, sf.sliceAngle + Math.PI / 2, sf.sliceAngle + Math.PI * 1.5);
  ctx.closePath();
  ctx.fillStyle = colors.outer;
  ctx.fill();
  ctx.strokeStyle = P.dark;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Inner flesh
  ctx.beginPath();
  ctx.arc(0, 0, sf.radius * 0.82, sf.sliceAngle + Math.PI / 2, sf.sliceAngle + Math.PI * 1.5);
  ctx.closePath();
  ctx.fillStyle = colors.inner;
  ctx.fill();
  if (sf.type === 'watermelon') {
    ctx.fillStyle = '#1a1a1a';
    for (let i = 0; i < 3; i++) {
      const a = sf.sliceAngle + Math.PI + (i - 1) * 0.4;
      ctx.fillRect(Math.cos(a) * sf.radius * 0.4 - 2, Math.sin(a) * sf.radius * 0.4 - 2, 4, 4);
    }
  }
  ctx.restore();

  // Right half (semi-circle)
  ctx.save();
  ctx.translate(Math.round(sf.rightX), Math.round(sf.rightY));
  ctx.rotate(sf.rightRotation);
  drawSliceSmear(ctx, sf.rightVx, sf.rightVy, sf.radius, sf.opacity, colors.juice);
  ctx.beginPath();
  ctx.arc(0, 0, sf.radius, sf.sliceAngle - Math.PI / 2, sf.sliceAngle + Math.PI / 2);
  ctx.closePath();
  ctx.fillStyle = colors.outer;
  ctx.fill();
  ctx.strokeStyle = P.dark;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, sf.radius * 0.82, sf.sliceAngle - Math.PI / 2, sf.sliceAngle + Math.PI / 2);
  ctx.closePath();
  ctx.fillStyle = colors.inner;
  ctx.fill();
  if (sf.type === 'watermelon') {
    ctx.fillStyle = '#1a1a1a';
    for (let i = 0; i < 3; i++) {
      const a = sf.sliceAngle + (i - 1) * 0.4;
      ctx.fillRect(Math.cos(a) * sf.radius * 0.4 - 2, Math.sin(a) * sf.radius * 0.4 - 2, 4, 4);
    }
  }
  ctx.restore();

  ctx.restore();
}

function drawBomb(ctx: CanvasRenderingContext2D, bomb: Bomb) {
  ctx.save();
  ctx.translate(Math.round(bomb.x), Math.round(bomb.y));
  ctx.rotate(bomb.rotation);

  // Shadow
  ctx.beginPath();
  ctx.arc(3, 3, bomb.radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fill();

  // Bomb body (round)
  ctx.beginPath();
  ctx.arc(0, 0, bomb.radius, 0, Math.PI * 2);
  ctx.fillStyle = '#1a1a1a';
  ctx.fill();
  ctx.strokeStyle = P.dark;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Highlight
  ctx.beginPath();
  ctx.arc(-bomb.radius * 0.25, -bomb.radius * 0.25, bomb.radius * 0.25, 0, Math.PI * 2);
  ctx.fillStyle = '#333';
  ctx.fill();

  // Fuse
  ctx.beginPath();
  ctx.moveTo(0, -bomb.radius);
  ctx.quadraticCurveTo(bomb.radius * 0.5, -bomb.radius * 1.4, bomb.radius * 0.3, -bomb.radius * 1.7);
  ctx.strokeStyle = '#8B4513';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Spark
  const sparkOn = Math.random() > 0.3;
  if (sparkOn) {
    ctx.fillStyle = P.yellow;
    ctx.fillRect(bomb.radius * 0.3 - 3, -bomb.radius * 1.7 - 6, 6, 6);
    ctx.fillStyle = P.orange;
    ctx.fillRect(bomb.radius * 0.3 - 5, -bomb.radius * 1.7 - 3, 4, 4);
    ctx.fillRect(bomb.radius * 0.3 + 3, -bomb.radius * 1.7 - 3, 4, 4);
  }

  // X mark
  ctx.strokeStyle = P.red;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-bomb.radius * 0.35, -bomb.radius * 0.35);
  ctx.lineTo(bomb.radius * 0.35, bomb.radius * 0.35);
  ctx.moveTo(bomb.radius * 0.35, -bomb.radius * 0.35);
  ctx.lineTo(-bomb.radius * 0.35, bomb.radius * 0.35);
  ctx.stroke();

  ctx.restore();
}

function drawParticle(ctx: CanvasRenderingContext2D, p: Particle) {
  ctx.save();
  ctx.globalAlpha = p.life / p.maxLife;
  // Square pixel particles
  const size = Math.round(p.radius * 2);
  ctx.fillStyle = p.color;
  ctx.fillRect(Math.round(p.x) - size / 2, Math.round(p.y) - size / 2, size, size);
  ctx.restore();
}

function drawHitSpark(ctx: CanvasRenderingContext2D, spark: HitSpark) {
  const progress = spark.age / spark.maxAge;
  const alpha = 1 - progress;
  const length = spark.size * (0.9 + progress * 0.55);
  const width = Math.max(2, spark.size * 0.14 * alpha);

  ctx.save();
  ctx.translate(Math.round(spark.x), Math.round(spark.y));
  ctx.rotate(spark.angle);

  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  ctx.beginPath();
  ctx.moveTo(-length * 0.12, -width);
  ctx.lineTo(length * 0.72, 0);
  ctx.lineTo(-length * 0.12, width);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = `rgba(255, 205, 117, ${alpha * 0.7})`;
  ctx.beginPath();
  ctx.moveTo(-length * 0.2, -width * 1.8);
  ctx.lineTo(length * 0.28, 0);
  ctx.lineTo(-length * 0.2, width * 1.8);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = spark.color;
  ctx.fillRect(-3, -3, 6, 6);

  ctx.restore();
}

function drawScorePopup(ctx: CanvasRenderingContext2D, popup: ScorePopup) {
  const progress = popup.age / popup.maxAge;
  const alpha = 1 - progress;
  const scale = 1 + progress * 0.3; // slight grow as it fades

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(Math.round(popup.x), Math.round(popup.y));
  ctx.scale(scale, scale);

  // Shadow
  ctx.font = '16px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillText(popup.text, 2, 2);

  // Text
  ctx.fillStyle = popup.color;
  ctx.fillText(popup.text, 0, 0);

  ctx.restore();
}

function drawSplash(ctx: CanvasRenderingContext2D, splash: Splash) {
  ctx.save();
  ctx.globalAlpha = splash.opacity;

  // Central splat
  ctx.fillStyle = splash.color;
  const cx = Math.round(splash.x);
  const cy = Math.round(splash.y);
  const centralSize = Math.round(splash.radius * 0.6);
  ctx.fillRect(cx - centralSize / 2, cy - centralSize / 2, centralSize, centralSize);

  // Splatter blobs - pixel rectangles for retro look
  for (const blob of splash.blobs) {
    const bx = Math.round(splash.x + blob.dx);
    const by = Math.round(splash.y + blob.dy);
    const size = Math.round(blob.r);
    ctx.fillRect(bx - size / 2, by - size / 2, size, size);
  }

  // Directional streak along slice angle
  const streakLen = splash.radius * 1.5;
  for (let i = -2; i <= 2; i++) {
    const offset = i * 4;
    const perpX = Math.cos(splash.sliceAngle + Math.PI / 2) * offset;
    const perpY = Math.sin(splash.sliceAngle + Math.PI / 2) * offset;
    const sx = Math.round(splash.x + perpX - Math.cos(splash.sliceAngle) * streakLen * 0.3);
    const sy = Math.round(splash.y + perpY - Math.sin(splash.sliceAngle) * streakLen * 0.3);
    const ex = Math.round(splash.x + perpX + Math.cos(splash.sliceAngle) * streakLen * 0.3);
    const ey = Math.round(splash.y + perpY + Math.sin(splash.sliceAngle) * streakLen * 0.3);
    const w = Math.max(2, 4 - Math.abs(i));
    ctx.fillRect(sx, sy - w / 2, ex - sx || w, ey - sy || w);
  }

  ctx.restore();
}

function drawSliceSmear(
  ctx: CanvasRenderingContext2D,
  vx: number,
  vy: number,
  radius: number,
  opacity: number,
  color: string
) {
  const speed = Math.hypot(vx, vy);
  if (speed < 80) return;

  const dx = vx / speed;
  const dy = vy / speed;
  const nx = -dy;
  const ny = dx;
  const length = Math.min(radius * 1.5, speed * 0.018);
  const width = radius * 0.24;

  ctx.fillStyle = `rgba(255,255,255,${opacity * 0.18})`;
  ctx.beginPath();
  ctx.moveTo(-dx * length * 0.1 + nx * width, -dy * length * 0.1 + ny * width);
  ctx.lineTo(-dx * length * 1.1, -dy * length * 1.1);
  ctx.lineTo(-dx * length * 0.1 - nx * width, -dy * length * 0.1 - ny * width);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = `rgba(255,255,255,${opacity * 0.1})`;
  ctx.fillRect(-dx * length * 0.9 - 2, -dy * length * 0.9 - 2, 4, 4);
  ctx.fillStyle = `rgba(255,255,255,${opacity * 0.08})`;
  ctx.fillRect(-dx * length * 0.55 - 2, -dy * length * 0.55 - 2, 4, 4);

  ctx.fillStyle = `rgba(255,255,255,${opacity * 0.12})`;
  ctx.fill();
  ctx.fillStyle = `rgba(255,205,117,${opacity * 0.12})`;
  ctx.beginPath();
  ctx.moveTo(-dx * length * 0.08 + nx * width * 0.55, -dy * length * 0.08 + ny * width * 0.55);
  ctx.lineTo(-dx * length * 0.78, -dy * length * 0.78);
  ctx.lineTo(-dx * length * 0.08 - nx * width * 0.55, -dy * length * 0.08 - ny * width * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = color;
}

function drawComboFlash(ctx: CanvasRenderingContext2D, width: number, height: number, amount: number) {
  const alpha = Math.min(amount * 0.16, 0.16);
  ctx.save();
  const glow = ctx.createRadialGradient(width / 2, height * 0.25, 40, width / 2, height * 0.25, width * 0.6);
  glow.addColorStop(0, `rgba(255, 205, 117, ${alpha})`);
  glow.addColorStop(0.45, `rgba(255, 119, 168, ${alpha * 0.55})`);
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function drawBladeTrail(ctx: CanvasRenderingContext2D, trail: BladePoint[]) {
  if (trail.length < 2) return;

  const now = Date.now();

  ctx.save();

  for (let i = 1; i < trail.length; i++) {
    const age = now - trail[i].time;
    const maxAge = 150;
    if (age > maxAge) continue;

    const alpha = 1 - age / maxAge;
    const prev = trail[i - 1];
    const curr = trail[i];
    const segmentLength = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    if (segmentLength < 1) continue;

    const progress = i / (trail.length - 1);
    const dx = (curr.x - prev.x) / segmentLength;
    const dy = (curr.y - prev.y) / segmentLength;
    const nx = -dy;
    const ny = dx;

    const bodyWidth = (1 - progress) * 10 + 5;
    const tailLength = Math.min(segmentLength * 0.55, 12);
    const tipLength = Math.min(segmentLength * 0.95 + 10, 28);

    const tailX = prev.x - dx * tailLength;
    const tailY = prev.y - dy * tailLength;
    const tipX = curr.x + dx * tipLength;
    const tipY = curr.y + dy * tipLength;

    const glowWidth = bodyWidth * 1.9;
    ctx.fillStyle = `rgba(255, 205, 117, ${alpha * 0.14})`;
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(prev.x + nx * glowWidth, prev.y + ny * glowWidth);
    ctx.lineTo(curr.x + nx * glowWidth * 0.65, curr.y + ny * glowWidth * 0.65);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(curr.x - nx * glowWidth * 0.65, curr.y - ny * glowWidth * 0.65);
    ctx.lineTo(prev.x - nx * glowWidth, prev.y - ny * glowWidth);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = `rgba(244, 244, 244, ${alpha * 0.97})`;
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(prev.x + nx * bodyWidth, prev.y + ny * bodyWidth);
    ctx.lineTo(curr.x + nx * bodyWidth * 0.42, curr.y + ny * bodyWidth * 0.42);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(curr.x - nx * bodyWidth * 0.42, curr.y - ny * bodyWidth * 0.42);
    ctx.lineTo(prev.x - nx * bodyWidth, prev.y - ny * bodyWidth);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.beginPath();
    ctx.moveTo(prev.x + nx * bodyWidth * 0.18, prev.y + ny * bodyWidth * 0.18);
    ctx.lineTo(curr.x + nx * bodyWidth * 0.08, curr.y + ny * bodyWidth * 0.08);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(curr.x - nx * bodyWidth * 0.12, curr.y - ny * bodyWidth * 0.12);
    ctx.closePath();
    ctx.fill();
  }

  const tip = trail[trail.length - 1];
  const tipAge = now - tip.time;
  if (tipAge <= 150) {
    const alpha = 1 - tipAge / 150;
    ctx.fillStyle = `rgba(255, 205, 117, ${alpha * 0.18})`;
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(244, 244, 244, ${alpha})`;
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawHUD(ctx: CanvasRenderingContext2D, state: GameState, width: number) {
  if (state.status !== 'playing' && state.status !== 'paused') return;

  ctx.save();

  // Score bar background
  pixelRect(ctx, 10, 10, 220, 56, 'rgba(26, 28, 44, 0.85)');
  pixelBorder(ctx, 10, 10, 220, 56, P.dark, 3);

  // Score label
  ctx.font = '10px "Press Start 2P", monospace';
  ctx.fillStyle = P.mid;
  ctx.textAlign = 'left';
  ctx.fillText('SCORE', 22, 30);

  // Score value
  ctx.font = '20px "Press Start 2P", monospace';
  ctx.fillStyle = P.yellow;
  ctx.fillText(`${state.score}`, 22, 54);

  // Lives container
  const livesW = 130;
  pixelRect(ctx, width - livesW - 10, 10, livesW, 56, 'rgba(26, 28, 44, 0.85)');
  pixelBorder(ctx, width - livesW - 10, 10, livesW, 56, P.dark, 3);

  ctx.font = '10px "Press Start 2P", monospace';
  ctx.fillStyle = P.mid;
  ctx.textAlign = 'center';
  ctx.fillText('LIVES', width - livesW / 2 - 10, 30);

  // Pixel hearts
  for (let i = 0; i < 3; i++) {
    const hx = width - livesW + 10 + i * 38;
    const hy = 40;
    if (i < state.lives) {
      drawPixelHeart(ctx, hx, hy, P.red);
    } else {
      drawPixelHeart(ctx, hx, hy, P.dark);
    }
  }

  // Combo display
  if (state.combo > 1) {
    const comboW = 160;
    pixelRect(ctx, width / 2 - comboW / 2, 10, comboW, 44, 'rgba(26, 28, 44, 0.85)');
    pixelBorder(ctx, width / 2 - comboW / 2, 10, comboW, 44, P.yellow, 3);

    ctx.font = '18px "Press Start 2P", monospace';
    ctx.fillStyle = P.yellow;
    ctx.textAlign = 'center';
    ctx.fillText(`x${state.combo} COMBO`, width / 2, 40);
  }

  ctx.restore();
}

export function drawPausedOverlay(ctx: CanvasRenderingContext2D, width: number, height: number, holdProgress = 0) {
  ctx.fillStyle = 'rgba(26, 28, 44, 0.45)';
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.textAlign = 'center';

  ctx.font = '34px "Press Start 2P", monospace';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText('PAUSED', width / 2 + 3, height / 2 - 18 + 3);
  ctx.fillStyle = P.yellow;
  ctx.fillText('PAUSED', width / 2, height / 2 - 18);

  ctx.font = '10px "Press Start 2P", monospace';
  ctx.fillStyle = P.light;
  ctx.fillText('HOLD PALM TO RESUME', width / 2, height / 2 + 26);

  const barW = 220;
  const barH = 16;
  const barX = width / 2 - barW / 2;
  const barY = height / 2 + 46;
  pixelRect(ctx, barX, barY, barW, barH, 'rgba(26, 28, 44, 0.9)');
  pixelBorder(ctx, barX, barY, barW, barH, P.dark, 2);
  pixelRect(ctx, barX + 3, barY + 3, Math.max(0, (barW - 6) * holdProgress), barH - 6, P.green);

  ctx.restore();
}

function drawPixelHeart(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  // Pixel heart shape (5x5 grid, each pixel = 4px)
  const s = 3;
  // Row 1
  ctx.fillRect(x + s, y, s, s);
  ctx.fillRect(x + 2 * s, y, s, s);
  ctx.fillRect(x + 4 * s, y, s, s);
  ctx.fillRect(x + 5 * s, y, s, s);
  // Row 2
  for (let i = 0; i < 7; i++) ctx.fillRect(x + i * s, y + s, s, s);
  // Row 3
  for (let i = 0; i < 7; i++) ctx.fillRect(x + i * s, y + 2 * s, s, s);
  // Row 4
  for (let i = 1; i < 6; i++) ctx.fillRect(x + i * s, y + 3 * s, s, s);
  // Row 5
  for (let i = 2; i < 5; i++) ctx.fillRect(x + i * s, y + 4 * s, s, s);
  // Row 6
  ctx.fillRect(x + 3 * s, y + 5 * s, s, s);
}

export function drawStartScreen(ctx: CanvasRenderingContext2D, width: number, height: number, _scale?: ScaleConfig) {
  // Dark overlay
  ctx.fillStyle = 'rgba(26, 28, 44, 0.85)';
  ctx.fillRect(0, 0, width, height);

  // Scanlines on overlay
  drawScanlines(ctx, width, height);

  ctx.save();
  ctx.textAlign = 'center';

  // Title with pixel shadow
  ctx.font = '40px "Press Start 2P", monospace';
  // Shadow
  ctx.fillStyle = P.red;
  ctx.fillText('FRUIT', width / 2 + 4, height / 2 - 90 + 4);
  ctx.fillText('NINJA', width / 2 + 4, height / 2 - 40 + 4);
  // Main
  ctx.fillStyle = P.yellow;
  ctx.fillText('FRUIT', width / 2, height / 2 - 90);
  ctx.fillText('NINJA', width / 2, height / 2 - 40);

  // Subtitle
  ctx.font = '12px "Press Start 2P", monospace';
  ctx.fillStyle = P.blue;
  ctx.letterSpacing = '4px';
  ctx.fillText('HAND TRACKING EDITION', width / 2, height / 2 + 10);

  // Instructions in pixel box
  const boxW = 400;
  const boxH = 80;
  const boxX = width / 2 - boxW / 2;
  const boxY = height / 2 + 30;
  pixelRect(ctx, boxX, boxY, boxW, boxH, P.bgSecondary);
  pixelBorder(ctx, boxX, boxY, boxW, boxH, P.dark, 3);

  ctx.font = '11px "Press Start 2P", monospace';
  ctx.fillStyle = P.light;
  ctx.fillText('SWIPE HAND TO SLICE', width / 2, boxY + 30);
  ctx.fillStyle = P.red;
  ctx.fillText('AVOID THE BOMBS!', width / 2, boxY + 56);

  // Blinking start prompt
  const pulse = Math.floor(Date.now() / 600) % 2 === 0;
  if (pulse) {
    ctx.font = '14px "Press Start 2P", monospace';
    ctx.fillStyle = P.green;
    ctx.fillText('SHOW HAND TO START', width / 2, height / 2 + 160);
  }

  ctx.restore();
}

export function drawCountdownScreen(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  countdownStart: number,
  _scale?: ScaleConfig
): boolean {
  const elapsed = Date.now() - countdownStart;
  const stepDuration = 900;
  const totalDuration = stepDuration * 2;

  // Countdown finished
  if (elapsed >= totalDuration) return true;

  // No overlay — just the webcam feed behind the countdown

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const stepIndex = Math.floor(elapsed / stepDuration);
  const withinStep = (elapsed % stepDuration) / stepDuration;
  const scale = 1 + (1 - withinStep) * 0.35;
  const prompt = stepIndex === 0 ? 'READY?' : 'GO';

  ctx.translate(width / 2, height / 2);
  ctx.scale(scale, scale);

  // Prompt shadow
  ctx.font = '48px "Press Start 2P", monospace';
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fillText(prompt, 4, 4);

  // Prompt
  ctx.fillStyle = stepIndex === 0 ? P.yellow : P.green;
  ctx.fillText(prompt, 0, 0);

  ctx.restore();

  return false;
}

export function drawGameOverScreen(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  score: number,
  highScore: number,
  _scale?: ScaleConfig
) {
  ctx.fillStyle = 'rgba(26, 28, 44, 0.88)';
  ctx.fillRect(0, 0, width, height);

  drawScanlines(ctx, width, height);

  ctx.save();
  ctx.textAlign = 'center';

  // GAME OVER with pixel shadow
  ctx.font = '40px "Press Start 2P", monospace';
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillText('GAME', width / 2 + 4, height / 2 - 70 + 4);
  ctx.fillText('OVER', width / 2 + 4, height / 2 - 20 + 4);
  ctx.fillStyle = P.red;
  ctx.fillText('GAME', width / 2, height / 2 - 70);
  ctx.fillText('OVER', width / 2, height / 2 - 20);

  // Score box
  const boxW = 300;
  const boxH = 90;
  const boxX = width / 2 - boxW / 2;
  const boxY = height / 2 + 10;
  pixelRect(ctx, boxX, boxY, boxW, boxH, P.bgSecondary);
  pixelBorder(ctx, boxX, boxY, boxW, boxH, P.dark, 3);

  ctx.font = '10px "Press Start 2P", monospace';
  ctx.fillStyle = P.mid;
  ctx.fillText('SCORE', width / 2, boxY + 24);

  ctx.font = '24px "Press Start 2P", monospace';
  ctx.fillStyle = P.yellow;
  ctx.fillText(`${score}`, width / 2, boxY + 52);

  ctx.font = '10px "Press Start 2P", monospace';
  ctx.fillStyle = P.mid;
  ctx.fillText(`HI-SCORE: ${highScore}`, width / 2, boxY + 76);

  // Blinking restart prompt
  const pulse = Math.floor(Date.now() / 600) % 2 === 0;
  if (pulse) {
    ctx.font = '12px "Press Start 2P", monospace';
    ctx.fillStyle = P.green;
    ctx.fillText('SHOW HAND TO PLAY AGAIN', width / 2, height / 2 + 150);
  }

  ctx.restore();
}
