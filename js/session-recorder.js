/**
 * Session Recorder Module
 * Records emotion snapshots during a session and communicates with the backend.
 */
class SessionRecorder {
    constructor() {
        this.sessionId = null;
        this.isRecording = false;
        this.startTime = null;
        this._snapshotInterval = null;
        this._snapshotCount = 0;
        this._localSnapshots = [];

        // Current data from detectors
        this._currentEmotion = {};
        this._currentMovement = 0;
        this._currentStress = 0;

        // Callbacks
        this.onSnapshotRecorded = null;
        this.onSessionStarted = null;
        this.onSessionEnded = null;
        this.onError = null;
    }

    async startSession(name, game) {
        try {
            const resp = await fetch('/api/session/start', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, game })
            });
            if (!resp.ok) throw new Error(`Server error: ${resp.status}`);

            const data = await resp.json();
            this.sessionId = data.sessionId;
            this.isRecording = true;
            this.startTime = Date.now();
            this._snapshotCount = 0;
            this._localSnapshots = [];

            // Start recording snapshots every 2 seconds
            this._snapshotInterval = setInterval(() => this._recordSnapshot(), 2000);

            console.log(`[SessionRecorder] Started session: ${this.sessionId}`);
            if (this.onSessionStarted) this.onSessionStarted(this.sessionId);

            return this.sessionId;
        } catch (err) {
            console.error('[SessionRecorder] Start failed:', err);
            if (this.onError) this.onError(err.message);
            throw err;
        }
    }

    async endSession() {
        if (!this.isRecording || !this.sessionId) return null;

        // Stop interval
        if (this._snapshotInterval) {
            clearInterval(this._snapshotInterval);
            this._snapshotInterval = null;
        }
        this.isRecording = false;

        try {
            const resp = await fetch(`/api/session/${this.sessionId}/end`, {
                method: 'POST'
            });
            if (!resp.ok) throw new Error(`Server error: ${resp.status}`);

            const data = await resp.json();
            console.log(`[SessionRecorder] Ended session: ${this.sessionId} — ${data.snapshotCount} snapshots`);

            const sessionId = this.sessionId;
            if (this.onSessionEnded) this.onSessionEnded(sessionId, data);

            return sessionId;
        } catch (err) {
            console.error('[SessionRecorder] End failed:', err);
            if (this.onError) this.onError(err.message);
            return this.sessionId;
        }
    }

    updateEmotionData(emotions) {
        if (emotions) this._currentEmotion = emotions;
    }

    updateMovement(intensity) {
        this._currentMovement = intensity || 0;
    }

    updateStress(level) {
        this._currentStress = level || 0;
    }

    async _recordSnapshot() {
        if (!this.isRecording || !this.sessionId) return;

        const emotions = this._currentEmotion;
        const dominantEmotion = this._getDominantEmotion(emotions);
        const confidence = emotions[dominantEmotion] || 0;

        const snapshot = {
            dominantEmotion,
            confidence: Math.round(confidence),
            emotions: { ...emotions },
            movementIntensity: this._currentMovement,
            stressLevel: this._currentStress,
        };

        // Store locally
        this._localSnapshots.push({
            ...snapshot,
            elapsed: this.getElapsedSeconds(),
            timestamp: Date.now()
        });

        // Send to server
        try {
            const resp = await fetch(`/api/session/${this.sessionId}/snapshot`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(snapshot)
            });
            if (resp.ok) {
                const data = await resp.json();
                this._snapshotCount = data.snapshotCount;
            }
        } catch (err) {
            // Silently continue — snapshots buffered locally
        }

        if (this.onSnapshotRecorded) {
            this.onSnapshotRecorded(this._snapshotCount, snapshot);
        }
    }

    _getDominantEmotion(emotions) {
        if (!emotions || Object.keys(emotions).length === 0) return 'neutral';
        return Object.entries(emotions).reduce((a, b) => a[1] > b[1] ? a : b)[0];
    }

    getElapsedSeconds() {
        if (!this.startTime) return 0;
        return Math.floor((Date.now() - this.startTime) / 1000);
    }

    getElapsedFormatted() {
        const total = this.getElapsedSeconds();
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;
        return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }

    getSnapshotCount() {
        return this._snapshotCount;
    }

    getLocalSnapshots() {
        return this._localSnapshots;
    }
}

window.SessionRecorder = SessionRecorder;
