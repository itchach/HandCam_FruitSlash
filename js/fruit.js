/**
 * fruit.js
 * Fruit & special object definitions, realistic launch physics,
 * recognizable canvas illustrations, and two-half splitting physics.
 */

export const FRUIT_CATALOG = [
  { id: 'apple', name: 'Apple', radius: 42, outer: '#ef233c', inner: '#fff3b0', juice: '#ff4d6d', stem: '#6f4518' },
  { id: 'watermelon', name: 'Watermelon', radius: 52, outer: '#2b9348', inner: '#ff2e55', juice: '#ff3b5c', stripe: '#134e26' },
  { id: 'orange', name: 'Orange', radius: 42, outer: '#ff7b00', inner: '#ffb703', juice: '#ff9500' },
  { id: 'banana', name: 'Banana', radius: 44, outer: '#ffd60a', inner: '#fff8d6', juice: '#ffe14d' },
  { id: 'strawberry', name: 'Strawberry', radius: 38, outer: '#e63946', inner: '#ff758f', juice: '#ff477e' },
  { id: 'pineapple', name: 'Pineapple', radius: 48, outer: '#e09f3e', inner: '#ffe066', juice: '#ffd166' },
  { id: 'coconut', name: 'Coconut', radius: 43, outer: '#5c3a21', inner: '#f8f9fa', juice: '#e2e8f0' },
  { id: 'grapes', name: 'Grapes', radius: 42, outer: '#7b2cbf', inner: '#c77dff', juice: '#9d4edd' },
];

export class FlyingObject {
  constructor({ x, y, vx, vy, gravity, kind, fruitDef }) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.gravity = gravity;
    this.kind = kind; // 'fruit' | 'golden' | 'multiplier' | 'bomb'
    this.fruitDef = fruitDef;
    this.radius =
      kind === 'bomb'
        ? 44
        : kind === 'golden' || kind === 'multiplier'
        ? 46
        : fruitDef.radius;

    this.rotation = Math.random() * Math.PI * 2;
    this.rotSpeed = (Math.random() - 0.5) * 0.08;
    this.sliced = false;
    this.enteredPlayfield = false;
    this.pulsePhase = Math.random() * Math.PI * 2;
  }

  update(dtScale) {
    this.x += this.vx * dtScale;
    this.y += this.vy * dtScale;
    this.vy += this.gravity * dtScale;
    this.rotation += this.rotSpeed * dtScale;
    this.pulsePhase += 0.1 * dtScale;

    if (this.vy < 0 || this.y < window.innerHeight * 0.88) {
      this.enteredPlayfield = true;
    }
  }

  isOffScreen(canvasHeight) {
    return this.y > canvasHeight + this.radius + 90 && this.vy > 0;
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rotation);

    if (this.kind === 'bomb') {
      drawBomb(ctx, this.radius, this.pulsePhase);
    } else if (this.kind === 'golden') {
      drawGoldenFruit(ctx, this.radius, this.pulsePhase);
    } else if (this.kind === 'multiplier') {
      drawMultiplierFruit(ctx, this.radius, this.pulsePhase);
    } else {
      drawStandardFruit(ctx, this.fruitDef);
    }

    ctx.restore();
  }
}

export class FruitHalf {
  constructor({ x, y, vx, vy, gravity, rotation, rotSpeed, side, sliceAngle, kind, fruitDef, radius }) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.gravity = gravity;
    this.rotation = rotation;
    this.rotSpeed = rotSpeed;
    this.side = side; // -1 or 1
    this.sliceAngle = sliceAngle;
    this.kind = kind;
    this.fruitDef = fruitDef;
    this.radius = radius;
    this.alpha = 1;
  }

  update(dtScale) {
    this.x += this.vx * dtScale;
    this.y += this.vy * dtScale;
    this.vy += this.gravity * dtScale;
    this.rotation += this.rotSpeed * dtScale;
    this.alpha = Math.max(0, this.alpha - 0.008 * dtScale);
  }

  draw(ctx) {
    if (this.alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.translate(this.x, this.y);
    ctx.rotate(this.sliceAngle);

    // Clip to left or right half along the slice cut
    ctx.beginPath();
    if (this.side < 0) {
      ctx.rect(-this.radius - 24, -this.radius - 24, this.radius + 24, (this.radius + 24) * 2);
    } else {
      ctx.rect(0, -this.radius - 24, this.radius + 24, (this.radius + 24) * 2);
    }
    ctx.clip();

    ctx.rotate(this.rotation - this.sliceAngle);

    if (this.kind === 'golden') {
      drawGoldenFruit(ctx, this.radius, 0);
    } else if (this.kind === 'multiplier') {
      drawMultiplierFruit(ctx, this.radius, 0);
    } else {
      drawStandardFruit(ctx, this.fruitDef);
    }

    // Draw bright inner flesh along the cut edge
    ctx.fillStyle = this.fruitDef ? this.fruitDef.inner : '#fff3b0';
    ctx.fillRect(-3, -this.radius * 0.85, 6, this.radius * 1.7);

    ctx.restore();
  }
}

export function spawnFlyingObject(canvasWidth, canvasHeight, difficulty = 0, forceKind = null) {
  const margin = Math.max(90, canvasWidth * 0.1);
  const x = margin + Math.random() * (canvasWidth - margin * 2);
  const y = canvasHeight + 60;

  // Aim generally toward the upper-center playable zone
  const targetX = canvasWidth * (0.22 + Math.random() * 0.56);
  const flightTime = 56 + Math.random() * 14; // frames to apex approx
  const gravity = 0.28 + difficulty * 0.04;

  const minPeak = canvasHeight * 0.16;
  const maxPeak = canvasHeight * 0.42;
  const peakY = minPeak + Math.random() * (maxPeak - minPeak);
  const riseDistance = y - peakY;
  const vy = -Math.sqrt(2 * gravity * riseDistance);

  const timeToApex = Math.abs(vy / gravity);
  const vx = (targetX - x) / (timeToApex * 1.25);

  let kind = forceKind;
  if (!kind) {
    const roll = Math.random();
    const bombChance = Math.min(0.22, 0.11 + difficulty * 0.08);
    if (roll < bombChance) {
      kind = 'bomb';
    } else if (roll < bombChance + 0.055) {
      kind = 'golden';
    } else if (roll < bombChance + 0.095) {
      kind = 'multiplier';
    } else {
      kind = 'fruit';
    }
  }

  const fruitDef = FRUIT_CATALOG[Math.floor(Math.random() * FRUIT_CATALOG.length)];

  return new FlyingObject({
    x,
    y,
    vx,
    vy,
    gravity,
    kind,
    fruitDef,
  });
}

/* ==========================================================================
   FRUIT & OBJECT VECTOR RENDERERS
   ========================================================================== */

function drawStandardFruit(ctx, def) {
  const r = def.radius;

  switch (def.id) {
    case 'banana': {
      ctx.beginPath();
      ctx.moveTo(-r * 0.85, -r * 0.35);
      ctx.quadraticCurveTo(0, r * 0.95, r * 0.88, -r * 0.25);
      ctx.quadraticCurveTo(0, r * 0.28, -r * 0.85, -r * 0.35);
      ctx.closePath();
      ctx.fillStyle = def.outer;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ca8a04';
      ctx.stroke();
      break;
    }

    case 'watermelon': {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = def.outer;
      ctx.fill();
      // Stripes
      ctx.strokeStyle = def.stripe;
      ctx.lineWidth = 5;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.arc(i * 11, 0, r * 0.85, -Math.PI * 0.35, Math.PI * 0.35);
        ctx.stroke();
      }
      break;
    }

    case 'grapes': {
      const offsets = [
        [-14, -14], [0, -16], [14, -14],
        [-20, 0], [-6, 0], [8, 0], [20, 0],
        [-12, 14], [2, 14], [14, 12],
        [0, 26],
      ];
      offsets.forEach(([ox, oy]) => {
        ctx.beginPath();
        ctx.arc(ox, oy, 11.5, 0, Math.PI * 2);
        ctx.fillStyle = def.outer;
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.beginPath();
        ctx.arc(ox - 3, oy - 3, 3.2, 0, Math.PI * 2);
        ctx.fill();
      });
      // Stem
      ctx.strokeStyle = '#6f4518';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(4, -38);
      ctx.stroke();
      break;
    }

    case 'pineapple': {
      // Crown leaves
      ctx.fillStyle = '#2b9348';
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 7, -r * 0.55);
        ctx.lineTo(i * 13, -r * 1.15);
        ctx.lineTo(i * 7 + 8, -r * 0.55);
        ctx.closePath();
        ctx.fill();
      }
      // Body
      ctx.beginPath();
      ctx.ellipse(0, 4, r * 0.72, r * 0.88, 0, 0, Math.PI * 2);
      ctx.fillStyle = def.outer;
      ctx.fill();
      ctx.strokeStyle = '#9c6615';
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    }

    case 'strawberry': {
      ctx.beginPath();
      ctx.moveTo(0, r);
      ctx.bezierCurveTo(r * 1.1, r * 0.25, r * 0.9, -r * 0.85, 0, -r * 0.72);
      ctx.bezierCurveTo(-r * 0.9, -r * 0.85, -r * 1.1, r * 0.25, 0, r);
      ctx.closePath();
      ctx.fillStyle = def.outer;
      ctx.fill();
      // Seeds
      ctx.fillStyle = '#ffd166';
      [[-10, -10], [10, -10], [-14, 6], [0, 4], [14, 6], [-6, 20], [6, 20]].forEach(([sx, sy]) => {
        ctx.beginPath();
        ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      });
      // Leaf cap
      ctx.fillStyle = '#2b9348';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.7, 18, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'coconut': {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = def.outer;
      ctx.fill();
      ctx.fillStyle = '#3b2313';
      [[-10, -8], [8, -10], [0, 6]].forEach(([cx, cy]) => {
        ctx.beginPath();
        ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }

    case 'orange': {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = def.outer;
      ctx.fill();
      ctx.fillStyle = '#2b9348';
      ctx.beginPath();
      ctx.ellipse(10, -r + 2, 10, 5, -0.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'apple':
    default: {
      ctx.beginPath();
      ctx.arc(0, 2, r * 0.94, 0, Math.PI * 2);
      ctx.fillStyle = def.outer;
      ctx.fill();
      // Stem & leaf
      ctx.strokeStyle = '#6f4518';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.78);
      ctx.lineTo(3, -r * 1.1);
      ctx.stroke();
      ctx.fillStyle = '#38b000';
      ctx.beginPath();
      ctx.ellipse(12, -r * 0.9, 11, 5, -0.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  // Glossy highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.3, -r * 0.3, r * 0.24, r * 0.12, -0.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawGoldenFruit(ctx, r, pulse) {
  // Fast outer halo
  ctx.fillStyle = 'rgba(255, 209, 102, 0.24)';
  ctx.beginPath();
  ctx.arc(0, 0, r + 10 + Math.sin(pulse * 2) * 3, 0, Math.PI * 2);
  ctx.fill();

  const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, 4, 0, 0, r);
  grad.addColorStop(0, '#fffbe6');
  grad.addColorStop(0.5, '#ffd166');
  grad.addColorStop(1, '#ff9f1c');

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 3;
  ctx.strokeStyle = '#fff';
  ctx.stroke();

  // Star emblem
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', 0, 1);
}

function drawMultiplierFruit(ctx, r, pulse) {
  ctx.fillStyle = 'rgba(0, 245, 212, 0.24)';
  ctx.beginPath();
  ctx.arc(0, 0, r + 10 + Math.sin(pulse * 2) * 3, 0, Math.PI * 2);
  ctx.fill();

  const grad = ctx.createLinearGradient(-r, -r, r, r);
  grad.addColorStop(0, '#00f5d4');
  grad.addColorStop(1, '#ff2e93');

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('2X', 0, 2);
}

function drawBomb(ctx, r, pulse) {
  ctx.fillStyle = 'rgba(255, 40, 60, 0.22)';
  ctx.beginPath();
  ctx.arc(0, 0, r + 9 + Math.sin(pulse * 3) * 3, 0, Math.PI * 2);
  ctx.fill();

  // Metallic bomb sphere
  const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 6, 0, 0, r);
  grad.addColorStop(0, '#4b5563');
  grad.addColorStop(0.65, '#1f2937');
  grad.addColorStop(1, '#090b12');

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#ef4444';
  ctx.stroke();

  // Fuse
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(r * 0.45, -r * 0.65);
  ctx.quadraticCurveTo(r * 0.78, -r * 1.05, r * 1.0, -r * 0.85);
  ctx.stroke();

  // Glowing spark
  ctx.fillStyle = Math.sin(pulse * 4) > 0 ? '#ffd166' : '#ff3b5c';
  ctx.beginPath();
  ctx.arc(r * 1.0, -r * 0.85, 7, 0, Math.PI * 2);
  ctx.fill();

  // Warning X / Skull badge
  ctx.fillStyle = '#ff3b5c';
  ctx.font = 'bold 28px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('💣', 0, 2);
}
