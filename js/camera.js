/**
 * camera.js
 * Manages WebRTC webcam stream, mirroring, cover-aspect coordinate mapping,
 * disconnection handling, and clean resource disposal.
 */

export class CameraManager {
  constructor(videoEl) {
    this.video = videoEl;
    this.stream = null;
    this.isReady = false;
    this.permissionState = 'prompt'; // 'prompt' | 'granted' | 'denied' | 'unavailable'
    this.errorMessage = '';
    this.onDisconnect = null;
    this.initPromise = null;
  }

  async init() {
    // Reuse active stream if already healthy
    if (this.stream && this.isReady && this.video.readyState >= 2) {
      return true;
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = this._initInternal();
    try {
      return await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  async _initInternal() {
    this.stop();
    this.errorMessage = '';

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.permissionState = 'unavailable';
      this.errorMessage =
        'Your browser does not support webcam access (WebRTC getUserMedia). Please use desktop Chrome, Edge, or Firefox.';
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 60, min: 24 },
          facingMode: 'user',
        },
        audio: false,
      });

      this.stream = stream;
      this.video.srcObject = stream;

      // Monitor unexpected camera disconnection
      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        videoTrack.onended = () => {
          this.isReady = false;
          this.permissionState = 'unavailable';
          this.errorMessage = 'Webcam was disconnected. Please reconnect and retry.';
          if (typeof this.onDisconnect === 'function') {
            this.onDisconnect(this.errorMessage);
          }
        };
      }

      await new Promise((resolve, reject) => {
        const onLoaded = () => {
          cleanup();
          resolve();
        };
        const onError = () => {
          cleanup();
          reject(new Error('Failed to load webcam video stream.'));
        };
        const cleanup = () => {
          this.video.removeEventListener('loadedmetadata', onLoaded);
          this.video.removeEventListener('error', onError);
        };
        if (this.video.readyState >= 1) {
          resolve();
        } else {
          this.video.addEventListener('loadedmetadata', onLoaded);
          this.video.addEventListener('error', onError);
        }
      });

      await this.video.play();
      this.isReady = true;
      this.permissionState = 'granted';
      return true;
    } catch (err) {
      this.isReady = false;
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        this.permissionState = 'denied';
        this.errorMessage =
          'Webcam permission was denied. Please allow camera access in your browser address bar and try again.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        this.permissionState = 'unavailable';
        this.errorMessage =
          'No webcam detected. Please connect a USB or built-in camera and click Retry.';
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        this.permissionState = 'unavailable';
        this.errorMessage =
          'Webcam is currently in use by another application. Close other camera apps and retry.';
      } else {
        this.permissionState = 'unavailable';
        this.errorMessage = err.message || 'Unable to initialize webcam.';
      }
      return false;
    }
  }

  stop() {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.onended = null;
        track.stop();
      }
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
    this.isReady = false;
  }

  /**
   * Computes cover-fit projection rect so mirrored video and MediaPipe normalized
   * coordinates align 1:1 with the gameplay canvas at any resolution.
   */
  getCoverMetrics(canvasWidth, canvasHeight) {
    const vw = this.video.videoWidth || 1280;
    const vh = this.video.videoHeight || 720;
    const scale = Math.max(canvasWidth / vw, canvasHeight / vh);
    const drawW = vw * scale;
    const drawH = vh * scale;
    const offsetX = (canvasWidth - drawW) / 2;
    const offsetY = (canvasHeight - drawH) / 2;
    return { vw, vh, drawW, drawH, offsetX, offsetY };
  }

  /**
   * Draws the mirrored live webcam onto the gameplay canvas as a blended layer
   * so the Fruit Slash background remains dominant while the player sees their hand.
   */
  drawToCanvas(ctx, canvasWidth, canvasHeight, alpha = 0.34) {
    if (!this.isReady || this.video.readyState < 2) return;
    const { drawW, drawH, offsetX, offsetY } = this.getCoverMetrics(canvasWidth, canvasHeight);

    ctx.save();
    ctx.globalAlpha = alpha;
    // Mirror horizontally so hand movement feels natural
    ctx.translate(canvasWidth, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(this.video, canvasWidth - (offsetX + drawW), offsetY, drawW, drawH);
    ctx.restore();
  }

  /**
   * Converts normalized MediaPipe coordinates [0..1] into mirrored canvas pixel coordinates.
   */
  normalizedToCanvas(normX, normY, canvasWidth, canvasHeight) {
    const { drawW, drawH, offsetX, offsetY } = this.getCoverMetrics(canvasWidth, canvasHeight);
    const mirroredX = 1 - normX;
    return {
      x: offsetX + mirroredX * drawW,
      y: offsetY + normY * drawH,
    };
  }
}
