/**
 * main.js
 * Application entry point: wires UI screens, Main Menu floating fruits,
 * Player Setup checks, Camera Test, Gameplay HUD, Pause, Game Over, and Leaderboard.
 */

import { CameraManager } from './camera.js';
import { HandTracker } from './handTracking.js';
import { AudioManager } from './audio.js';
import { LeaderboardManager } from './leaderboard.js';
import { ChestManager } from './chests.js';
import { FruitSlashGame } from './game.js';
import { FRUIT_CATALOG } from './fruit.js';

const videoEl = document.getElementById('webcam-video');
const gameCanvas = document.getElementById('game-canvas');
const menuBgCanvas = document.getElementById('menu-bg-canvas');

const camera = new CameraManager(videoEl);
const handTracker = new HandTracker(camera);
const audio = new AudioManager();
const leaderboard = new LeaderboardManager();
const chestManager = new ChestManager();

// Screen elements
const screens = {
  menu: document.getElementById('screen-menu'),
  setup: document.getElementById('screen-setup'),
  cameraTest: document.getElementById('screen-camera-test'),
  howToPlay: document.getElementById('screen-how-to-play'),
  pause: document.getElementById('screen-pause'),
  gameover: document.getElementById('screen-gameover'),
  leaderboard: document.getElementById('screen-leaderboard'),
  chestSettings: document.getElementById('screen-chest-settings'),
};

const gameplayHud = document.getElementById('gameplay-hud');
const gameplayStatusBar = document.getElementById('gameplay-status-bar');
const noHandBanner = document.getElementById('no-hand-banner');
const trackingDebugPanel = document.getElementById('tracking-debug-panel');
const dbgCamFps = document.getElementById('dbg-cam-fps');
const dbgStatus = document.getElementById('dbg-status');
const dbgCoords = document.getElementById('dbg-coords');
const dbgReady = document.getElementById('dbg-ready');
const dbgErr = document.getElementById('dbg-err');

// HUD elements
const hudPlayerName = document.getElementById('hud-player-name');
const hudScore = document.getElementById('hud-score');
const hudTimer = document.getElementById('hud-timer');
const hudTimerBar = document.getElementById('hud-timer-bar');
const hudLives = document.getElementById('hud-lives');
const hudMultiplierBadge = document.getElementById('hud-multiplier-badge');
const hudMultiplierText = document.getElementById('hud-multiplier-text');
const hudMultiplierTimer = document.getElementById('hud-multiplier-timer');
const hudCamPill = document.getElementById('hud-cam-pill');
const hudCamText = document.getElementById('hud-cam-text');
const hudHandPill = document.getElementById('hud-hand-pill');
const hudHandText = document.getElementById('hud-hand-text');

// Setup elements
const playerNameInput = document.getElementById('player-name-input');
const nameError = document.getElementById('name-error');
const setupCamPerm = document.getElementById('setup-cam-permission');
const setupCamStatus = document.getElementById('setup-cam-status');
const setupHandStatus = document.getElementById('setup-hand-status');
const setupErrorBox = document.getElementById('setup-error-box');
const btnStartGame = document.getElementById('btn-start-game');
const btnSetupRetry = document.getElementById('btn-setup-retry');

// Camera Test elements
const camTestReadyBadge = document.getElementById('cam-test-ready-badge');
const camTestReadyText = document.getElementById('cam-test-ready-text');
const testCamState = document.getElementById('test-cam-state');
const testHandState = document.getElementById('test-hand-state');
const testFingerCoords = document.getElementById('test-finger-coords');
const camTestError = document.getElementById('cam-test-error');

let activeScreen = 'menu';
let statusInterval = null;
let lastRenderedScore = -1;

const game = new FruitSlashGame({
  canvas: gameCanvas,
  camera,
  handTracker,
  audio,
  chestManager,
  onHudUpdate: updateGameplayHud,
  onGameOver: handleGameOver,
});

game.startLoop();

/* ==========================================================================
   SCREEN NAVIGATION
   ========================================================================== */

function showScreen(name) {
  activeScreen = name;
  Object.entries(screens).forEach(([key, el]) => {
    el.classList.toggle('active', key === name);
  });

  const isGameplay = name === 'playing' || name === 'pause';
  const showCamLayer = isGameplay || name === 'cameraTest';
  videoEl.classList.toggle('cam-idle', !showCamLayer);
  videoEl.classList.toggle('test-mode', name === 'cameraTest');

  gameplayHud.classList.toggle('hidden', !isGameplay);
  gameplayStatusBar.classList.toggle('hidden', !isGameplay);
  trackingDebugPanel.classList.add('hidden');
  if (!isGameplay) {
    noHandBanner.classList.add('hidden');
  }

  clearInterval(statusInterval);

  if (name === 'menu') {
    game.setMode('idle');
    audio.stopMusic();
    startMenuAnimation();
  } else {
    stopMenuAnimation();
  }

  if (name === 'setup') {
    game.setMode('idle');
    initializeCameraAndTrackerForSetup();
  } else if (name === 'cameraTest') {
    game.setMode('camera_test');
    initializeCameraTest();
  } else if (name === 'leaderboard') {
    game.setMode('idle');
    renderLeaderboard();
  }
}

/* ==========================================================================
   CAMERA & MEDIAPIPE INITIALIZATION
   ========================================================================== */

function setCheckRow(rowEl, icon, detail) {
  rowEl.querySelector('.check-icon').textContent = icon;
  rowEl.querySelector('.check-detail').textContent = detail;
}

async function initializeCameraAndTrackerForSetup() {
  btnStartGame.disabled = true;
  btnSetupRetry.classList.add('hidden');
  setupErrorBox.classList.add('hidden');

  setCheckRow(setupCamPerm, '⏳', 'Requesting webcam permission...');
  setCheckRow(setupCamStatus, '⏳', 'Connecting to webcam...');
  setCheckRow(setupHandStatus, '⏳', 'Loading MediaPipe Hand Landmarker...');

  const camOk = await camera.init();
  if (!camOk) {
    setCheckRow(
      setupCamPerm,
      camera.permissionState === 'denied' ? '❌' : '⚠️',
      camera.permissionState === 'denied' ? 'Permission denied' : 'Camera unavailable'
    );
    setCheckRow(setupCamStatus, '❌', 'Disconnected');
    setCheckRow(setupHandStatus, '⏸️', 'Waiting for camera');
    setupErrorBox.textContent = camera.errorMessage;
    setupErrorBox.classList.remove('hidden');
    btnSetupRetry.classList.remove('hidden');
    return;
  }

  setCheckRow(setupCamPerm, '✅', 'Permission granted');
  setCheckRow(setupCamStatus, '✅', 'Connected & streaming');

  const modelOk = await handTracker.init();
  if (!modelOk) {
    setCheckRow(setupHandStatus, '❌', 'Failed to load MediaPipe');
    setupErrorBox.textContent = handTracker.modelError;
    setupErrorBox.classList.remove('hidden');
    btnSetupRetry.classList.remove('hidden');
    return;
  }

  setCheckRow(setupHandStatus, '✅', 'MediaPipe ready — raise hand in game!');
  btnStartGame.disabled = false;
}

async function initializeCameraTest() {
  camTestError.classList.add('hidden');
  testCamState.textContent = 'Initializing...';
  testHandState.textContent = 'No';
  testFingerCoords.textContent = '—';
  camTestReadyBadge.className = 'ready-badge waiting';
  camTestReadyText.textContent = 'WAITING FOR HAND...';

  const camOk = await camera.init();
  if (!camOk) {
    testCamState.textContent = 'Unavailable';
    camTestError.textContent = camera.errorMessage;
    camTestError.classList.remove('hidden');
    return;
  }

  testCamState.textContent = 'Connected';
  const modelOk = await handTracker.init();
  if (!modelOk) {
    camTestError.textContent = handTracker.modelError;
    camTestError.classList.remove('hidden');
    return;
  }

  statusInterval = setInterval(() => {
    if (activeScreen !== 'cameraTest') return;
    if (!camera.isReady) {
      testCamState.textContent = 'Disconnected';
      return;
    }
    testCamState.textContent = 'Connected';
    updateDebugPanel();
    if (handTracker.isHandDetected) {
      testHandState.textContent = 'Yes (Tracking)';
      testFingerCoords.textContent = `(${Math.round(handTracker.tip.x)}, ${Math.round(handTracker.tip.y)})`;
      camTestReadyBadge.className = 'ready-badge ready';
      camTestReadyText.textContent = 'READY TO PLAY!';
    } else {
      testHandState.textContent = 'Not Detected';
      testFingerCoords.textContent = '—';
      camTestReadyBadge.className = 'ready-badge waiting';
      camTestReadyText.textContent = 'SHOW YOUR HAND...';
    }
  }, 100);
}

camera.onDisconnect = (msg) => {
  if (game.mode === 'playing') {
    game.pause();
    showScreen('pause');
    alert(msg);
  } else if (activeScreen === 'setup') {
    initializeCameraAndTrackerForSetup();
  }
};

/* ==========================================================================
   HUD & GAME OVER UPDATES
   ========================================================================== */

function updateGameplayHud(state) {
  hudPlayerName.textContent = state.playerName;
  if (state.score !== lastRenderedScore) {
    lastRenderedScore = state.score;
    hudScore.textContent = state.score;
  }

  hudTimer.textContent = state.timeLeft;
  hudTimer.classList.toggle('urgent', state.timeLeft <= 10);
  hudTimerBar.style.width = `${Math.round(state.timeRatio * 100)}%`;

  const hearts = hudLives.querySelectorAll('.heart');
  hearts.forEach((el, idx) => {
    el.classList.toggle('active', idx < state.lives);
  });

  if (state.multiplier > 1) {
    hudMultiplierBadge.classList.remove('hidden');
    hudMultiplierText.textContent = `${state.multiplier}X`;
    hudMultiplierTimer.style.transform = `scaleX(${state.multiplierRatio})`;
  } else {
    hudMultiplierBadge.classList.add('hidden');
  }

  hudCamPill.className = `status-pill ${state.cameraReady ? 'ok' : 'err'}`;
  hudCamText.textContent = state.cameraReady ? 'Camera Active' : 'Camera Lost';

  if (state.trackingState === 'stable') {
    hudHandPill.className = 'status-pill ok';
    hudHandText.textContent = 'Tracking: GREEN (Stable)';
  } else if (state.trackingState === 'unstable') {
    hudHandPill.className = 'status-pill warn';
    hudHandText.textContent = 'Tracking: YELLOW (Unstable)';
  } else {
    hudHandPill.className = 'status-pill err';
    hudHandText.textContent = 'Tracking: RED (Not Detected)';
  }

  noHandBanner.className = 'no-hand-banner hidden';

  updateDebugPanel();
}

function updateDebugPanel() {
  const d = handTracker.debug;
  const tip = handTracker.tip;
  dbgCamFps.textContent = `Cam FPS: ${d.cameraFps} | Det FPS: ${d.detectionFps}`;
  dbgStatus.textContent = `Status: ${handTracker.trackingState.toUpperCase()} | Hands: ${d.detectedHands}`;
  dbgCoords.textContent = tip.active
    ? `Tip #8: (${Math.round(tip.x)}, ${Math.round(tip.y)})`
    : 'Tip #8: (—, —)';
  dbgReady.textContent = `Video ReadyState: ${d.videoReadyState} (${videoEl.videoWidth}x${videoEl.videoHeight})`;
  dbgErr.textContent = `Error: ${d.lastError}`;
}

function handleGameOver(stats) {
  const { highestScore, isNewHighScore } = leaderboard.saveScore({
    name: stats.playerName,
    score: stats.score,
    fruitsSliced: stats.fruitsSliced,
  });

  document.getElementById('go-player-name').textContent = stats.playerName;
  document.getElementById('go-high-score').textContent = highestScore;
  document.getElementById('go-fruits-sliced').textContent = stats.fruitsSliced;
  document.getElementById('go-bombs-hit').textContent = stats.bombsHit;
  document.getElementById('go-accuracy').textContent = `${stats.accuracy}%`;
  document.getElementById('go-new-record').classList.toggle('hidden', !isNewHighScore);

  const rewardBox = document.getElementById('go-reward-box');
  const rewardText = document.getElementById('go-reward-text');
  if (stats.reward) {
    rewardBox.innerHTML = '🎁 CHEST PRIZE: <strong id="go-reward-text"></strong>';
    document.getElementById('go-reward-text').textContent = stats.reward;
    rewardBox.classList.remove('hidden');
  } else if (stats.minScoreForChest > 0) {
    rewardBox.textContent = `🔒 Score ${stats.minScoreForChest}+ pts to unlock the Reward Chests!`;
    rewardBox.classList.remove('hidden');
  } else {
    rewardBox.classList.add('hidden');
  }

  showScreen('gameover');

  // Animated score count-up
  const scoreEl = document.getElementById('go-final-score');
  const target = stats.score;
  const start = performance.now();
  const duration = 700;
  function animateScore(now) {
    const progress = Math.min(1, (now - start) / duration);
    scoreEl.textContent = Math.round(target * progress);
    if (progress < 1) requestAnimationFrame(animateScore);
  }
  requestAnimationFrame(animateScore);
}

function renderLeaderboard() {
  const entries = leaderboard.load();
  const tbody = document.getElementById('leaderboard-body');
  const emptyMsg = document.getElementById('leaderboard-empty');
  tbody.innerHTML = '';

  if (entries.length === 0) {
    emptyMsg.classList.remove('hidden');
    return;
  }

  emptyMsg.classList.add('hidden');
  entries.forEach((entry, idx) => {
    const tr = document.createElement('tr');
    if (idx === 0) tr.classList.add('top-one');
    const medal = idx === 0 ? '🥇 #1' : idx === 1 ? '🥈 #2' : idx === 2 ? '🥉 #3' : `#${idx + 1}`;
    tr.innerHTML = `
      <td>${medal}</td>
      <td>${escapeHtml(entry.name)}</td>
      <td>${entry.fruitsSliced}</td>
      <td><strong>${entry.score}</strong></td>
    `;
    tbody.appendChild(tr);
  });
}

function escapeHtml(str) {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/* ==========================================================================
   FLOATING FRUITS ANIMATION FOR MAIN MENU
   ========================================================================== */

let menuAnimId = null;
const menuFruits = Array.from({ length: 14 }, (_, i) => {
  const def = FRUIT_CATALOG[i % FRUIT_CATALOG.length];
  return {
    x: Math.random() * window.innerWidth,
    y: Math.random() * window.innerHeight,
    vy: -(0.5 + Math.random() * 1.1),
    vx: (Math.random() - 0.5) * 0.6,
    rot: Math.random() * Math.PI * 2,
    rotSpd: (Math.random() - 0.5) * 0.02,
    color: def.outer,
    radius: 18 + Math.random() * 16,
  };
});

function startMenuAnimation() {
  if (menuAnimId) return;
  const ctx = menuBgCanvas.getContext('2d');
  const draw = () => {
    menuBgCanvas.width = window.innerWidth;
    menuBgCanvas.height = window.innerHeight;
    ctx.clearRect(0, 0, menuBgCanvas.width, menuBgCanvas.height);

    for (const f of menuFruits) {
      f.x += f.vx;
      f.y += f.vy;
      f.rot += f.rotSpd;
      if (f.y < -50) {
        f.y = menuBgCanvas.height + 50;
        f.x = Math.random() * menuBgCanvas.width;
      }

      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.arc(0, 0, f.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    menuAnimId = requestAnimationFrame(draw);
  };
  menuAnimId = requestAnimationFrame(draw);
}

function stopMenuAnimation() {
  if (menuAnimId) {
    cancelAnimationFrame(menuAnimId);
    menuAnimId = null;
  }
}

/* ==========================================================================
   BUTTON & CONTROL LISTENERS
   ========================================================================== */

function bindClick(id, handler) {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener('click', () => {
      audio.playClick();
      handler();
    });
  }
}

// Main Menu
bindClick('btn-play', () => showScreen('setup'));
bindClick('btn-camera-test', () => showScreen('cameraTest'));
bindClick('btn-how-to-play', () => showScreen('howToPlay'));
bindClick('btn-leaderboard', () => showScreen('leaderboard'));
bindClick('btn-chest-settings', () => {
  const settings = chestManager.loadSettings();
  document.getElementById('setting-duration').value = settings.gameDurationSec;
  document.getElementById('setting-min-score').value = settings.minScoreForChest;
  document.getElementById('chest-reward-1').value = settings.rewards[0];
  document.getElementById('chest-reward-2').value = settings.rewards[1];
  document.getElementById('chest-reward-3').value = settings.rewards[2];
  document.getElementById('chest-save-toast').classList.add('hidden');
  showScreen('chestSettings');
});

// Chest & Game Settings
bindClick('btn-chest-back', () => showScreen('menu'));
bindClick('btn-chest-reset', () => {
  const defaults = chestManager.resetSettings();
  document.getElementById('setting-duration').value = defaults.gameDurationSec;
  document.getElementById('setting-min-score').value = defaults.minScoreForChest;
  document.getElementById('chest-reward-1').value = defaults.rewards[0];
  document.getElementById('chest-reward-2').value = defaults.rewards[1];
  document.getElementById('chest-reward-3').value = defaults.rewards[2];
  const toast = document.getElementById('chest-save-toast');
  toast.textContent = '↺ Reset to defaults!';
  toast.classList.remove('hidden');
});
bindClick('btn-chest-save', () => {
  const saved = chestManager.saveSettings({
    gameDurationSec: document.getElementById('setting-duration').value,
    minScoreForChest: document.getElementById('setting-min-score').value,
    rewards: [
      document.getElementById('chest-reward-1').value,
      document.getElementById('chest-reward-2').value,
      document.getElementById('chest-reward-3').value,
    ],
  });
  document.getElementById('setting-duration').value = saved.gameDurationSec;
  document.getElementById('setting-min-score').value = saved.minScoreForChest;
  document.getElementById('chest-reward-1').value = saved.rewards[0];
  document.getElementById('chest-reward-2').value = saved.rewards[1];
  document.getElementById('chest-reward-3').value = saved.rewards[2];
  const toast = document.getElementById('chest-save-toast');
  toast.textContent = '✅ Settings saved!';
  toast.classList.remove('hidden');
});

// Player Setup
bindClick('btn-setup-back', () => showScreen('menu'));
bindClick('btn-setup-retry', () => initializeCameraAndTrackerForSetup());
bindClick('btn-start-game', () => {
  const name = playerNameInput.value.trim();
  if (!name) {
    nameError.classList.remove('hidden');
    playerNameInput.focus();
    return;
  }
  nameError.classList.add('hidden');
  if (!camera.isReady || !handTracker.isModelReady) return;

  showScreen('playing');
  game.startNewGame(name);
});

playerNameInput.addEventListener('input', () => {
  if (playerNameInput.value.trim()) {
    nameError.classList.add('hidden');
  }
});

// Camera Test
bindClick('btn-test-back', () => showScreen('menu'));
bindClick('btn-test-continue', () => showScreen('setup'));

// How to Play
bindClick('btn-howto-back', () => showScreen('menu'));
bindClick('btn-howto-play', () => showScreen('setup'));

// Pause & Gameplay
bindClick('btn-pause', () => {
  if (game.mode === 'playing') {
    game.pause();
    showScreen('pause');
  }
});
bindClick('btn-resume', () => {
  showScreen('playing');
  game.resume();
});
bindClick('btn-restart', () => {
  showScreen('playing');
  game.startNewGame(game.playerName);
});
bindClick('btn-pause-menu', () => {
  game.setMode('idle');
  audio.stopMusic();
  showScreen('menu');
});

const btnPauseSound = document.getElementById('btn-pause-sound');
const btnToggleSound = document.getElementById('btn-toggle-sound');
const btnToggleMusic = document.getElementById('btn-toggle-music');
const volumeSlider = document.getElementById('volume-slider');
const btnFullscreen = document.getElementById('btn-fullscreen');

function syncAudioUi() {
  btnToggleSound.textContent = audio.soundEnabled ? '🔊 SFX' : '🔇 SFX';
  btnToggleSound.classList.toggle('muted', !audio.soundEnabled);
  btnPauseSound.textContent = audio.soundEnabled ? '🔊 SOUND: ON' : '🔇 SOUND: OFF';

  btnToggleMusic.textContent = audio.musicEnabled ? '🎵 Music' : '🎵 Off';
  btnToggleMusic.classList.toggle('muted', !audio.musicEnabled);
}

bindClick('btn-pause-sound', () => {
  audio.toggleSound();
  syncAudioUi();
});
bindClick('btn-toggle-sound', () => {
  audio.toggleSound();
  syncAudioUi();
});
bindClick('btn-toggle-music', () => {
  const on = audio.toggleMusic();
  if (on && game.mode === 'playing') {
    audio.startMusic();
  }
  syncAudioUi();
});

volumeSlider.addEventListener('input', (e) => {
  audio.setVolume(Number(e.target.value) / 100);
});

bindClick('btn-fullscreen', () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => { });
  } else {
    document.exitFullscreen().catch(() => { });
  }
});

// Game Over
bindClick('btn-play-again', () => {
  showScreen('playing');
  game.startNewGame(game.playerName);
});
bindClick('btn-go-leaderboard', () => showScreen('leaderboard'));
bindClick('btn-go-menu', () => showScreen('menu'));

// Leaderboard
bindClick('btn-lb-back', () => showScreen('menu'));
bindClick('btn-lb-play', () => showScreen('setup'));

// Resize & cleanup
window.addEventListener('resize', () => {
  game.resize();
});

window.addEventListener('beforeunload', () => {
  game.stopLoop();
  camera.stop();
  audio.stopMusic();
});

// Start on Main Menu
syncAudioUi();
showScreen('menu');
