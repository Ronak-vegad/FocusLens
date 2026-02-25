<p align="center">
  <h1 align="center">🔍 FocusLens</h1>
  <p align="center">
    <strong>Gaming Expression Intelligence — Track, Analyze & Improve Your Gaming Wellness</strong>
  </p>
  <p align="center">
    <a href="#features">Features</a> •
    <a href="#demo">Demo</a> •
    <a href="#tech-stack">Tech Stack</a> •
    <a href="#getting-started">Getting Started</a> •
    <a href="#api-reference">API Reference</a> •
    <a href="#project-structure">Project Structure</a> •
    <a href="#license">License</a>
  </p>
  <p align="center">
    <img src="https://img.shields.io/badge/python-3.10+-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python">
    <img src="https://img.shields.io/badge/FastAPI-0.115-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI">
    <img src="https://img.shields.io/badge/Ollama-LLM-FF6F00?style=for-the-badge&logo=ollama&logoColor=white" alt="Ollama">
    <img src="https://img.shields.io/badge/JavaScript-ES6+-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" alt="JavaScript">
    <img src="https://img.shields.io/badge/face--api.js-0.22.2-4285F4?style=for-the-badge&logo=google&logoColor=white" alt="face-api.js">
  </p>
</p>

---

## 📖 Overview

**FocusLens** is a real-time facial expression tracking application designed for gamers. It uses your webcam to detect emotions during gaming sessions, analyzes body movement and vocal stress levels, and generates AI-powered mental health insights using **Ollama LLM**. The goal is to help gamers understand their emotional patterns, manage stress, and build healthier gaming habits.

> 🧠 *"Understand your expressions. Improve your focus. Game healthier."*

---

## ✨ Features

### 🎭 Real-Time Emotion Detection
- Powered by **face-api.js** with TinyFaceDetector for lightweight, browser-based facial recognition
- Detects 7 core emotions: **Happy, Sad, Angry, Surprised, Fearful, Disgusted, Neutral**
- Maps raw emotions to gaming-centric categories: **Happy, Frustrated, Stressed, Neutral, Confident**
- Draws live face bounding boxes and landmark overlays on the webcam feed
- Runs at configurable intervals (default: 200ms) with real-time FPS display

### 🏃 Body Movement Tracking
- Lightweight frame-differencing algorithm — no external pose libraries required
- Compares consecutive webcam frames to compute pixel-level motion intensity
- Exponential moving average (EMA) smoothing for stable readings
- Outputs a normalized movement score (0–100%)

### 🎤 Vocal Stress Analysis
- Uses the **Web Audio API** to analyze microphone input in real-time
- Computes **RMS volume**, **spectral centroid**, and **spectral variance**
- Combines multiple audio features into a composite stress score
- EMA smoothing for consistent, jitter-free results

### 📊 Live Session Dashboard
- Real-time emotion bar charts with animated fills and color-coded gradients
- Circular SVG meters for movement intensity and stress level
- Live emotion timeline chart (Chart.js) showing the last 30 seconds
- Session timer with recording indicator

### 🧠 AI-Powered Post-Session Analysis
- Aggregates all snapshots into comprehensive session statistics
- Computes **Mental Health Score**, **Focus Score**, and **Stress Index** (0–100)
- Identifies **peak stress and frustration moments** with timestamps
- Generates emotion distribution charts (doughnut) and timeline charts (line)
- Sends session data to **Ollama LLM** for a personalized AI summary
- Provides 3–5 actionable **wellness suggestions** (sleep, hydration, breaks, etc.)
- Falls back to rule-based suggestions when LLM is unavailable

### 📋 Session History
- Browse all past sessions with status, duration, and dominant emotion
- View detailed reports for any completed session
- Sessions persist as JSON files on disk

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| **Backend** | [FastAPI](https://fastapi.tiangolo.com/) + [Uvicorn](https://www.uvicorn.org/) |
| **LLM** | [Ollama](https://ollama.com/) (default model: `llama3.2`) |
| **Emotion Detection** | [face-api.js](https://github.com/justadudewhohacks/face-api.js) v0.22.2 |
| **Charts** | [Chart.js](https://www.chartjs.org/) v4.4.0 |
| **Audio Analysis** | Web Audio API (native browser) |
| **Movement Tracking** | Canvas frame differencing (native browser) |
| **Frontend** | Vanilla HTML/CSS/JS with glassmorphism dark theme |
| **Fonts** | [Inter](https://fonts.google.com/specimen/Inter) + [JetBrains Mono](https://fonts.google.com/specimen/JetBrains+Mono) |

---

## 🚀 Getting Started

### Prerequisites

- **Python 3.10+**
- **Ollama** installed and running locally ([Install Ollama](https://ollama.com/download))
- A webcam and microphone
- A modern browser (Chrome/Edge recommended)

### 1. Clone the Repository

```bash
git clone https://github.com/<your-username>/FocusLens.git
cd FocusLens
```

### 2. Create a Virtual Environment

```bash
python -m venv .venv

# Windows
.venv\Scripts\activate

# macOS / Linux
source .venv/bin/activate
```

### 3. Install Dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure Environment Variables

```bash
cp .env.example .env
```

Edit `.env` and set your preferred Ollama model and host:

```env
OLLAMA_MODEL=llama3.2
OLLAMA_HOST=http://localhost:11434
```

### 5. Pull the Ollama Model

```bash
ollama pull llama3.2
```

### 6. Start the Ollama Server

```bash
ollama serve
```

### 7. Run the Application

```bash
python server.py
```

The app will be available at **[http://localhost:8000](http://localhost:8000)**

---

## 📸 Demo

### Session Recording View
> Start a session, name it, and watch real-time emotion bars, movement meters, and a live timeline update as you play.

### Post-Session Analysis Report
> After ending a session, get your Mental Health Score, Focus Score, Stress Index, emotion timeline, distribution chart, AI summary, and wellness suggestions — all in one beautiful dashboard.

---

## 📡 API Reference

### Health Check

```http
GET /health
```
Returns server status, LLM availability, and SDK mode.

---

### Start a Session

```http
POST /api/session/start
Content-Type: application/json

{
  "name": "Ranked Valorant",
  "game": "Valorant"
}
```

**Response:**
```json
{
  "sessionId": "ab4cd6b8",
  "status": "recording"
}
```

---

### Record a Snapshot

```http
POST /api/session/{session_id}/snapshot
Content-Type: application/json

{
  "dominantEmotion": "happy",
  "confidence": 82,
  "emotions": { "happy": 82, "neutral": 12, "frustrated": 4, "stressed": 1, "confident": 1 },
  "movementIntensity": 35,
  "stressLevel": 22
}
```

---

### End a Session

```http
POST /api/session/{session_id}/end
```

**Response:**
```json
{
  "status": "completed",
  "duration": 1245,
  "snapshotCount": 623
}
```

---

### Analyze a Session

```http
POST /api/session/{session_id}/analyze
```

Returns comprehensive analysis including mental health score, focus score, stress index, emotion timeline, AI summary, and wellness suggestions.

---

### Get a Session

```http
GET /api/session/{session_id}
```

---

### List All Sessions

```http
GET /api/sessions
```

---

## 📂 Project Structure

```
FocusLens/
├── server.py                  # FastAPI backend — session management, Ollama analysis
├── index.html                 # Main HTML — session, report & history views
├── requirements.txt           # Python dependencies
├── .env.example               # Environment variable template
│
├── css/
│   └── style.css              # Premium dark theme with glassmorphism
│
├── js/
│   ├── app.js                 # Main orchestrator — views, lifecycle, detection pipeline
│   ├── emotion-detector.js    # face-api.js emotion recognition module
│   ├── pose-tracker.js        # Frame-differencing movement tracker
│   ├── audio-analyzer.js      # Web Audio API vocal stress analyzer
│   ├── session-recorder.js    # Snapshot recorder & server communication
│   └── session-dashboard.js   # Post-session charts, scores & suggestions renderer
│
├── sessions/                  # Persisted session data (JSON)
│   └── *.json
│
└── assets/
    └── audio/                 # Audio assets
```

---

## ⚙️ How It Works

```
┌─────────────────────────────────────────────────┐
│                   Browser                        │
│                                                  │
│  ┌──────────┐  ┌──────────┐  ┌───────────────┐  │
│  │ Webcam   │  │ face-api  │  │ Emotion       │  │
│  │ Feed     ├──► .js       ├──► Detector      │  │
│  └──────────┘  └──────────┘  └───────┬───────┘  │
│                                      │           │
│  ┌──────────┐  ┌──────────────────┐  │           │
│  │ Webcam   │  │ Pose Tracker     │  │           │
│  │ Frames   ├──► (frame diff)     ├──┤           │
│  └──────────┘  └──────────────────┘  │           │
│                                      ▼           │
│  ┌──────────┐  ┌──────────────────┐ ┌─────────┐ │
│  │ Micro-   │  │ Audio Analyzer   │ │ Session │ │
│  │ phone    ├──► (Web Audio API)  ├─► Recorder│ │
│  └──────────┘  └──────────────────┘ └────┬────┘ │
│                                          │       │
└──────────────────────────────────────────┼───────┘
                                           │
                    Every 2 seconds        │
                    ┌──────────────────────▼──┐
                    │   FastAPI Backend       │
                    │   /api/session/snapshot  │
                    └──────────┬─────────────┘
                               │
                    On session end
                    ┌──────────▼─────────────┐
                    │   Ollama LLM           │
                    │   AI Analysis &        │
                    │   Wellness Suggestions  │
                    └────────────────────────┘
```

---

## 🧩 Modules

| Module | Description |
|--------|-------------|
| **EmotionDetector** | Initializes face-api.js models, runs periodic face detection, maps 7 raw emotions to 5 gaming-centric emotions, draws face boxes & landmarks |
| **PoseTracker** | Captures webcam frames on a hidden canvas, computes pixel differences between consecutive frames, outputs smoothed movement intensity |
| **AudioAnalyzer** | Requests mic access, performs FFT analysis for volume and spectral features, derives a composite stress level |
| **SessionRecorder** | Manages session lifecycle (start/end), aggregates detector data, sends snapshots to the backend every 2 seconds |
| **SessionDashboard** | Renders the post-session report — animated score rings, Chart.js timeline/distribution charts, AI summary, suggestions, peak moments |
| **App (Orchestrator)** | Coordinates all modules, manages view transitions, handles loading sequence, and wires up UI event listeners |

---

## 🤝 Contributing

Contributions are welcome! Feel free to open an issue or submit a pull request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## 📄 License

This project is open source and available under the [MIT License](LICENSE).

---

<p align="center">
  Made with ❤️ for healthier gaming
</p>
