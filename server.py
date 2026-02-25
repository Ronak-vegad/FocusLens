"""
FocusLens – Gaming Expression Session Tracker
FastAPI backend with session management and Ollama-powered analysis.
"""

import os
import json
import uuid
import time
import asyncio
import warnings
from datetime import datetime
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel
from typing import Optional
from dotenv import load_dotenv

load_dotenv()
warnings.filterwarnings("ignore", category=FutureWarning)

# --- Ollama LLM Setup ---
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3.2")
OLLAMA_HOST = os.getenv("OLLAMA_HOST", "http://localhost:11434")
ollama_client = None
ollama_model = OLLAMA_MODEL
USE_NEW_SDK = False

try:
    import ollama
    ollama_client = ollama.Client(host=OLLAMA_HOST)
    USE_NEW_SDK = True
    print(f"[LLM] Ollama client initialized (ollama SDK) — model: {OLLAMA_MODEL}")
except Exception:
    try:
        import requests as _req
        USE_NEW_SDK = False
        print(f"[LLM] Ollama HTTP fallback initialized — model: {OLLAMA_MODEL}")
    except Exception as e:
        print(f"[LLM] Failed to init Ollama: {e}. Analysis will be unavailable.")
        ollama_model = None

# --- FastAPI App ---
app = FastAPI(title="FocusLens – Gaming Expression Tracker")

# Serve static files
app.mount("/css", StaticFiles(directory="css"), name="css")
app.mount("/js", StaticFiles(directory="js"), name="js")

assets_dir = os.path.join(os.path.dirname(__file__), "assets")
if os.path.isdir(assets_dir):
    app.mount("/assets", StaticFiles(directory="assets"), name="assets")

# --- Session Storage ---
SESSIONS_DIR = Path("sessions")
SESSIONS_DIR.mkdir(exist_ok=True)

# In-memory active sessions
active_sessions: dict = {}


def _save_session(session_id: str, data: dict):
    """Persist session data to JSON file."""
    filepath = SESSIONS_DIR / f"{session_id}.json"
    with open(filepath, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, default=str)


def _load_session(session_id: str) -> dict:
    """Load a session from disk."""
    filepath = SESSIONS_DIR / f"{session_id}.json"
    if not filepath.exists():
        raise HTTPException(status_code=404, detail=f"Session {session_id} not found")
    with open(filepath, "r", encoding="utf-8") as f:
        return json.load(f)


# --- Pydantic Models ---
class SessionStart(BaseModel):
    name: str
    game: Optional[str] = "Unknown"


class EmotionSnapshot(BaseModel):
    dominantEmotion: str = "neutral"
    confidence: float = 0
    emotions: dict = {}
    movementIntensity: float = 0
    stressLevel: float = 0


# --- Routes ---
@app.get("/")
async def serve_index():
    return FileResponse("index.html")


@app.get("/favicon.ico")
async def favicon():
    return Response(status_code=204)


@app.get("/health")
async def health_check():
    return {
        "status": "ok",
        "ollama_model": ollama_model,
        "ollama_host": OLLAMA_HOST,
        "llm_available": (USE_NEW_SDK and ollama_client is not None) or (not USE_NEW_SDK and ollama_model is not None),
        "sdk_mode": "ollama_sdk" if USE_NEW_SDK else "http_fallback"
    }


# --- Session API ---
@app.post("/api/session/start")
async def start_session(body: SessionStart):
    session_id = str(uuid.uuid4())[:8]
    now = datetime.now().isoformat()

    session = {
        "id": session_id,
        "name": body.name,
        "game": body.game,
        "startTime": now,
        "endTime": None,
        "duration": 0,
        "status": "recording",
        "snapshots": [],
        "analysis": None,
    }

    active_sessions[session_id] = session
    _save_session(session_id, session)

    print(f"[Session] Started: {session_id} — {body.name} ({body.game})")
    return {"sessionId": session_id, "status": "recording"}


@app.post("/api/session/{session_id}/snapshot")
async def add_snapshot(session_id: str, body: EmotionSnapshot):
    # Check active sessions first, then disk
    session = active_sessions.get(session_id)
    if not session:
        session = _load_session(session_id)
        active_sessions[session_id] = session

    if session.get("status") != "recording":
        raise HTTPException(status_code=400, detail="Session is not recording")

    start_time = datetime.fromisoformat(session["startTime"])
    elapsed = (datetime.now() - start_time).total_seconds()

    snapshot = {
        "timestamp": datetime.now().isoformat(),
        "elapsed": round(elapsed, 1),
        "dominantEmotion": body.dominantEmotion,
        "confidence": body.confidence,
        "emotions": body.emotions,
        "movementIntensity": body.movementIntensity,
        "stressLevel": body.stressLevel,
    }

    session["snapshots"].append(snapshot)
    session["duration"] = round(elapsed)

    # Auto-save every 30 snapshots
    if len(session["snapshots"]) % 30 == 0:
        _save_session(session_id, session)

    return {"status": "ok", "snapshotCount": len(session["snapshots"])}


@app.post("/api/session/{session_id}/end")
async def end_session(session_id: str):
    session = active_sessions.get(session_id)
    if not session:
        session = _load_session(session_id)

    session["status"] = "completed"
    session["endTime"] = datetime.now().isoformat()

    start_time = datetime.fromisoformat(session["startTime"])
    session["duration"] = round((datetime.now() - start_time).total_seconds())

    _save_session(session_id, session)
    active_sessions.pop(session_id, None)

    print(f"[Session] Ended: {session_id} — {len(session['snapshots'])} snapshots, {session['duration']}s")
    return {
        "status": "completed",
        "duration": session["duration"],
        "snapshotCount": len(session["snapshots"])
    }


@app.post("/api/session/{session_id}/analyze")
async def analyze_session(session_id: str):
    session = _load_session(session_id)

    if not session.get("snapshots"):
        raise HTTPException(status_code=400, detail="No snapshots to analyze")

    snapshots = session["snapshots"]
    n = len(snapshots)
    duration = session.get("duration", 0)

    # --- Compute stats ---
    emotion_totals = {}
    total_stress = 0
    total_movement = 0
    peak_stress = {"value": 0, "time": 0}
    peak_frustration = {"value": 0, "time": 0}
    emotion_counts = {}

    for s in snapshots:
        em = s.get("dominantEmotion", "neutral")
        emotion_counts[em] = emotion_counts.get(em, 0) + 1

        for emo, val in s.get("emotions", {}).items():
            emotion_totals[emo] = emotion_totals.get(emo, 0) + val

        stress = s.get("stressLevel", 0)
        total_stress += stress
        total_movement += s.get("movementIntensity", 0)

        if stress > peak_stress["value"]:
            peak_stress = {"value": stress, "time": s.get("elapsed", 0)}

        frust = s.get("emotions", {}).get("frustrated", 0)
        if frust > peak_frustration["value"]:
            peak_frustration = {"value": frust, "time": s.get("elapsed", 0)}

    # Averages
    avg_emotions = {k: round(v / n, 1) for k, v in emotion_totals.items()}
    avg_stress = round(total_stress / n, 1)
    avg_movement = round(total_movement / n, 1)

    dominant_emotion = max(emotion_counts, key=emotion_counts.get) if emotion_counts else "neutral"
    dominant_pct = round(emotion_counts.get(dominant_emotion, 0) / n * 100)

    # Focus score: higher neutral/confident = more focused
    focus_raw = avg_emotions.get("neutral", 0) * 0.4 + avg_emotions.get("confident", 0) * 0.6
    focus_score = min(100, max(0, round(focus_raw)))

    # Mental health score: penalize stress and frustration
    mh_raw = 100 - (avg_stress * 0.4) - (avg_emotions.get("frustrated", 0) * 0.3) - (avg_emotions.get("stressed", 0) * 0.3)
    mental_health_score = min(100, max(0, round(mh_raw)))

    # Stress index
    stress_index = min(100, round(avg_stress))

    # Build timeline segments (group into 5-min blocks)
    block_size = max(1, duration // 12) if duration > 60 else max(1, duration // 6)
    timeline = []
    for i in range(0, len(snapshots), max(1, len(snapshots) // 12)):
        chunk = snapshots[i:i + max(1, len(snapshots) // 12)]
        if not chunk:
            break
        chunk_emotions = {}
        for s in chunk:
            for emo, val in s.get("emotions", {}).items():
                chunk_emotions[emo] = chunk_emotions.get(emo, 0) + val
        chunk_n = len(chunk)
        timeline.append({
            "time": _format_time(chunk[0].get("elapsed", 0)),
            "elapsed": chunk[0].get("elapsed", 0),
            "emotions": {k: round(v / chunk_n, 1) for k, v in chunk_emotions.items()},
            "dominantEmotion": max(chunk_emotions, key=chunk_emotions.get) if chunk_emotions else "neutral"
        })

    # Peak moments
    peak_moments = []
    if peak_stress["value"] > 50:
        peak_moments.append({
            "time": _format_time(peak_stress["time"]),
            "elapsed": peak_stress["time"],
            "type": "stress",
            "label": f"Peak stress: {round(peak_stress['value'])}%"
        })
    if peak_frustration["value"] > 40:
        peak_moments.append({
            "time": _format_time(peak_frustration["time"]),
            "elapsed": peak_frustration["time"],
            "type": "frustration",
            "label": f"Peak frustration: {round(peak_frustration['value'])}%"
        })

    # --- LLM Analysis ---
    ai_summary = ""
    suggestions = []

    has_llm = (USE_NEW_SDK and ollama_client) or (not USE_NEW_SDK and ollama_model)
    if has_llm:
        try:
            prompt = _build_analysis_prompt(
                duration, n, avg_emotions, avg_stress, avg_movement,
                dominant_emotion, dominant_pct, focus_score,
                mental_health_score, stress_index, peak_moments, session.get("game", "Unknown")
            )

            if USE_NEW_SDK:
                response = await asyncio.to_thread(
                    ollama_client.chat,
                    model=ollama_model or "llama3.2",
                    messages=[{"role": "user", "content": prompt}]
                )
                text = response["message"]["content"].strip()
            else:
                import requests
                resp = await asyncio.to_thread(
                    requests.post,
                    f"{OLLAMA_HOST}/api/generate",
                    json={"model": ollama_model or "llama3.2", "prompt": prompt, "stream": False}
                )
                resp_json = resp.json()
                if "error" in resp_json:
                    raise RuntimeError(resp_json["error"])
                text = resp_json["response"].strip()

            # Parse LLM response
            try:
                if text.startswith("```"):
                    text = text.split("\n", 1)[1]
                    text = text.rsplit("```", 1)[0]
                parsed = json.loads(text)
                ai_summary = parsed.get("summary", text)
                suggestions = parsed.get("suggestions", [])
            except json.JSONDecodeError:
                ai_summary = text
                suggestions = []

            print(f"[LLM] Analysis complete for session {session_id}")

        except Exception as e:
            print(f"[LLM] Analysis error: {e}")
            ai_summary = "AI analysis unavailable. Check Ollama connection."
            suggestions = _fallback_suggestions(avg_stress, focus_score, mental_health_score, duration)
    else:
        ai_summary = "AI analysis unavailable (no LLM configured)."
        suggestions = _fallback_suggestions(avg_stress, focus_score, mental_health_score, duration)

    # Build analysis object
    analysis = {
        "summary": ai_summary,
        "averageEmotions": avg_emotions,
        "dominantEmotion": dominant_emotion,
        "dominantEmotionPct": dominant_pct,
        "emotionCounts": emotion_counts,
        "timeline": timeline,
        "mentalHealthScore": mental_health_score,
        "stressIndex": stress_index,
        "focusScore": focus_score,
        "avgStress": avg_stress,
        "avgMovement": avg_movement,
        "suggestions": suggestions,
        "peakMoments": peak_moments,
        "totalSnapshots": n,
        "analyzedAt": datetime.now().isoformat()
    }

    session["analysis"] = analysis
    _save_session(session_id, session)

    return analysis


@app.get("/api/session/{session_id}")
async def get_session(session_id: str):
    return _load_session(session_id)


@app.get("/api/sessions")
async def list_sessions():
    sessions = []
    for filepath in sorted(SESSIONS_DIR.glob("*.json"), key=os.path.getmtime, reverse=True):
        try:
            with open(filepath, "r", encoding="utf-8") as f:
                data = json.load(f)
            sessions.append({
                "id": data.get("id"),
                "name": data.get("name"),
                "game": data.get("game"),
                "startTime": data.get("startTime"),
                "duration": data.get("duration", 0),
                "status": data.get("status"),
                "snapshotCount": len(data.get("snapshots", [])),
                "hasAnalysis": data.get("analysis") is not None,
                "dominantEmotion": data.get("analysis", {}).get("dominantEmotion") if data.get("analysis") else None,
                "mentalHealthScore": data.get("analysis", {}).get("mentalHealthScore") if data.get("analysis") else None,
            })
        except Exception:
            continue
    return sessions


# --- Helper Functions ---
def _format_time(seconds: float) -> str:
    """Format seconds to HH:MM:SS."""
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = int(seconds % 60)
    if h > 0:
        return f"{h}:{m:02d}:{s:02d}"
    return f"{m:02d}:{s:02d}"


def _build_analysis_prompt(duration, snapshot_count, avg_emotions, avg_stress, avg_movement,
                           dominant_emotion, dominant_pct, focus_score, mental_health_score,
                           stress_index, peak_moments, game_name) -> str:
    peaks_text = ""
    if peak_moments:
        peaks_text = "\n".join(f"  - {p['label']} at {p['time']}" for p in peak_moments)
    else:
        peaks_text = "  No significant peaks detected"

    return f"""You are a gaming wellness AI analyst. Analyze a player's facial expression data from a gaming session and provide mental health insights.

## Session Info
- Game: {game_name}
- Duration: {_format_time(duration)} ({snapshot_count} data points)

## Emotional Averages
{json.dumps(avg_emotions, indent=2)}

## Key Metrics
- Dominant Emotion: {dominant_emotion} ({dominant_pct}% of session)
- Average Stress Level: {avg_stress}%
- Average Movement: {avg_movement}%
- Focus Score: {focus_score}/100
- Mental Health Score: {mental_health_score}/100
- Stress Index: {stress_index}/100

## Peak Moments
{peaks_text}

## Your Task
Provide a JSON response with:
1. A "summary" — 2-3 sentence overall assessment of the player's emotional state
2. "suggestions" — array of 3-5 actionable wellness suggestions based on the data (sleep, breaks, hydration, exercise, etc.)

Respond ONLY with valid JSON (no markdown, no code fences):
{{
    "summary": "your assessment here",
    "suggestions": ["suggestion 1", "suggestion 2", "suggestion 3"]
}}
"""


def _fallback_suggestions(avg_stress, focus_score, mental_health_score, duration):
    """Rule-based suggestions when LLM is unavailable."""
    suggestions = []

    if avg_stress > 60:
        suggestions.append("🧘 Your stress levels were elevated. Try deep breathing exercises before your next session.")
    if avg_stress > 40:
        suggestions.append("💧 Stay hydrated! Drink water between matches to keep stress in check.")

    if focus_score < 40:
        suggestions.append("🎯 Your focus score was low. Try reducing distractions and playing in a quieter environment.")
    elif focus_score > 70:
        suggestions.append("🎯 Great focus! Your concentration was solid throughout the session.")

    if mental_health_score < 50:
        suggestions.append("😴 Consider getting more sleep. Rest directly impacts emotional resilience during gaming.")
        suggestions.append("🚶 Take a 10-minute walk between sessions to reset your mental state.")

    if duration > 3600:
        suggestions.append("⏰ You played for over an hour. Take a 15-minute break every hour to maintain peak performance.")
    elif duration > 7200:
        suggestions.append("⏰ Long session detected! Extended gaming can increase frustration. Set a timer for breaks.")

    if not suggestions:
        suggestions.append("✅ Your session looked balanced! Keep maintaining healthy gaming habits.")
        suggestions.append("💡 Tip: Track multiple sessions to see patterns in your emotional responses.")

    return suggestions


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
