/**
 * game.js
 * Core Fruit Slash game engine: loop, wave spawning, physics, scoring,
 * multiplier, lives, timer, pause, and unified canvas rendering.
 */

import { FruitHalf, spawnFlyingObject } from './fruit.js';
import { detectSlicedObjects } from './collision.js';
import { EffectsManager } from './effects.js';
import { ChestBonusRound } from './chests.js';

export const GAME_DURATION_SEC = 60;
export const STARTING_LIVES = 3;

export class FruitSlashGame {
  constructor({ canvas, camera, handTracker, audio, chestManager, onHudUpdate, onGameOver }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camera = camera;
    this.handTracker = handTracker;
    this.audio = audio;
    this.effects = new EffectsManager();
    this.chestManager = chestManager;
    this.chestBonus = new ChestBonusRound(chestManager);

    this.onHudUpdate = onHudUpdate;
    this.onGameOver = onGameOver;

    this.mode = 'idle'; // 'idle' | 'camera_test' | 'playing' | 'paused' | 'chest_bonus' | 'gameover'
    this.rafId = null;
    this.lastFrameTime = 0;

    // Gameplay state
    this.playerName = 'Player 1';
    this.score = 0;
    this.lives = STARTING_LIVES;
    this.roundDurationSec = GAME_DURATION_SEC;
    this.minScoreForChest = 100;
    this.timeLeft = GAME_DURATION_SEC;
    this.lastWholeSecond = GAME_DURATION_SEC;
    this.multiplier = 1;
    this.multiplierTimeLeft = 0;
    this.fruitsSliced = 0;
    this.fruitsSpawned = 0;
    this.bombsHit = 0;

    this.objects = [];
    this.halves = [];
    this.spawnCooldown = 0;
    this.flashTimer = null;

    this.resize();
  }

  resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = this.width;
    this.canvas.height = this.height;
  }

  startLoop() {
    if (this.rafId) return;
    this.lastFrameTime = performance.now();
    const tick = (now) => {
      const dtMs = Math.min(50, now - this.lastFrameTime);
      this.lastFrameTime = now;
      this.update(dtMs);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stopLoop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  setMode(newMode) {
    this.mode = newMode;
    if (newMode !== 'playing' && newMode !== 'camera_test') {
      this.effects.clear();
    }
  }

  startNewGame(playerName) {
    const settings = this.chestManager.loadSettings();
    this.roundDurationSec = settings.gameDurationSec;
    this.minScoreForChest = settings.minScoreForChest;

    this.playerName = playerName || 'Player 1';
    this.score = 0;
    this.lives = STARTING_LIVES;
    this.timeLeft = this.roundDurationSec;
    this.lastWholeSecond = this.roundDurationSec;
    this.multiplier = 1;
    this.multiplierTimeLeft = 0;
    this.fruitsSliced = 0;
    this.fruitsSpawned = 0;
    this.bombsHit = 0;

    this.objects = [];
    this.halves = [];
    this.effects.clear();
    this.handTracker.resetTipHistory();
    this.spawnCooldown = 0.35; // Quick initial wave
    this.mode = 'playing';

    this.audio.playGameStart();
    this.audio.startMusic();
    this.emitHud();
  }

  pause() {
    if (this.mode === 'playing') {
      this.mode = 'paused';
    }
  }

  resume() {
    if (this.mode === 'paused') {
      this.lastFrameTime = performance.now();
      this.handTracker.resetTipHistory();
      this.mode = 'playing';
    }
  }

  triggerScreenFlash() {
    const flashEl = document.getElementById('screen-flash');
    if (!flashEl) return;
    flashEl.classList.add('active');
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => {
      flashEl.classList.remove('active');
    }, 180);
  }

  emitHud() {
    if (typeof this.onHudUpdate === 'function') {
      this.onHudUpdate({
        playerName: this.playerName,
        score: this.score,
        lives: this.lives,
        timeLeft: Math.ceil(this.timeLeft),
        timeRatio: Math.max(0, this.timeLeft / this.roundDurationSec),
        multiplier: this.multiplier,
        multiplierRatio: this.multiplier > 1 ? Math.max(0, this.multiplierTimeLeft / 8) : 0,
        cameraReady: this.camera.isReady,
        handDetected: this.handTracker.isHandDetected,
        trackingState: this.handTracker.trackingState,
        trackingRestored: performance.now() < this.handTracker.restoredUntil,
      });
    }
  }

  update(dtMs) {
    const dtSec = dtMs / 1000;
    const dtScale = dtMs / 16.6667;

    if (this.mode === 'camera_test') {
      this.handTracker.update(this.width, this.height);
      const tip = this.handTracker.tip;
      if (tip.active && tip.canSlice) {
        this.effects.addTrailPoint(tip.x, tip.y, tip.speed);
      }
      this.effects.update(dtScale);
      return;
    }

    if (this.mode === 'chest_bonus') {
      this.handTracker.update(this.width, this.height);
      const tip = this.handTracker.tip;
      if (tip.active && tip.canSlice) {
        this.effects.addTrailPoint(tip.x, tip.y, tip.speed);
      }
      const wonReward = this.chestBonus.update(dtSec, dtScale, tip, this.effects, this.audio);
      this.effects.update(dtScale);
      this.emitHud();
      if (wonReward !== null) {
        this.completeBonusRound(wonReward);
      }
      return;
    }

    if (this.mode !== 'playing') {
      return;
    }

    // 1. Update hand tracking (landmark #8 index fingertip)
    this.handTracker.update(this.width, this.height);
    const tip = this.handTracker.tip;
    if (tip.active && tip.canSlice) {
      this.effects.addTrailPoint(tip.x, tip.y, tip.speed);
    }

    // 2. Countdown timer
    this.timeLeft = Math.max(0, this.timeLeft - dtSec);
    const wholeSec = Math.ceil(this.timeLeft);
    if (wholeSec !== this.lastWholeSecond) {
      this.lastWholeSecond = wholeSec;
      if (wholeSec <= 10 && wholeSec > 0) {
        this.audio.playCountdownTick();
      }
    }

    if (this.timeLeft <= 0) {
      this.finishGame();
      return;
    }

    // 3. Multiplier timer
    if (this.multiplier > 1) {
      this.multiplierTimeLeft -= dtSec;
      if (this.multiplierTimeLeft <= 0) {
        this.multiplier = 1;
        this.multiplierTimeLeft = 0;
      }
    }

    // 4. Difficulty progression (0.0 -> 1.0 across round duration)
    const difficulty = Math.min(1, (this.roundDurationSec - this.timeLeft) / this.roundDurationSec);

    // 5. Wave spawning
    this.spawnCooldown -= dtSec;
    if (this.spawnCooldown <= 0) {
      const waveCount = 1 + Math.floor(Math.random() * (2 + difficulty * 2.5));
      for (let i = 0; i < waveCount; i++) {
        const obj = spawnFlyingObject(this.width, this.height, difficulty);
        this.objects.push(obj);
        if (obj.kind !== 'bomb') {
          this.fruitsSpawned++;
        }
      }
      this.spawnCooldown = Math.max(0.7, 1.85 - difficulty * 0.85) + Math.random() * 0.35;
    }

    // 6. Update flying objects and remove those that fall off-screen
    for (let i = this.objects.length - 1; i >= 0; i--) {
      const obj = this.objects[i];
      obj.update(dtScale);

      if (obj.isOffScreen(this.height)) {
        this.objects.splice(i, 1);
      }
    }

    // 7. Collision detection along index fingertip movement path
    const hits = detectSlicedObjects(tip, this.objects);
    for (const hit of hits) {
      const sliceAngle = Math.atan2(tip.y - tip.prevY, tip.x - tip.prevX);

      if (hit.kind === 'bomb') {
        this.bombsHit++;
        this.score = Math.max(0, this.score - 20);
        this.lives = Math.max(0, this.lives - 1);
        this.audio.playBomb();
        this.effects.spawnBombExplosion(hit.x, hit.y);
        this.effects.spawnPopup(hit.x, hit.y - 20, '-20 BOOM!', '#ff3b5c');
        this.triggerScreenFlash();

        if (this.lives <= 0) {
          this.finishGame();
          return;
        }
      } else {
        this.fruitsSliced++;
        let basePts = 10;
        let popupColor = '#ffd166';
        let label = `+${basePts * this.multiplier}`;

        if (hit.kind === 'golden') {
          basePts = 50;
          popupColor = '#ffe066';
          label = `+${basePts * this.multiplier} BONUS!`;
          this.audio.playGoldenBonus();
        } else if (hit.kind === 'multiplier') {
          basePts = 15;
          this.multiplier = 2;
          this.multiplierTimeLeft = 8;
          popupColor = '#00f5d4';
          label = '2X MULTIPLIER!';
          this.audio.playMultiplier();
        } else {
          this.audio.playSlice();
        }

        this.score += basePts * this.multiplier;

        const juiceColor =
          hit.kind === 'golden'
            ? '#ffd166'
            : hit.kind === 'multiplier'
              ? '#00f5d4'
              : hit.fruitDef.juice;

        this.effects.spawnSliceBurst(hit.x, hit.y, juiceColor, sliceAngle);
        this.effects.spawnPopup(hit.x, hit.y - 20, label, popupColor);

        // Spawn two realistic rotating halves
        const perpX = -Math.sin(sliceAngle);
        const perpY = Math.cos(sliceAngle);
        [-1, 1].forEach((side) => {
          this.halves.push(
            new FruitHalf({
              x: hit.x + perpX * side * 8,
              y: hit.y + perpY * side * 8,
              vx: hit.vx + perpX * side * 3.4,
              vy: Math.min(hit.vy, -2) + perpY * side * 2.2,
              gravity: hit.gravity,
              rotation: hit.rotation,
              rotSpeed: side * (0.06 + Math.random() * 0.06),
              side,
              sliceAngle,
              kind: hit.kind,
              fruitDef: hit.fruitDef,
              radius: hit.radius,
            })
          );
        });
      }
    }

    // Remove sliced objects from active list
    this.objects = this.objects.filter((o) => !o.sliced);

    // 8. Update sliced halves & particles
    for (let i = this.halves.length - 1; i >= 0; i--) {
      this.halves[i].update(dtScale);
      if (this.halves[i].y > this.height + 120 || this.halves[i].alpha <= 0) {
        this.halves.splice(i, 1);
      }
    }

    this.effects.update(dtScale);
    this.emitHud();
  }

  finishGame() {
    this.audio.stopMusic();
    this.objects = [];
    this.halves = [];
    this.effects.clear();

    if (this.score >= this.minScoreForChest) {
      this.mode = 'chest_bonus';
      this.chestBonus.start(this.width, this.height);
      this.emitHud();
    } else {
      this.completeBonusRound(null);
    }
  }

  completeBonusRound(wonReward) {
    this.mode = 'gameover';
    this.audio.playGameOver();

    const accuracy =
      this.fruitsSpawned > 0
        ? Math.min(100, Math.round((this.fruitsSliced / this.fruitsSpawned) * 100))
        : 0;

    this.emitHud();

    if (typeof this.onGameOver === 'function') {
      this.onGameOver({
        playerName: this.playerName,
        score: this.score,
        fruitsSliced: this.fruitsSliced,
        bombsHit: this.bombsHit,
        accuracy,
        reward: wonReward,
        minScoreForChest: this.minScoreForChest,
      });
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // Layer 2: Live mirrored webcam feed is hardware-composited via #webcam-video
    if (this.mode === 'camera_test') {
      this.handTracker.drawDebugLandmarks(ctx, this.width, this.height);
      this.effects.drawWorldEffects(ctx);
      this.effects.drawFingerBlade(ctx, this.handTracker.tip);
      return;
    }

    if (this.mode === 'chest_bonus') {
      this.chestBonus.draw(ctx, this.width, this.height);
      this.effects.drawWorldEffects(ctx);
      this.effects.drawFingerBlade(ctx, this.handTracker.tip);
      return;
    }

    if (this.mode === 'playing' || this.mode === 'paused') {
      // Layer 3: Flying fruits, special objects, and sliced halves
      for (const half of this.halves) {
        half.draw(ctx);
      }
      for (const obj of this.objects) {
        obj.draw(ctx);
      }

      // Layer 4 & 5: Particles, splashes, popups, and exact index-fingertip blade trail
      this.effects.drawWorldEffects(ctx);
      this.effects.drawFingerBlade(ctx, this.handTracker.tip);
    }
  }
}
