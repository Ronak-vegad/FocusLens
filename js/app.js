/**
 * App.js – FocusLens Main Orchestrator
 * Manages views, session lifecycle, and connects detectors to the recorder.
 */
(async function () {
    // --- Module Instances ---
    const emotionDetector = new EmotionDetector();
    const poseTracker = new PoseTracker();
    const audioAnalyzer = new AudioAnalyzer();
    const sessionRecorder = new SessionRecorder();
    const sessionDashboard = new SessionDashboard();

    // --- DOM References ---
    const loadingScreen = document.getElementById('loadingScreen');
    const loadStatus = document.getElementById('loadStatus');
    const loadProgress = document.getElementById('loadProgress');

    // Views
    const sessionView = document.getElementById('sessionView');
    const reportView = document.getElementById('reportView');
    const historyView = document.getElementById('historyView');

    // Session controls
    const sessionNameInput = document.getElementById('sessionName');
    const gameNameInput = document.getElementById('gameName');
    const btnStartSession = document.getElementById('btnStartSession');
    const btnStopSession = document.getElementById('btnStopSession');
    const sessionInputRow = document.getElementById('sessionInputRow');
    const appBadge = document.getElementById('appBadge');
    const sessionTimer = document.getElementById('sessionTimer');
    const timerValue = document.getElementById('timerValue');
    const snapshotCountEl = document.getElementById('snapshotCount');

    // Navigation
    const btnHistory = document.getElementById('btnHistory');
    const btnFullscreen = document.getElementById('btnFullscreen');
    const btnBackFromReport = document.getElementById('btnBackFromReport');
    const btnBackFromHistory = document.getElementById('btnBackFromHistory');
    const btnNewSessionFromHistory = document.getElementById('btnNewSessionFromHistory');

    // State
    let _timerInterval = null;
    let _liveChart = null;
    let _liveChartData = { labels: [], datasets: [] };
    let _isDetecting = false;

    // --- View Management ---
    function showView(viewId) {
        [sessionView, reportView, historyView].forEach(v => v.classList.add('hidden'));
        const target = document.getElementById(viewId);
        if (target) target.classList.remove('hidden');
    }

    // --- Loading Sequence ---
    async function load() {
        try {
            updateLoading('Requesting camera access...', 10);
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { width: 640, height: 480, facingMode: 'user' }
            });
            const videoEl = document.getElementById('webcamVideo');
            videoEl.srcObject = stream;
            await new Promise(resolve => {
                videoEl.onloadedmetadata = () => { videoEl.play(); resolve(); };
            });

            updateLoading('Loading AI emotion models...', 30);
            await emotionDetector.init(videoEl, document.getElementById('emotionCanvas'));

            updateLoading('Initializing movement tracker...', 55);
            poseTracker.init(videoEl);

            updateLoading('Setting up audio analysis...', 70);
            await audioAnalyzer.init();

            updateLoading('Preparing interface...', 90);
            initLiveTimeline();

            updateLoading('Ready to track!', 100);
            await sleep(500);

            // Show session view
            loadingScreen.classList.add('fade-out');
            setTimeout(() => {
                loadingScreen.classList.add('hidden');
                showView('sessionView');
            }, 600);

            // Start detection pipelines (always running for live preview)
            startDetection();

        } catch (err) {
            console.error('[App] Init error:', err);
            updateLoading(`Error: ${err.message}. Please allow camera access and reload.`, 0);
        }
    }

    function updateLoading(status, progress) {
        if (loadStatus) loadStatus.textContent = status;
        if (loadProgress) loadProgress.style.width = `${progress}%`;
    }

    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // --- Detection Pipelines ---
    function startDetection() {
        if (_isDetecting) return;
        _isDetecting = true;

        emotionDetector.onEmotionUpdate = (data) => {
            updateEmotionDisplay(emotionDetector.getDisplayInfo());
            updateEmotionBars(emotionDetector.getSimplifiedEmotions());
            updateDetectionFps(data.fps);

            // Feed to recorder
            sessionRecorder.updateEmotionData(emotionDetector.getSimplifiedEmotions());
        };

        poseTracker.onMovementUpdate = (data) => {
            updateMeter('movementCircle', 'movementValue', data.smoothed);
            sessionRecorder.updateMovement(data.smoothed);
        };

        audioAnalyzer.onStressUpdate = (data) => {
            updateMeter('stressCircle', 'stressValue', data.smoothed);
            sessionRecorder.updateStress(data.smoothed);
        };

        emotionDetector.startDetection(200);
        poseTracker.startTracking(250);
        audioAnalyzer.startAnalysis(200);
    }

    // --- UI Update Functions ---
    function updateEmotionDisplay(info) {
        if (!info) return;
        const emojiEl = document.getElementById('emotionEmoji');
        const labelEl = document.getElementById('emotionLabel');
        const confEl = document.getElementById('emotionConfidence');
        if (emojiEl) emojiEl.textContent = info.emoji || '😐';
        if (labelEl) labelEl.textContent = info.label || 'Neutral';
        if (confEl) confEl.textContent = `${info.confidence || 0}%`;
    }

    function updateEmotionBars(emotions) {
        if (!emotions) return;
        const bars = { happy: 'Happy', frustrated: 'Frustrated', stressed: 'Stressed', neutral: 'Neutral', confident: 'Confident' };
        for (const [key, name] of Object.entries(bars)) {
            const val = emotions[key] || 0;
            const barEl = document.getElementById(`bar${name}`);
            const valEl = document.getElementById(`val${name}`);
            if (barEl) barEl.style.width = `${Math.min(100, val)}%`;
            if (valEl) valEl.textContent = `${Math.round(val)}%`;
        }

        // Update live timeline if recording
        if (sessionRecorder.isRecording) {
            updateLiveTimeline(emotions);
        }
    }

    function updateMeter(circleId, valueId, value) {
        const circle = document.getElementById(circleId);
        const valEl = document.getElementById(valueId);
        if (circle) {
            const circumference = 251.2;
            const offset = circumference - (value / 100) * circumference;
            circle.style.strokeDashoffset = offset;
        }
        if (valEl) valEl.textContent = Math.round(value);
    }

    function updateDetectionFps(fps) {
        const el = document.getElementById('detectionFps');
        if (el) el.textContent = `${fps || 0} FPS`;
    }

    // --- Live Timeline ---
    function initLiveTimeline() {
        const ctx = document.getElementById('liveTimeline');
        if (!ctx) return;

        _liveChartData = {
            labels: [],
            datasets: [
                { label: 'Happy', data: [], borderColor: '#22c55e', borderWidth: 1.5, tension: 0.4, pointRadius: 0, fill: false },
                { label: 'Frustrated', data: [], borderColor: '#ef4444', borderWidth: 1.5, tension: 0.4, pointRadius: 0, fill: false },
                { label: 'Stressed', data: [], borderColor: '#f59e0b', borderWidth: 1.5, tension: 0.4, pointRadius: 0, fill: false },
                { label: 'Neutral', data: [], borderColor: '#94a3b8', borderWidth: 1.5, tension: 0.4, pointRadius: 0, fill: false },
                { label: 'Confident', data: [], borderColor: '#3b82f6', borderWidth: 1.5, tension: 0.4, pointRadius: 0, fill: false },
            ]
        };

        _liveChart = new Chart(ctx, {
            type: 'line',
            data: _liveChartData,
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: { duration: 0 },
                plugins: { legend: { display: false } },
                scales: {
                    x: { display: false },
                    y: {
                        min: 0, max: 100, display: true,
                        grid: { color: 'rgba(255,255,255,0.04)' },
                        ticks: { display: false }
                    }
                }
            }
        });
    }

    function updateLiveTimeline(emotions) {
        if (!_liveChart) return;

        const maxPoints = 30;
        _liveChartData.labels.push('');
        if (_liveChartData.labels.length > maxPoints) _liveChartData.labels.shift();

        const emotionKeys = ['happy', 'frustrated', 'stressed', 'neutral', 'confident'];
        emotionKeys.forEach((key, i) => {
            _liveChartData.datasets[i].data.push(emotions[key] || 0);
            if (_liveChartData.datasets[i].data.length > maxPoints) {
                _liveChartData.datasets[i].data.shift();
            }
        });

        _liveChart.update('none');
    }

    // --- Session Flow ---
    btnStartSession.addEventListener('click', async () => {
        const name = sessionNameInput.value.trim() || `Session ${new Date().toLocaleTimeString()}`;
        const game = gameNameInput.value.trim() || 'Unknown';

        try {
            await sessionRecorder.startSession(name, game);

            // UI updates
            btnStartSession.classList.add('hidden');
            btnStopSession.classList.remove('hidden');
            sessionInputRow.classList.add('hidden');
            appBadge.textContent = '● RECORDING';
            appBadge.classList.add('recording');
            sessionTimer.classList.add('recording');

            // Start timer
            _timerInterval = setInterval(() => {
                timerValue.textContent = sessionRecorder.getElapsedFormatted();
            }, 1000);

        } catch (err) {
            alert('Failed to start session: ' + err.message);
        }
    });

    sessionRecorder.onSnapshotRecorded = (count) => {
        if (snapshotCountEl) snapshotCountEl.textContent = `${count} snapshots`;
    };

    btnStopSession.addEventListener('click', async () => {
        if (!confirm('End this session and generate analysis?')) return;

        const sessionId = await sessionRecorder.endSession();

        // Stop timer
        if (_timerInterval) { clearInterval(_timerInterval); _timerInterval = null; }

        // Reset UI
        btnStopSession.classList.add('hidden');
        btnStartSession.classList.remove('hidden');
        sessionInputRow.classList.remove('hidden');
        appBadge.textContent = 'READY';
        appBadge.classList.remove('recording');
        sessionTimer.classList.remove('recording');
        timerValue.textContent = '00:00:00';

        if (sessionId) {
            await showAnalysis(sessionId);
        }
    });

    // --- Analysis ---
    async function showAnalysis(sessionId) {
        // Show analyzing overlay
        const overlay = document.createElement('div');
        overlay.className = 'analyzing-overlay';
        overlay.innerHTML = `
            <div class="loader-ring"></div>
            <p class="analyzing-text">Analyzing your session...</p>
            <p class="analyzing-sub">Ollama is processing your emotional data</p>
        `;
        document.body.appendChild(overlay);

        try {
            // Call analyze endpoint
            const analyzeResp = await fetch(`/api/session/${sessionId}/analyze`, { method: 'POST' });
            const analysis = await analyzeResp.json();

            // Get full session data
            const sessionResp = await fetch(`/api/session/${sessionId}`);
            const session = await sessionResp.json();

            // Remove overlay
            overlay.remove();

            // Switch to report view
            showView('reportView');
            sessionDashboard.renderReport(session, analysis);

        } catch (err) {
            overlay.remove();
            console.error('[App] Analysis failed:', err);
            alert('Analysis failed. You can try again from the session history.');
            showView('sessionView');
        }
    }

    // --- Navigation ---
    btnHistory.addEventListener('click', () => {
        loadHistory();
        showView('historyView');
    });

    btnBackFromReport.addEventListener('click', () => {
        sessionDashboard.destroyCharts();
        showView('sessionView');
    });

    btnBackFromHistory.addEventListener('click', () => {
        showView('sessionView');
    });

    if (btnNewSessionFromHistory) {
        btnNewSessionFromHistory.addEventListener('click', () => {
            showView('sessionView');
        });
    }

    btnFullscreen.addEventListener('click', () => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen();
        } else {
            document.exitFullscreen();
        }
    });

    // --- Session History ---
    async function loadHistory() {
        const grid = document.getElementById('historyGrid');
        const empty = document.getElementById('historyEmpty');
        if (!grid) return;

        try {
            const resp = await fetch('/api/sessions');
            const sessions = await resp.json();

            if (!sessions.length) {
                grid.classList.add('hidden');
                empty.classList.remove('hidden');
                return;
            }

            grid.classList.remove('hidden');
            empty.classList.add('hidden');

            grid.innerHTML = sessions.map(s => {
                const date = s.startTime ? new Date(s.startTime).toLocaleDateString() : '';
                const time = s.startTime ? new Date(s.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
                const dur = formatDuration(s.duration || 0);
                const mhScore = s.mentalHealthScore;
                const scoreClass = mhScore >= 70 ? 'good' : mhScore >= 40 ? 'medium' : 'bad';
                const emoji = emotionEmoji(s.dominantEmotion);

                return `
                    <div class="history-card fade-in" data-session-id="${s.id}">
                        <div class="history-card-header">
                            <span class="history-card-title">${s.name || 'Unnamed Session'}</span>
                            <span class="history-card-game">${s.game || 'Unknown'}</span>
                        </div>
                        <div class="history-card-meta">
                            <span>📅 ${date} ${time}</span>
                            <span>⏱️ ${dur}</span>
                            <span>📸 ${s.snapshotCount} snapshots</span>
                        </div>
                        ${s.hasAnalysis ? `
                            <div class="history-card-scores">
                                <span class="history-score-badge ${scoreClass}">🧠 ${mhScore || '--'}</span>
                                <span class="history-score-badge">${emoji} ${s.dominantEmotion || '--'}</span>
                            </div>
                        ` : '<div class="history-card-scores"><span class="history-score-badge">⏳ Not analyzed</span></div>'}
                    </div>
                `;
            }).join('');

            // Click handlers
            grid.querySelectorAll('.history-card').forEach(card => {
                card.addEventListener('click', () => {
                    const id = card.dataset.sessionId;
                    viewSessionReport(id);
                });
            });

        } catch (err) {
            console.error('[App] Failed to load history:', err);
            grid.innerHTML = '<p style="color:var(--text-muted);padding:20px;">Failed to load session history.</p>';
        }
    }

    async function viewSessionReport(sessionId) {
        try {
            const resp = await fetch(`/api/session/${sessionId}`);
            const session = await resp.json();

            if (!session.analysis) {
                // Trigger analysis first
                await showAnalysis(sessionId);
            } else {
                showView('reportView');
                sessionDashboard.renderReport(session, session.analysis);
            }
        } catch (err) {
            console.error('[App] Failed to load session:', err);
            alert('Failed to load session.');
        }
    }

    // --- Helpers ---
    function formatDuration(seconds) {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        if (h > 0) return `${h}h ${m}m`;
        if (m > 0) return `${m}m ${s}s`;
        return `${s}s`;
    }

    function emotionEmoji(emotion) {
        const map = {
            happy: '😊', frustrated: '😤', stressed: '😰',
            neutral: '😐', confident: '😎'
        };
        return map[emotion] || '🎭';
    }

    // --- Start ---
    load();

})();
