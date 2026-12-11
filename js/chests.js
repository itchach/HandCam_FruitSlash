/**
 * chests.js
 * Manages 3 shufflable Reward Chests for the post-game webcam slash bonus,
 * plus LocalStorage persistence for customizable Career Fair reward text.
 */

import { detectSlicedObjects } from './collision.js';

const STORAGE_KEY = 'fruit_slash_chest_rewards_v1';
const SETTINGS_KEY = 'fruit_slash_game_settings_v1';
const DEFAULT_REWARDS = ['Free Sticker', 'Sweet Treat', 'Mystery Swag!'];
const DEFAULT_MIN_SCORE_FOR_CHEST = 100;
const DEFAULT_GAME_DURATION_SEC = 60;

export class ChestManager {
  loadSettings() {
    const rewards = this.loadRewards();
    let minScoreForChest = DEFAULT_MIN_SCORE_FOR_CHEST;
    let gameDurationSec = DEFAULT_GAME_DURATION_SEC;

    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Number.isFinite(Number(parsed.minScoreForChest))) {
          minScoreForChest = Math.max(0, Math.round(Number(parsed.minScoreForChest)));
        }
        if (Number.isFinite(Number(parsed.gameDurationSec))) {
          gameDurationSec = Math.max(10, Math.min(300, Math.round(Number(parsed.gameDurationSec))));
        }
      }
    } catch {
      // Use defaults
    }

    return { rewards, minScoreForChest, gameDurationSec };
  }

  saveSettings({ rewards, minScoreForChest, gameDurationSec }) {
    const savedRewards = this.saveRewards(rewards);
    const cleanMinScore = Number.isFinite(Number(minScoreForChest))
      ? Math.max(0, Math.round(Number(minScoreForChest)))
      : DEFAULT_MIN_SCORE_FOR_CHEST;
    const cleanDuration = Number.isFinite(Number(gameDurationSec))
      ? Math.max(10, Math.min(300, Math.round(Number(gameDurationSec))))
      : DEFAULT_GAME_DURATION_SEC;

    try {
      localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({ minScoreForChest: cleanMinScore, gameDurationSec: cleanDuration })
      );
    } catch {
      // Ignore storage quota errors
    }

    return {
      rewards: savedRewards,
      minScoreForChest: cleanMinScore,
      gameDurationSec: cleanDuration,
    };
  }

  resetSettings() {
    return this.saveSettings({
      rewards: DEFAULT_REWARDS,
      minScoreForChest: DEFAULT_MIN_SCORE_FOR_CHEST,
      gameDurationSec: DEFAULT_GAME_DURATION_SEC,
    });
  }

  loadRewards() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [...DEFAULT_REWARDS];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length !== 3) return [...DEFAULT_REWARDS];
      return parsed.map((r, i) => String(r || '').trim() || DEFAULT_REWARDS[i]);
    } catch {
      return [...DEFAULT_REWARDS];
    }
  }

  saveRewards(rewards) {
    const cleaned = [0, 1, 2].map(
      (i) => String(rewards[i] || '').trim().slice(0, 32) || DEFAULT_REWARDS[i]
    );
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
    } catch {
      // Ignore storage quota errors
    }
    return cleaned;
  }

  resetRewards() {
    return this.saveRewards(DEFAULT_REWARDS);
  }
}

export class ChestBonusRound {
  constructor(chestManager) {
    this.chestManager = chestManager;
    this.chests = [];
    this.shuffleElapsed = 0;
    this.shuffleDuration = 0.95; // seconds
    this.chosenChest = null;
    this.revealElapsed = 0;
    this.revealDuration = 2.1; // seconds before Game Over screen
    this.completed = false;
  }

  start(width, height) {
    const rewards = this.chestManager.loadRewards();
    // Fisher-Yates shuffle
    for (let i = rewards.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rewards[i], rewards[j]] = [rewards[j], rewards[i]];
    }

    const slots = [0.24, 0.5, 0.76];
    const centerY = height * 0.54;

    this.chests = rewards.map((reward, idx) => ({
      id: idx,
      reward,
      x: width * 0.5,
      y: centerY,
      targetX: width * slots[idx],
      targetY: centerY,
      radius: Math.min(72, Math.max(52, width * 0.055)),
      sliced: false,
      bobPhase: idx * 1.4,
    }));

    this.shuffleElapsed = 0;
    this.chosenChest = null;
    this.revealElapsed = 0;
    this.completed = false;
  }

  update(dtSec, dtScale, tip, effects, audio) {
    this.shuffleElapsed += dtSec;
    const t = Math.min(1, this.shuffleElapsed / this.shuffleDuration);
    const ease = 1 - Math.pow(1 - t, 3);

    for (const c of this.chests) {
      c.bobPhase += 0.06 * dtScale;
      c.x = c.x + (c.targetX - c.x) * Math.min(1, 0.14 * dtScale * (0.4 + ease));
      c.y = c.targetY + Math.sin(c.bobPhase) * 8;
    }

    if (this.chosenChest) {
      this.revealElapsed += dtSec;
      if (this.revealElapsed >= this.revealDuration && !this.completed) {
        this.completed = true;
        return this.chosenChest.reward;
      }
      return null;
    }

    // Allow slicing once shuffle has mostly settled
    if (this.shuffleElapsed >= this.shuffleDuration * 0.85) {
      const hits = detectSlicedObjects(tip, this.chests);
      if (hits.length > 0) {
        const picked = hits[0];
        this.chosenChest = picked;
        audio.playGoldenBonus();
        effects.spawnSliceBurst(picked.x, picked.y, '#ffd166', Math.PI * 0.25);
        effects.spawnPopup(picked.x, picked.y - 75, picked.reward, '#ffd166');
      }
    }

    return null;
  }

  draw(ctx, width, height) {
    ctx.save();

    // Header prompt
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px Impact, Arial Black, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
    const title = this.chosenChest
      ? `🎉 YOU WON: ${this.chosenChest.reward}!`
      : this.shuffleElapsed < this.shuffleDuration
      ? 'SHUFFLING REWARD CHESTS...'
      : '⚔️ SLASH ONE CHEST TO CLAIM YOUR REWARD!';
    ctx.strokeText(title, width / 2, height * 0.24);
    ctx.fillStyle = this.chosenChest ? '#ffd166' : '#00f5d4';
    ctx.fillText(title, width / 2, height * 0.24);

    // Draw the 3 chests
    for (const c of this.chests) {
      const isChosen = this.chosenChest && this.chosenChest.id === c.id;
      const isDimmed = this.chosenChest && !isChosen;

      ctx.save();
      ctx.translate(c.x, c.y);
      if (isDimmed) ctx.globalAlpha = 0.42;

      const r = c.radius;

      // Outer golden aura
      ctx.fillStyle = isChosen ? 'rgba(255, 209, 102, 0.35)' : 'rgba(255, 209, 102, 0.16)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.28, 0, Math.PI * 2);
      ctx.fill();

      // Chest body
      const w = r * 1.65;
      const h = r * 1.25;
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2 + 8, w, h, 12);
      ctx.fill();
      ctx.stroke();

      // Chest lid
      ctx.fillStyle = '#92400e';
      ctx.beginPath();
      if (isChosen) {
        ctx.roundRect(-w / 2, -h / 2 - 22, w, h * 0.44, 12);
      } else {
        ctx.roundRect(-w / 2, -h / 2 + 2, w, h * 0.46, 12);
      }
      ctx.fill();
      ctx.stroke();

      // Gold lock plate
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.roundRect(-12, -4, 24, 22, 5);
      ctx.fill();

      // Label below chest
      ctx.font = 'bold 18px Segoe UI, sans-serif';
      ctx.fillStyle = isChosen ? '#ffd166' : '#f8fafc';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 4;
      const label = this.chosenChest ? c.reward : `CHEST #${c.id + 1}`;
      ctx.strokeText(label, 0, h / 2 + 34);
      ctx.fillText(label, 0, h / 2 + 34);

      ctx.restore();
    }

    ctx.restore();
  }
}
