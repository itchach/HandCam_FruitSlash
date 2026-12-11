/**
 * audio.js
 * Synthesized arcade sound effects and optional background music using Web Audio API.
 * Never autoplays before user interaction.
 */

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.soundEnabled = true;
    this.musicEnabled = true;
    this.volume = 0.75;
    this.musicTimer = null;
    this.musicStep = 0;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  toggleSound() {
    this.soundEnabled = !this.soundEnabled;
    return this.soundEnabled;
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    if (!this.musicEnabled) {
      this.stopMusic();
    }
    return this.musicEnabled;
  }

  playTone(freq, duration, type = 'sine', gainVal = 0.25, slideTo = null) {
    if (!this.soundEnabled || !this.ensureContext()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration);
  }

  playClick() {
    this.playTone(620, 0.07, 'triangle', 0.18, 860);
  }

  playGameStart() {
    if (!this.soundEnabled || !this.ensureContext()) return;
    [440, 554, 659, 880].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.14, 'sawtooth', 0.14), idx * 75);
    });
  }

  playSlice() {
    if (!this.soundEnabled || !this.ensureContext()) return;
    // Crisp blade whoosh + juicy pop
    this.playTone(950, 0.09, 'sawtooth', 0.16, 260);
    setTimeout(() => this.playTone(480, 0.08, 'sine', 0.18, 720), 25);
  }

  playGoldenBonus() {
    if (!this.soundEnabled || !this.ensureContext()) return;
    [660, 880, 1108, 1320].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.16, 'triangle', 0.22), idx * 55);
    });
  }

  playMultiplier() {
    if (!this.soundEnabled || !this.ensureContext()) return;
    [523, 659, 784, 1046].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.18, 'square', 0.12), idx * 60);
    });
  }

  playBomb() {
    if (!this.soundEnabled || !this.ensureContext()) return;
    const now = this.ctx.currentTime;
    // Noise burst + low boom
    const bufferSize = this.ctx.sampleRate * 0.45;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + 0.45);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.45);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);

    this.playTone(130, 0.4, 'sawtooth', 0.35, 38);
  }

  playCountdownTick() {
    this.playTone(740, 0.08, 'sine', 0.18, 620);
  }

  playGameOver() {
    if (!this.soundEnabled || !this.ensureContext()) return;
    [523, 440, 392, 293].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.24, 'triangle', 0.2), idx * 130);
    });
  }

  startMusic() {
    if (!this.musicEnabled || this.musicTimer || !this.ensureContext()) return;
    const bassline = [110, 110, 146.83, 130.81, 98, 98, 130.81, 164.81];
    this.musicTimer = setInterval(() => {
      if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const freq = bassline[this.musicStep % bassline.length];
      this.musicStep++;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.19);
    }, 220);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}
