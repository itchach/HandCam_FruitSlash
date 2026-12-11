/**
 * handTracking.js
 * Persistent MediaPipe Hand Landmarker (VIDEO mode) for Landmark #8 (index fingertip):
 * - Single-instance initialization lock (never recreates detector on loss)
 * - Strictly monotonic integer timestamps for detectForVideo
 * - Non-overlapping detection guard
 * - One Euro Filter adaptive smoothing + sudden-jump & coordinate validation
 * - 3-state tracking stability ('stable' | 'unstable' | 'lost') + debug telemetry
 */

const MEDIAPIPE_BUNDLE_URL = '../vendor/mediapipe/vision_bundle.mjs';
const MEDIAPIPE_WASM_URL = './vendor/mediapipe/wasm';
const HAND_MODEL_URL = './vendor/mediapipe/hand_landmarker.task';

const INDEX_FINGER_CONNECTIONS = [
  [5, 6], [6, 7], [7, 8],
];

class OneEuroFilter1D {
  constructor(minCutoff = 1.4, beta = 0.018, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }

  reset() {
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }

  alpha(cutoff, dt) {
    const tau = 1.0 / (2 * Math.PI * cutoff);
    return 1.0 / (1.0 + tau / dt);
  }

  filter(x, tSec) {
    if (this.tPrev === null || this.xPrev === null) {
      this.xPrev = x;
      this.dxPrev = 0;
      this.tPrev = tSec;
      return x;
    }

    const dt = Math.max(0.001, tSec - this.tPrev);
    const dx = (x - this.xPrev) / dt;
    const aD = this.alpha(this.dCutoff, dt);
    const dxHat = aD * dx + (1 - aD) * this.dxPrev;

    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    const a = this.alpha(cutoff, dt);
    const xHat = a * x + (1 - a) * this.xPrev;

    this.xPrev = xHat;
    this.dxPrev = dxHat;
    this.tPrev = tSec;
    return xHat;
  }
}

export class HandTracker {
  constructor(cameraManager) {
    this.camera = cameraManager;
    this.handLandmarker = null;
    this.initPromise = null;
    this.isModelLoading = false;
    this.isModelReady = false;
    this.modelError = '';

    // Frame & timestamp tracking
    this.lastVideoTime = -1;
    this.lastTimestampMs = 0;
    this.isDetecting = false;

    // Tracking state
    this.isHandDetected = false;
    this.trackingState = 'lost'; // 'stable' (green) | 'unstable' (yellow) | 'lost' (red)
    this.lastDetectedAt = 0;
    this.wasLostLong = false;
    this.restoredUntil = 0;
    this.landmarks = null;

    this.filterX = new OneEuroFilter1D(1.0, 0.012, 1.0);
    this.filterY = new OneEuroFilter1D(1.0, 0.012, 1.0);
    this.lastRenderAt = performance.now();

    // Debug telemetry
    this.debug = {
      cameraFps: 0,
      detectionFps: 0,
      detectedHands: 0,
      lastError: 'None',
      videoReadyState: 0,
      _camFrames: 0,
      _detFrames: 0,
      _fpsWindowStart: performance.now(),
    };

    // Index fingertip (landmark #8) in canvas coordinates
    this.targetX = 0;
    this.targetY = 0;
    this.tip = {
      x: 0,
      y: 0,
      prevX: 0,
      prevY: 0,
      hasPrev: false,
      speed: 0,
      active: false,
      canSlice: false,
    };
  }

  /**
   * Initializes MediaPipe HandLandmarker strictly once across the entire session.
   */
  async init() {
    if (this.isModelReady && this.handLandmarker) return true;
    if (this.initPromise) return this.initPromise;

    this.isModelLoading = true;
    this.modelError = '';

    this.initPromise = (async () => {
      try {
        const vision = await import(MEDIAPIPE_BUNDLE_URL);
        const { FilesetResolver, HandLandmarker } = vision;
        const filesetResolver = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);

        const options = {
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.4,
          minHandPresenceConfidence: 0.4,
          minTrackingConfidence: 0.4,
        };

        try {
          this.handLandmarker = await HandLandmarker.createFromOptions(filesetResolver, {
            ...options,
            baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'GPU' },
          });
        } catch {
          this.handLandmarker = await HandLandmarker.createFromOptions(filesetResolver, {
            ...options,
            baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'CPU' },
          });
        }

        this.isModelReady = true;
        this.isModelLoading = false;
        this.debug.lastError = 'None';
        return true;
      } catch (err) {
        this.isModelLoading = false;
        this.isModelReady = false;
        this.initPromise = null;
        this.modelError =
          'Failed to load MediaPipe Hand Landmarker. Check local vendor files and reload.';
        this.debug.lastError = err?.message || String(err);
        console.error('HandTracker init error:', err);
        return false;
      }
    })();

    return this.initPromise;
  }

  resetTipHistory() {
    this.tip.hasPrev = false;
    this.tip.speed = 0;
    this.tip.active = false;
    this.tip.canSlice = false;
    this.filterX.reset();
    this.filterY.reset();
  }

  isValidLandmark(lm) {
    return (
      lm &&
      Number.isFinite(lm.x) &&
      Number.isFinite(lm.y) &&
      lm.x >= -0.05 &&
      lm.x <= 1.05 &&
      lm.y >= -0.05 &&
      lm.y <= 1.05
    );
  }

  updateFpsCounters(now) {
    const elapsed = now - this.debug._fpsWindowStart;
    if (elapsed >= 1000) {
      this.debug.cameraFps = Math.round((this.debug._camFrames * 1000) / elapsed);
      this.debug.detectionFps = Math.round((this.debug._detFrames * 1000) / elapsed);
      this.debug._camFrames = 0;
      this.debug._detFrames = 0;
      this.debug._fpsWindowStart = now;
    }
  }

  /**
   * Processes each new webcam frame safely with strictly monotonic integer timestamps.
   */
  update(canvasWidth, canvasHeight) {
    const video = this.camera.video;
    const now = performance.now();
    this.debug.videoReadyState = video ? video.readyState : 0;
    this.updateFpsCounters(now);

    if (
      !this.isModelReady ||
      !this.handLandmarker ||
      !this.camera.isReady ||
      !video ||
      video.readyState < 2 ||
      video.videoWidth === 0
    ) {
      this.isHandDetected = false;
      this.trackingState = 'lost';
      this.landmarks = null;
      this.debug.detectedHands = 0;
      this.resetTipHistory();
      return;
    }

    // Only run detector when a new video frame has arrived and no call is active
    if (video.currentTime === this.lastVideoTime) {
      this.glideCursor(now);
      this.handleInterFrameDecay(now);
      return;
    }
    this.lastVideoTime = video.currentTime;
    this.debug._camFrames++;

    if (this.isDetecting) {
      return;
    }

    // MediaPipe VIDEO mode requires strictly monotonically increasing integer ms timestamps
    const timestampMs = Math.max(this.lastTimestampMs + 1, Math.floor(now));
    this.lastTimestampMs = timestampMs;

    this.isDetecting = true;
    let result = null;
    try {
      result = this.handLandmarker.detectForVideo(video, timestampMs);
      this.debug._detFrames++;
    } catch (err) {
      this.debug.lastError = err?.message || String(err);
      this.isDetecting = false;
      this.handleTrackingMiss(now);
      return;
    }
    this.isDetecting = false;

    const handCount = result && result.landmarks ? result.landmarks.length : 0;
    this.debug.detectedHands = handCount;

    if (handCount > 0) {
      const hand = result.landmarks[0];
      const indexTip = hand[8];

      if (!this.isValidLandmark(indexTip)) {
        this.handleTrackingMiss(now);
        return;
      }

      this.landmarks = hand;
      this.isHandDetected = true;
      this.trackingState = 'stable';
      this.lastDetectedAt = now;

      if (this.wasLostLong) {
        this.wasLostLong = false;
        this.restoredUntil = now + 1800;
        this.tip.hasPrev = false;
        this.filterX.reset();
        this.filterY.reset();
      }

      const rawMapped = this.camera.normalizedToCanvas(
        indexTip.x,
        indexTip.y,
        canvasWidth,
        canvasHeight
      );

      const tSec = timestampMs / 1000;
      const smoothX = this.filterX.filter(rawMapped.x, tSec);
      const smoothY = this.filterY.filter(rawMapped.y, tSec);
      this.targetX = smoothX;
      this.targetY = smoothY;

      if (!this.tip.active) {
        this.tip.x = smoothX;
        this.tip.y = smoothY;
        this.tip.prevX = smoothX;
        this.tip.prevY = smoothY;
        this.tip.hasPrev = false;
        this.tip.active = true;
        this.tip.canSlice = false;
        this.tip.speed = 0;
      } else {
        const jumpDist = Math.hypot(smoothX - this.tip.x, smoothY - this.tip.y);
        if (jumpDist > canvasWidth * 0.45) {
          this.tip.x = smoothX;
          this.tip.y = smoothY;
          this.tip.prevX = smoothX;
          this.tip.prevY = smoothY;
          this.tip.hasPrev = false;
          this.tip.canSlice = false;
          this.tip.speed = 0;
        } else {
          this.tip.canSlice = true;
          this.glideCursor(now);
        }
      }
    } else {
      this.handleTrackingMiss(now);
    }
  }

  glideCursor(now) {
    const dtSec = Math.min(0.05, Math.max(0.001, (now - this.lastRenderAt) / 1000));
    this.lastRenderAt = now;
    if (!this.tip.active || !this.tip.canSlice) return;

    // Frame-rate-independent exponential glide toward targetX/targetY
    const alpha = 1 - Math.exp(-24 * dtSec);
    this.tip.prevX = this.tip.x;
    this.tip.prevY = this.tip.y;
    this.tip.x = this.tip.x + (this.targetX - this.tip.x) * alpha;
    this.tip.y = this.tip.y + (this.targetY - this.tip.y) * alpha;
    this.tip.speed = Math.hypot(this.tip.x - this.tip.prevX, this.tip.y - this.tip.prevY);
    this.tip.hasPrev = true;
  }

  handleInterFrameDecay(now) {
    if (this.trackingState === 'unstable' && now - this.lastDetectedAt > 650) {
      this.handleTrackingMiss(now);
    }
  }

  handleTrackingMiss(now) {
    this.landmarks = null;
    this.debug.detectedHands = 0;
    this.tip.speed = 0;
    this.tip.canSlice = false;
    this.tip.hasPrev = false;

    const elapsed = now - this.lastDetectedAt;
    if (this.lastDetectedAt > 0 && elapsed <= 650) {
      this.isHandDetected = true;
      this.trackingState = 'unstable';
    } else {
      this.isHandDetected = false;
      this.trackingState = 'lost';
      if (this.lastDetectedAt > 0) {
        this.wasLostLong = true;
      }
      this.resetTipHistory();
    }
  }

  /**
   * Draws only the index finger (landmarks #5-#8) for the Camera Test screen,
   * highlighting landmark #8 (the slicing tip).
   */
  drawDebugLandmarks(ctx, canvasWidth, canvasHeight) {
    if (!this.landmarks) return;

    ctx.save();
    ctx.strokeStyle = 'rgba(0, 245, 212, 0.85)';
    ctx.lineWidth = 3;

    for (const [startIdx, endIdx] of INDEX_FINGER_CONNECTIONS) {
      const a = this.camera.normalizedToCanvas(
        this.landmarks[startIdx].x,
        this.landmarks[startIdx].y,
        canvasWidth,
        canvasHeight
      );
      const b = this.camera.normalizedToCanvas(
        this.landmarks[endIdx].x,
        this.landmarks[endIdx].y,
        canvasWidth,
        canvasHeight
      );
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    [5, 6, 7, 8].forEach((idx) => {
      const lm = this.landmarks[idx];
      const p = this.camera.normalizedToCanvas(lm.x, lm.y, canvasWidth, canvasHeight);
      ctx.beginPath();
      if (idx === 8) {
        ctx.fillStyle = '#ff2e93';
        ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
      } else {
        ctx.fillStyle = '#00f5d4';
        ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      }
      ctx.fill();
    });

    ctx.restore();
  }
}
