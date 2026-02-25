/**
 * Emotion Detector Module
 * Uses face-api.js for real-time facial emotion recognition
 */
class EmotionDetector {
    constructor() {
        this.isReady = false;
        this.video = null;
        this.canvas = null;
        this.ctx = null;
        this.detectionInterval = null;
        this.currentEmotions = null;
        this.dominantEmotion = 'neutral';
        this.dominantConfidence = 0;
        this.fps = 0;
        this._frameCount = 0;
        this._lastFpsTime = Date.now();
        this.onEmotionUpdate = null; // callback
        this._emotionMap = {
            happy: { label: 'Confident', emoji: '😊', category: 'confident' },
            sad: { label: 'Stressed', emoji: '😢', category: 'stressed' },
            angry: { label: 'Frustrated', emoji: '😤', category: 'frustrated' },
            fearful: { label: 'Stressed', emoji: '😰', category: 'stressed' },
            disgusted: { label: 'Frustrated', emoji: '🤢', category: 'frustrated' },
            surprised: { label: 'Confident', emoji: '😲', category: 'confident' },
            neutral: { label: 'Neutral', emoji: '😐', category: 'bored' }
        };
    }

    async init(videoEl, canvasEl) {
        this.video = videoEl;
        this.canvas = canvasEl;
        this.ctx = canvasEl.getContext('2d');

        // Load face-api.js models from CDN
        const MODEL_URL = 'https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@master/weights';

        await Promise.all([
            faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
            faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
            faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL)
        ]);

        this.isReady = true;
        console.log('[EmotionDetector] Models loaded successfully');
    }

    async startDetection(intervalMs = 200) {
        if (!this.isReady || !this.video) return;

        this.detectionInterval = setInterval(async () => {
            try {
                await this._detect();
            } catch (err) {
                // Silently handle detection errors (e.g., video not ready)
            }
        }, intervalMs);
    }

    stopDetection() {
        if (this.detectionInterval) {
            clearInterval(this.detectionInterval);
            this.detectionInterval = null;
        }
    }

    async _detect() {
        if (!this.video || this.video.readyState < 2) return;

        const startTime = performance.now();

        // Match canvas to video dimensions
        const displaySize = {
            width: this.video.videoWidth,
            height: this.video.videoHeight
        };
        if (this.canvas.width !== displaySize.width || this.canvas.height !== displaySize.height) {
            this.canvas.width = displaySize.width;
            this.canvas.height = displaySize.height;
            faceapi.matchDimensions(this.canvas, displaySize);
        }

        const detection = await faceapi
            .detectSingleFace(this.video, new faceapi.TinyFaceDetectorOptions({
                inputSize: 224,
                scoreThreshold: 0.4
            }))
            .withFaceLandmarks()
            .withFaceExpressions();

        // Clear canvas
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        if (detection) {
            // Resize results to display dimensions
            const resized = faceapi.resizeResults(detection, displaySize);

            // Draw face box with glow effect
            this._drawFaceBox(resized.detection.box);

            // Draw landmarks subtly
            this._drawLandmarks(resized.landmarks);

            // Process expressions
            this.currentEmotions = resized.expressions;
            this._updateDominantEmotion();

            // Track FPS
            this._frameCount++;
            const now = Date.now();
            if (now - this._lastFpsTime >= 1000) {
                this.fps = this._frameCount;
                this._frameCount = 0;
                this._lastFpsTime = now;
            }

            // Fire callback
            if (this.onEmotionUpdate) {
                this.onEmotionUpdate({
                    emotions: this.currentEmotions,
                    dominant: this.dominantEmotion,
                    confidence: this.dominantConfidence,
                    category: this._emotionMap[this._rawDominant]?.category || 'neutral',
                    fps: this.fps,
                    latencyMs: Math.round(performance.now() - startTime)
                });
            }
        }
    }

    _drawFaceBox(box) {
        const ctx = this.ctx;
        ctx.strokeStyle = '#06d6a0';
        ctx.lineWidth = 2;
        ctx.shadowColor = '#06d6a0';
        ctx.shadowBlur = 10;

        // Rounded rectangle
        const r = 8;
        const { x, y, width, height } = box;
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + width - r, y);
        ctx.quadraticCurveTo(x + width, y, x + width, y + r);
        ctx.lineTo(x + width, y + height - r);
        ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
        ctx.lineTo(x + r, y + height);
        ctx.quadraticCurveTo(x, y + height, x, y + height - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Corner accents
        const cLen = 15;
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#e040fb';

        // Top-left
        ctx.beginPath();
        ctx.moveTo(x, y + cLen);
        ctx.lineTo(x, y);
        ctx.lineTo(x + cLen, y);
        ctx.stroke();

        // Top-right
        ctx.beginPath();
        ctx.moveTo(x + width - cLen, y);
        ctx.lineTo(x + width, y);
        ctx.lineTo(x + width, y + cLen);
        ctx.stroke();

        // Bottom-left
        ctx.beginPath();
        ctx.moveTo(x, y + height - cLen);
        ctx.lineTo(x, y + height);
        ctx.lineTo(x + cLen, y + height);
        ctx.stroke();

        // Bottom-right
        ctx.beginPath();
        ctx.moveTo(x + width - cLen, y + height);
        ctx.lineTo(x + width, y + height);
        ctx.lineTo(x + width, y + height - cLen);
        ctx.stroke();
    }

    _drawLandmarks(landmarks) {
        const ctx = this.ctx;
        const positions = landmarks.positions;

        ctx.fillStyle = 'rgba(6, 214, 160, 0.3)';
        for (const pt of positions) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 1.2, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    _updateDominantEmotion() {
        if (!this.currentEmotions) return;

        let maxEmotion = 'neutral';
        let maxScore = 0;

        for (const [emotion, score] of Object.entries(this.currentEmotions)) {
            if (typeof score === 'number' && score > maxScore) {
                maxScore = score;
                maxEmotion = emotion;
            }
        }

        this._rawDominant = maxEmotion;
        this.dominantEmotion = this._emotionMap[maxEmotion]?.category || 'neutral';
        this.dominantConfidence = Math.round(maxScore * 100);
    }

    getSimplifiedEmotions() {
        if (!this.currentEmotions) {
            return { happy: 0, frustrated: 0, stressed: 0, neutral: 100, confident: 0 };
        }

        const e = this.currentEmotions;
        return {
            happy: Math.round(((e.happy || 0)) * 100),
            frustrated: Math.round(((e.angry || 0) + (e.disgusted || 0)) * 50),
            stressed: Math.round(((e.sad || 0) + (e.fearful || 0)) * 50),
            neutral: Math.round((e.neutral || 0) * 100),
            confident: Math.round(((e.happy || 0) + (e.surprised || 0)) * 50)
        };
    }

    getDisplayInfo() {
        const raw = this._rawDominant || 'neutral';
        const mapped = this._emotionMap[raw] || this._emotionMap.neutral;
        return {
            emoji: mapped.emoji,
            label: mapped.label,
            confidence: this.dominantConfidence
        };
    }
}

// Export as global
window.EmotionDetector = EmotionDetector;
