/**
 * Session Dashboard Module
 * Renders post-session analysis: charts, scores, suggestions, peak moments.
 */
class SessionDashboard {
    constructor() {
        this._timelineChart = null;
        this._distributionChart = null;
    }

    /**
     * Render the full report from analysis data.
     */
    renderReport(session, analysis) {
        this._renderScores(analysis);
        this._renderStats(session, analysis);
        this._renderTimelineChart(session.snapshots);
        this._renderDistributionChart(analysis.emotionCounts || analysis.averageEmotions);
        this._renderAISummary(analysis.summary);
        this._renderSuggestions(analysis.suggestions || []);
        this._renderPeakMoments(analysis.peakMoments || []);
    }

    _renderScores(analysis) {
        // Mental Health
        this._animateScore('ringMentalHealth', 'scoreMentalHealth', analysis.mentalHealthScore || 0);
        // Focus
        this._animateScore('ringFocus', 'scoreFocus', analysis.focusScore || 0);
        // Stress
        this._animateScore('ringStress', 'scoreStress', analysis.stressIndex || 0);
    }

    _animateScore(ringId, numberId, value) {
        const ring = document.getElementById(ringId);
        const numEl = document.getElementById(numberId);
        if (!ring || !numEl) return;

        const circumference = 314.16; // 2 * PI * 50
        const offset = circumference - (value / 100) * circumference;

        // Animate after a short delay
        setTimeout(() => {
            ring.style.strokeDashoffset = offset;
        }, 200);

        // Animate number
        let current = 0;
        const step = Math.max(1, Math.floor(value / 30));
        const timer = setInterval(() => {
            current += step;
            if (current >= value) {
                current = value;
                clearInterval(timer);
            }
            numEl.textContent = current;
        }, 40);
    }

    _renderStats(session, analysis) {
        const duration = session.duration || 0;
        const h = Math.floor(duration / 3600);
        const m = Math.floor((duration % 3600) / 60);
        const s = duration % 60;
        const formatted = h > 0
            ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
            : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;

        this._setText('statDuration', formatted);
        this._setText('statSnapshots', analysis.totalSnapshots || session.snapshots?.length || 0);
        this._setText('statDominant', this._emotionEmoji(analysis.dominantEmotion) + ' ' + (analysis.dominantEmotion || '--'));
        this._setText('statAvgStress', `${analysis.avgStress || 0}%`);

        // Report header
        this._setText('reportTitle', session.name || 'Session Report');
        const date = session.startTime ? new Date(session.startTime).toLocaleDateString() : '';
        this._setText('reportMeta', `${session.game || ''} • ${date} • ${formatted}`);
    }

    _renderTimelineChart(snapshots) {
        if (!snapshots || snapshots.length === 0) return;

        const ctx = document.getElementById('timelineChart');
        if (!ctx) return;

        // Destroy previous chart
        if (this._timelineChart) this._timelineChart.destroy();

        const labels = snapshots.map(s => {
            const elapsed = s.elapsed || 0;
            const m = Math.floor(elapsed / 60);
            const sec = Math.floor(elapsed % 60);
            return `${m}:${String(sec).padStart(2, '0')}`;
        });

        // Sample if too many points
        const maxPoints = 60;
        let data = snapshots;
        let displayLabels = labels;
        if (snapshots.length > maxPoints) {
            const step = Math.ceil(snapshots.length / maxPoints);
            data = snapshots.filter((_, i) => i % step === 0);
            displayLabels = labels.filter((_, i) => i % step === 0);
        }

        const emotions = ['happy', 'frustrated', 'stressed', 'neutral', 'confident'];
        const colors = {
            happy: '#22c55e',
            frustrated: '#ef4444',
            stressed: '#f59e0b',
            neutral: '#94a3b8',
            confident: '#3b82f6'
        };

        const datasets = emotions.map(emo => ({
            label: emo.charAt(0).toUpperCase() + emo.slice(1),
            data: data.map(s => (s.emotions && s.emotions[emo]) || 0),
            borderColor: colors[emo],
            backgroundColor: colors[emo] + '20',
            borderWidth: 2,
            tension: 0.4,
            fill: false,
            pointRadius: 0,
            pointHoverRadius: 4,
        }));

        this._timelineChart = new Chart(ctx, {
            type: 'line',
            data: { labels: displayLabels, datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: {
                        position: 'top',
                        labels: { color: '#94a3b8', font: { size: 11 }, boxWidth: 12, padding: 12 }
                    }
                },
                scales: {
                    x: {
                        grid: { color: 'rgba(255,255,255,0.04)' },
                        ticks: { color: '#64748b', font: { size: 10 }, maxTicksLimit: 12 }
                    },
                    y: {
                        min: 0, max: 100,
                        grid: { color: 'rgba(255,255,255,0.04)' },
                        ticks: { color: '#64748b', font: { size: 10 }, callback: v => v + '%' }
                    }
                }
            }
        });
    }

    _renderDistributionChart(emotionData) {
        if (!emotionData) return;

        const ctx = document.getElementById('distributionChart');
        if (!ctx) return;

        if (this._distributionChart) this._distributionChart.destroy();

        const labels = Object.keys(emotionData).map(k => k.charAt(0).toUpperCase() + k.slice(1));
        const values = Object.values(emotionData);
        const colors = {
            happy: '#22c55e', Happy: '#22c55e',
            frustrated: '#ef4444', Frustrated: '#ef4444',
            stressed: '#f59e0b', Stressed: '#f59e0b',
            neutral: '#94a3b8', Neutral: '#94a3b8',
            confident: '#3b82f6', Confident: '#3b82f6',
        };
        const bgColors = Object.keys(emotionData).map(k => colors[k] || '#64748b');

        this._distributionChart = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels,
                datasets: [{
                    data: values,
                    backgroundColor: bgColors,
                    borderColor: 'rgba(10, 14, 26, 0.8)',
                    borderWidth: 3,
                    hoverBorderWidth: 0,
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '60%',
                plugins: {
                    legend: {
                        position: 'right',
                        labels: { color: '#94a3b8', font: { size: 11 }, padding: 12, boxWidth: 12 }
                    }
                }
            }
        });
    }

    _renderAISummary(summary) {
        const el = document.getElementById('aiSummary');
        if (!el) return;
        el.innerHTML = `<p>${summary || 'No AI analysis available.'}</p>`;
    }

    _renderSuggestions(suggestions) {
        const el = document.getElementById('suggestionsList');
        if (!el) return;

        if (!suggestions.length) {
            el.innerHTML = '<div class="suggestion-item">No suggestions available.</div>';
            return;
        }

        el.innerHTML = suggestions.map(s =>
            `<div class="suggestion-item fade-in">${s}</div>`
        ).join('');
    }

    _renderPeakMoments(peaks) {
        const section = document.getElementById('peakMomentsSection');
        const el = document.getElementById('peaksTimeline');
        if (!el || !section) return;

        if (!peaks.length) {
            section.classList.add('hidden');
            return;
        }
        section.classList.remove('hidden');

        el.innerHTML = peaks.map(p => `
            <div class="peak-item fade-in">
                <span class="peak-time">${p.time}</span>
                <span class="peak-label">${p.label}</span>
            </div>
        `).join('');
    }

    _emotionEmoji(emotion) {
        const map = {
            happy: '😊', frustrated: '😤', stressed: '😰',
            neutral: '😐', confident: '😎', sad: '😢',
            angry: '😡', surprised: '😲', fearful: '😨',
            disgusted: '🤢'
        };
        return map[emotion] || '🎭';
    }

    _setText(id, text) {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    }

    destroyCharts() {
        if (this._timelineChart) { this._timelineChart.destroy(); this._timelineChart = null; }
        if (this._distributionChart) { this._distributionChart.destroy(); this._distributionChart = null; }
    }
}

window.SessionDashboard = SessionDashboard;
