/**
 * Pose Tracker Module
 * Tracks body movement intensity using webcam frame differencing
 * (Lightweight alternative to full MediaPipe pose when it's not available)
 */
class PoseTracker {
    constructor() {
        this.isReady = false;
        this.video = null;
        this.prevFrame = null;
        this.movementIntensity = 0;
        this.smoothedIntensity = 0;
        this._trackingInterval = null;
        this._analysisCanvas = document.createElement('canvas');
        this._analysisCtx = this._analysisCanvas.getContext('2d', { willReadFrequently: true });
        this._analysisCanvas.width = 160; // Small for performance
        this._analysisCanvas.height = 120;
        this.onMovementUpdate = null;
    }

    init(videoEl) {
        this.video = videoEl;
        this.isReady = true;
        console.log('[PoseTracker] Initialized with frame differencing');
    }

    startTracking(intervalMs = 250) {
        if (!this.isReady || !this.video) return;

        this._trackingInterval = setInterval(() => {
            this._analyze();
        }, intervalMs);
    }

    stopTracking() {
        if (this._trackingInterval) {
            clearInterval(this._trackingInterval);
            this._trackingInterval = null;
        }
    }

    _analyze() {
        if (!this.video || this.video.readyState < 2) return;

        const ctx = this._analysisCtx;
        const w = this._analysisCanvas.width;
        const h = this._analysisCanvas.height;

        // Draw current frame
        ctx.drawImage(this.video, 0, 0, w, h);
        const currentFrame = ctx.getImageData(0, 0, w, h);

        if (this.prevFrame) {
            // Compare frames pixel by pixel
            let diff = 0;
            const data1 = this.prevFrame.data;
            const data2 = currentFrame.data;
            const totalPixels = w * h;

            for (let i = 0; i < data1.length; i += 16) { // Sample every 4th pixel
                const r = Math.abs(data1[i] - data2[i]);
                const g = Math.abs(data1[i + 1] - data2[i + 1]);
                const b = Math.abs(data1[i + 2] - data2[i + 2]);
                const pixelDiff = (r + g + b) / 3;
                if (pixelDiff > 20) { // Threshold to ignore noise
                    diff += pixelDiff;
                }
            }

            // Normalize to 0-100
            const sampledPixels = totalPixels / 4;
            this.movementIntensity = Math.min(100, Math.round((diff / sampledPixels) * 2));

            // Exponential moving average for smoothing
            this.smoothedIntensity = Math.round(
                this.smoothedIntensity * 0.7 + this.movementIntensity * 0.3
            );

            if (this.onMovementUpdate) {
                this.onMovementUpdate({
                    raw: this.movementIntensity,
                    smoothed: this.smoothedIntensity
                });
            }
        }

        this.prevFrame = currentFrame;
    }

    getIntensity() {
        return this.smoothedIntensity;
    }
}

window.PoseTracker = PoseTracker;
