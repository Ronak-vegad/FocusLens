/**
 * Audio Analyzer Module
 * Analyzes microphone input for vocal stress indicators using Web Audio API
 */
class AudioAnalyzer {
    constructor() {
        this.isReady = false;
        this.audioContext = null;
        this.analyser = null;
        this.source = null;
        this.stressLevel = 0;
        this.smoothedStress = 0;
        this._dataArray = null;
        this._freqArray = null;
        this._analysisInterval = null;
        this.onStressUpdate = null;
        this._hasPermission = false;
    }

    async init() {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true
                }
            });

            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            this.analyser = this.audioContext.createAnalyser();
            this.analyser.fftSize = 2048;
            this.analyser.smoothingTimeConstant = 0.8;

            this.source = this.audioContext.createMediaStreamSource(stream);
            this.source.connect(this.analyser);

            const bufferLength = this.analyser.frequencyBinCount;
            this._dataArray = new Uint8Array(bufferLength);
            this._freqArray = new Float32Array(bufferLength);

            this._hasPermission = true;
            this.isReady = true;
            console.log('[AudioAnalyzer] Initialized successfully');
        } catch (err) {
            console.warn('[AudioAnalyzer] Mic access denied or unavailable:', err.message);
            this.isReady = true;
            this._hasPermission = false;
        }
    }

    startAnalysis(intervalMs = 200) {
        if (!this._hasPermission) return;

        this._analysisInterval = setInterval(() => {
            this._analyze();
        }, intervalMs);
    }

    stopAnalysis() {
        if (this._analysisInterval) {
            clearInterval(this._analysisInterval);
            this._analysisInterval = null;
        }
    }

    _analyze() {
        if (!this.analyser) return;

        // Get time domain data for volume
        this.analyser.getByteTimeDomainData(this._dataArray);

        // Calculate RMS volume
        let sumSquares = 0;
        for (let i = 0; i < this._dataArray.length; i++) {
            const normalized = (this._dataArray[i] - 128) / 128;
            sumSquares += normalized * normalized;
        }
        const rms = Math.sqrt(sumSquares / this._dataArray.length);
        const volume = Math.min(100, Math.round(rms * 400));

        // Get frequency data for pitch analysis
        this.analyser.getFloatFrequencyData(this._freqArray);

        // Calculate spectral centroid (higher = more stressed voice)
        let weightedSum = 0;
        let totalMagnitude = 0;
        const sampleRate = this.audioContext.sampleRate;
        const binSize = sampleRate / this.analyser.fftSize;

        for (let i = 0; i < this._freqArray.length; i++) {
            const magnitude = Math.pow(10, this._freqArray[i] / 20);
            const frequency = i * binSize;
            weightedSum += frequency * magnitude;
            totalMagnitude += magnitude;
        }

        const spectralCentroid = totalMagnitude > 0 ? weightedSum / totalMagnitude : 0;

        // Calculate spectral variance (higher variance = more stressed)
        let varianceSum = 0;
        for (let i = 0; i < this._freqArray.length; i++) {
            const magnitude = Math.pow(10, this._freqArray[i] / 20);
            const frequency = i * binSize;
            const diff = frequency - spectralCentroid;
            varianceSum += diff * diff * magnitude;
        }
        const spectralVariance = totalMagnitude > 0 ? varianceSum / totalMagnitude : 0;

        // Combine indicators into stress score
        // Higher volume + higher spectral centroid + higher variance = more stress
        const volumeStress = Math.min(50, volume * 0.5);
        const pitchStress = Math.min(30, (spectralCentroid / 3000) * 30);
        const varianceStress = Math.min(20, (Math.sqrt(spectralVariance) / 2000) * 20);

        this.stressLevel = Math.round(volumeStress + pitchStress + varianceStress);

        // Smooth with EMA
        this.smoothedStress = Math.round(
            this.smoothedStress * 0.8 + this.stressLevel * 0.2
        );

        if (this.onStressUpdate) {
            this.onStressUpdate({
                raw: this.stressLevel,
                smoothed: this.smoothedStress,
                volume: volume,
                spectralCentroid: Math.round(spectralCentroid)
            });
        }
    }

    getStressLevel() {
        return this.smoothedStress;
    }

    hasPermission() {
        return this._hasPermission;
    }
}

window.AudioAnalyzer = AudioAnalyzer;
