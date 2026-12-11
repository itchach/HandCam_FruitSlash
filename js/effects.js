/**
 * effects.js
 * Index fingertip blade cursor, fading neon slicing trail, juice splashes,
 * particle bursts, slash flashes, bomb explosions, and score popups.
 */

export class EffectsManager {
  constructor() {
    this.trail = []; // { x, y, life, maxLife }
    this.particles = [];
    this.splashes = [];
    this.slashes = [];
    this.popups = [];
  }

  clear() {
    this.trail.length = 0;
    this.particles.length = 0;
    this.splashes.length = 0;
    this.slashes.length = 0;
    this.popups.length = 0;
  }

  addTrailPoint(x, y, speed) {
    this.trail.push({ x, y, life: 1.0 });
    if (this.trail.length > 22) {
      this.trail.shift();
    }

    // Emit sparks on fast index-finger movement
    if (speed > 18) {
      const count = Math.min(3, Math.floor(speed / 16));
      for (let i = 0; i < count; i++) {
        this.particles.push({
          x: x + (Math.random() - 0.5) * 8,
          y: y + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * 3,
          vy: (Math.random() - 0.5) * 3,
          radius: 2 + Math.random() * 2.5,
          color: Math.random() > 0.5 ? '#00f5d4' : '#ffffff',
          life: 1,
          decay: 0.06,
          gravity: 0.02,
        });
      }
    }
  }

  spawnSliceBurst(x, y, color, sliceAngle) {
    // Sharp slash flash line
    this.slashes.push({
      x,
      y,
      angle: sliceAngle,
      length: 130,
      life: 1.0,
      color: '#ffffff',
    });

    // Juice splash ring
    this.splashes.push({
      x,
      y,
      radius: 14,
      maxRadius: 68,
      color,
      life: 1.0,
    });

    // Juice droplets
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 7.5;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 1.5,
        radius: 3 + Math.random() * 5,
        color,
        life: 1.0,
        decay: 0.022 + Math.random() * 0.02,
        gravity: 0.18,
      });
    }
  }

  spawnBombExplosion(x, y) {
    this.splashes.push({
      x,
      y,
      radius: 20,
      maxRadius: 165,
      color: '#ff3b5c',
      life: 1.0,
    });

    for (let i = 0; i < 36; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 11;
      const colors = ['#ff3b5c', '#ff7b00', '#ffd166', '#ffffff'];
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        radius: 4 + Math.random() * 6,
        color: colors[i % colors.length],
        life: 1.0,
        decay: 0.02 + Math.random() * 0.015,
        gravity: 0.12,
      });
    }
  }

  spawnPopup(x, y, text, color = '#ffd166') {
    this.popups.push({
      x,
      y,
      text,
      color,
      life: 1.0,
      vy: -2.1,
    });
  }

  update(dtScale) {
    // Fade trail gradually
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].life -= 0.075 * dtScale;
      if (this.trail[i].life <= 0) {
        this.trail.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dtScale;
      p.y += p.vy * dtScale;
      p.vy += p.gravity * dtScale;
      p.life -= p.decay * dtScale;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const s = this.splashes[i];
      s.radius += (s.maxRadius - s.radius) * 0.18 * dtScale;
      s.life -= 0.045 * dtScale;
      if (s.life <= 0) this.splashes.splice(i, 1);
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const sl = this.slashes[i];
      sl.life -= 0.09 * dtScale;
      if (sl.life <= 0) this.slashes.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.y += pop.vy * dtScale;
      pop.life -= 0.022 * dtScale;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }
  }

  drawWorldEffects(ctx) {
    // Juice splashes
    for (const s of this.splashes) {
      ctx.save();
      ctx.globalAlpha = s.life * 0.55;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 6 * s.life;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Slash flashes
    for (const sl of this.slashes) {
      ctx.save();
      ctx.globalAlpha = sl.life;
      ctx.translate(sl.x, sl.y);
      ctx.rotate(sl.angle);
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.45)';
      ctx.lineWidth = 14 * sl.life;
      ctx.beginPath();
      ctx.moveTo(-sl.length / 2, 0);
      ctx.lineTo(sl.length / 2, 0);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5 * sl.life;
      ctx.beginPath();
      ctx.moveTo(-sl.length / 2, 0);
      ctx.lineTo(sl.length / 2, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Score popups
    for (const pop of this.popups) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, pop.life * 1.4);
      ctx.font = 'bold 28px Impact, Arial Black, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }
  }

  /**
   * Draws the glowing neon slicing trail and the sharp cutting point
   * directly at landmark #8 (the player's index fingertip).
   */
  drawFingerBlade(ctx, tip) {
    // Draw tapering neon trail
    if (this.trail.length >= 2) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let i = 1; i < this.trail.length; i++) {
        const p0 = this.trail[i - 1];
        const p1 = this.trail[i];
        const ratio = i / this.trail.length;
        const alpha = Math.max(0, p1.life * ratio);

        // Outer soft neon glow (no expensive shadowBlur per segment)
        ctx.strokeStyle = `rgba(0, 245, 212, ${alpha * 0.28})`;
        ctx.lineWidth = 6 + ratio * 18;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();

        // Mid neon cyan blade
        ctx.strokeStyle = `rgba(0, 245, 212, ${alpha * 0.9})`;
        ctx.lineWidth = 2 + ratio * 9;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();

        // Inner bright white core
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
        ctx.lineWidth = Math.max(1, ratio * 4);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw exact index fingertip cutting point
    if (tip.active) {
      ctx.save();
      ctx.translate(tip.x, tip.y);

      // Soft outer halo (no expensive shadowBlur)
      ctx.fillStyle = 'rgba(0, 245, 212, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();

      // Outer neon ring
      ctx.strokeStyle = '#00f5d4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.stroke();

      // Bright cutting core
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }
}
