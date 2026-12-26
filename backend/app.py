"""CropGuard backend API — hybrid local ONNX + cloud Gemini Vision diagnosis.

Designed for rural tomato & potato farmers:
- Local mode runs offline using the lightweight MobileNetV3-Small ONNX model
  (15 PlantVillage classes, ~99.77% benchmark accuracy, ~6 MB total).
- Cloud mode sends photos to Gemini Vision API when a farmer lacks local compute,
  has a cluttered field photo / fruit / tuber photo, or gets low local confidence.
- Smart Auto mode checks locally first to save mobile data and only suggests or
  escalates to the cloud when needed.
"""

from __future__ import annotations

import base64
import io
import json
import mimetypes
import os
import pathlib
import re
import time
from typing import Any

import numpy as np
import requests
from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, ImageOps

try:
    import onnxruntime as ort
except Exception:
    ort = None  # Server still runs in cloud-only / static-PWA mode

ROOT = pathlib.Path(__file__).resolve().parent.parent
FRONTEND_DIR = ROOT / "frontend"
MODEL_DIR = FRONTEND_DIR / "models" / "plantvillage-mobilenetv3"
DISEASES_PATH = FRONTEND_DIR / "data" / "diseases.json"
CLASSES_PATH = MODEL_DIR / "class_names.json"
META_PATH = MODEL_DIR / "model_meta.json"

load_dotenv(ROOT / "backend" / ".env")
load_dotenv(ROOT / ".env")

# Register WASM & ONNX MIME types explicitly for Windows
mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("application/octet-stream", ".onnx")
mimetypes.add_type("application/manifest+json", ".webmanifest")

IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)
CONFIDENCE_THRESHOLD = float(os.getenv("LOCAL_CONFIDENCE_THRESHOLD", "0.75"))
DEFAULT_GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
TELEMETRY_LOG_PATH = ROOT / "backend" / "telemetry_log.json"

app = FastAPI(title="CropGuard AI", version="1.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class LocalModelEngine:
    def __init__(self) -> None:
        self.session = None
        self.input_name = "input"
        self.output_name = "output"
        self.classes: list[str] = []
        self.meta: dict[str, Any] = {}
        self.model_path: pathlib.Path | None = None
        self.diseases: dict[str, Any] = {}
        self.load()

    def load(self) -> None:
        if DISEASES_PATH.exists():
            self.diseases = json.loads(DISEASES_PATH.read_text(encoding="utf-8"))
        if CLASSES_PATH.exists():
            self.classes = json.loads(CLASSES_PATH.read_text(encoding="utf-8"))
        if META_PATH.exists():
            self.meta = json.loads(META_PATH.read_text(encoding="utf-8"))

        if ort is None:
            return

        for candidate in ("model_single.onnx", "model.onnx"):
            path = MODEL_DIR / candidate
            if path.exists():
                self.model_path = path
                self.session = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
                self.input_name = self.session.get_inputs()[0].name
                self.output_name = self.session.get_outputs()[0].name
                break

    @property
    def ready(self) -> bool:
        return self.session is not None and len(self.classes) > 0

    def preprocess(self, img: Image.Image) -> np.ndarray:
        """Exact match to training: EXIF orient -> RGB -> Resize(256) -> CenterCrop(224) -> ImageNet norm."""
        img = ImageOps.exif_transpose(img).convert("RGB")
        w, h = img.size
        short = min(w, h)
        scale = 256.0 / short
        new_w = max(224, int(round(w * scale)))
        new_h = max(224, int(round(h * scale)))
        img = img.resize((new_w, new_h), Image.Resampling.BILINEAR)

        left = (new_w - 224) // 2
        top = (new_h - 224) // 2
        img = img.crop((left, top, left + 224, top + 224))

        arr = np.asarray(img, dtype=np.float32) / 255.0
        arr = (arr - IMAGENET_MEAN) / IMAGENET_STD
        arr = np.transpose(arr, (2, 0, 1))  # HWC -> CHW
        return np.expand_dims(arr, axis=0)

    def predict(self, image_bytes: bytes) -> dict[str, Any]:
        if not self.ready:
            raise HTTPException(
                status_code=503,
                detail="Local ONNX model is not loaded on the server. Use on-device browser mode or run scripts/prepare_model.py.",
            )
        t0 = time.perf_counter()
        img = Image.open(io.BytesIO(image_bytes))
        tensor = self.preprocess(img)
        logits = self.session.run([self.output_name], {self.input_name: tensor})[0][0]
        elapsed_ms = (time.perf_counter() - t0) * 1000.0

        # Numerically stable softmax
        shifted = logits - np.max(logits)
        probs = np.exp(shifted) / np.sum(np.exp(shifted))

        # Top 5
        top_idx = np.argsort(probs)[::-1][:5]
        predictions = []
        for idx in top_idx:
            label = self.classes[int(idx)]
            info = self.diseases.get(label, {})
            predictions.append(
                {
                    "class_id": label,
                    "crop": info.get("crop", "Unknown"),
                    "name": info.get("name", label.replace("_", " ")),
                    "confidence": round(float(probs[int(idx)]), 4),
                    "severity": info.get("severity", "moderate"),
                    "is_healthy": info.get("is_healthy", False),
                }
            )

        best = predictions[0]
        best_info = self.diseases.get(best["class_id"], {})
        is_pepper = best["class_id"].startswith("Pepper")
        low_conf = best["confidence"] < CONFIDENCE_THRESHOLD
        needs_cloud_review = low_conf or is_pepper

        # Calculate entropy as an uncertainty signal
        entropy = float(-np.sum(probs * np.log(np.clip(probs, 1e-12, 1.0))))
        if entropy > 1.0:
            needs_cloud_review = True

        reason = None
        if is_pepper:
            reason = "The local model detected a Bell Pepper leaf rather than Tomato or Potato. If this is a tomato/potato photo, send it to Cloud AI for a second opinion."
        elif low_conf:
            reason = f"Confidence ({best['confidence'] * 100:.0f}%) is below our {CONFIDENCE_THRESHOLD * 100:.0f}% threshold. Field backgrounds, lighting, or fruit/tuber photos can reduce local accuracy — Cloud AI is recommended."
        elif entropy > 1.0:
            reason = "Multiple diseases scored similarly. Consider a Cloud AI check or retaking a closer photo in bright shade."

        return {
            "engine": "local-server-onnx",
            "model_name": self.meta.get("architecture", "MobileNetV3-Small"),
            "latency_ms": round(elapsed_ms, 1),
            "top_prediction": best,
            "alternatives": predictions[1:],
            "confidence_threshold": CONFIDENCE_THRESHOLD,
            "uncertainty_entropy": round(entropy, 3),
            "needs_cloud_review": needs_cloud_review,
            "review_reason": reason,
            "disease_info": best_info,
        }


engine = LocalModelEngine()


def _extract_json(text: str) -> dict[str, Any]:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        cleaned = cleaned[start : end + 1]
    return json.loads(cleaned)


def _call_gemini_cloud(
    image_bytes: bytes,
    mime_type: str,
    api_key: str,
    local_hint: str | None = None,
    language: str = "en",
) -> dict[str, Any]:
    t0 = time.perf_counter()
    # Resize large phone photos down before sending to cloud to save rural farmer data!
    img = ImageOps.exif_transpose(Image.open(io.BytesIO(image_bytes))).convert("RGB")
    max_side = 1024
    if max(img.size) > max_side:
        img.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=82, optimize=True)
    compact_bytes = buf.getvalue()
    b64 = base64.b64encode(compact_bytes).decode("ascii")

    valid_ids = list(engine.diseases.keys())
    hint_line = (
        f"\nAn offline on-device MobileNet model guessed: {local_hint}. "
        "Independently verify or correct it — do not blindly agree if the image disagrees."
        if local_hint
        else ""
    )

    prompt = f"""You are an expert agricultural plant pathologist helping rural farmers diagnose TOMATO and POTATO crop diseases (leaves, stems, fruits, or tubers).
Analyze this photo carefully. Look for real-world clues: concentric bullseye rings, water-soaked late blight blotches, white fuzzy mold, tiny gray Septoria spots with black dots, yellow halos, curling leaves, stippling/webbing from spider mites, tuber rot, or fruit lesions.
If the photo is NOT a tomato or potato (or is too blurry/dark/not a plant), set crop to what it actually is (or "Not a crop") and explain how to take a better photo.
Respond in clear, practical farmer-friendly language ({'English' if language == 'en' else language}).{hint_line}

Return ONLY valid JSON with this exact schema:
{{
  "crop": "Tomato" | "Potato" | "Other" | "Not a crop",
  "part_shown": "leaf" | "fruit" | "tuber" | "stem" | "whole plant" | "unknown",
  "matched_class_id": one of {json.dumps(valid_ids)} or null,
  "name": "Clear common disease name (or Healthy Tomato/Potato)",
  "scientific_name": "Pathogen name or No pathogen detected",
  "confidence": float between 0.0 and 1.0,
  "severity": "healthy" | "moderate" | "high" | "critical" | "unknown",
  "is_healthy": true | false,
  "urgency": "Short action timeframe",
  "summary": "1-2 plain sentences explaining what you see and what it means for the farmer",
  "visual_evidence": ["2-4 specific things visible in THIS photo"],
  "organic_treatment": ["3-4 low-cost rural-friendly organic/cultural steps"],
  "chemical_treatment": ["1-2 standard active ingredients with safety advice, or note if none needed"],
  "prevention": ["2-3 prevention steps"],
  "when_to_escalate": "When to contact a local agricultural extension officer",
  "agrees_with_local": true | false | null
}}"""

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{DEFAULT_GEMINI_MODEL}:generateContent"
    payload = {
        "contents": [
            {
                "parts": [
                    {"text": prompt},
                    {"inline_data": {"mime_type": "image/jpeg", "data": b64}},
                ]
            }
        ],
        "generationConfig": {
            "temperature": 0.15,
            "responseMimeType": "application/json",
        },
    }
    resp = requests.post(
        url,
        params={"key": api_key},
        json=payload,
        timeout=45,
    )
    if resp.status_code != 200:
        detail = resp.text[:400]
        raise HTTPException(status_code=502, detail=f"Cloud AI error ({resp.status_code}): {detail}")

    data = resp.json()
    try:
        text = data["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError) as exc:
        raise HTTPException(status_code=502, detail=f"Unexpected Cloud AI response format: {exc}")

    parsed = _extract_json(text)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    matched_id = parsed.get("matched_class_id")
    knowledge = engine.diseases.get(matched_id, {}) if matched_id else {}

    return {
        "engine": "cloud-gemini-vision",
        "model_name": DEFAULT_GEMINI_MODEL,
        "latency_ms": round(elapsed_ms, 1),
        "upload_kb": round(len(compact_bytes) / 1024.0, 1),
        "top_prediction": {
            "class_id": matched_id or f"cloud:{parsed.get('name', 'unknown')}",
            "crop": parsed.get("crop", "Unknown"),
            "part_shown": parsed.get("part_shown", "unknown"),
            "name": parsed.get("name", "Unknown condition"),
            "confidence": round(float(parsed.get("confidence", 0.5)), 4),
            "severity": parsed.get("severity", "unknown"),
            "is_healthy": bool(parsed.get("is_healthy", False)),
        },
        "agrees_with_local": parsed.get("agrees_with_local"),
        "visual_evidence": parsed.get("visual_evidence", []),
        "needs_cloud_review": False,
        "review_reason": None,
        "disease_info": {
            "crop": parsed.get("crop", knowledge.get("crop", "Unknown")),
            "name": parsed.get("name", knowledge.get("name", "Unknown")),
            "scientific_name": parsed.get("scientific_name", knowledge.get("scientific_name", "")),
            "severity": parsed.get("severity", knowledge.get("severity", "unknown")),
            "is_healthy": bool(parsed.get("is_healthy", False)),
            "urgency": parsed.get("urgency", knowledge.get("urgency", "")),
            "summary": parsed.get("summary", knowledge.get("summary", "")),
            "symptoms": parsed.get("visual_evidence", knowledge.get("symptoms", [])),
            "organic_treatment": parsed.get("organic_treatment", knowledge.get("organic_treatment", [])),
            "chemical_treatment": parsed.get("chemical_treatment", knowledge.get("chemical_treatment", [])),
            "prevention": parsed.get("prevention", knowledge.get("prevention", [])),
            "spread_risk": knowledge.get("spread_risk", ""),
            "when_to_escalate": parsed.get("when_to_escalate", knowledge.get("when_to_escalate", "")),
        },
    }


@app.get("/api/health")
def health() -> dict[str, Any]:
    cloud_configured = bool(os.getenv("GEMINI_API_KEY", "").strip())
    return {
        "status": "ok",
        "local_server_onnx_ready": engine.ready,
        "local_model": engine.meta or None,
        "cloud_configured": cloud_configured,
        "cloud_provider": "gemini" if cloud_configured else None,
        "cloud_model": DEFAULT_GEMINI_MODEL if cloud_configured else None,
        "confidence_threshold": CONFIDENCE_THRESHOLD,
        "num_diseases": len(engine.diseases),
    }


@app.get("/api/diseases")
def get_diseases() -> JSONResponse:
    return JSONResponse(engine.diseases)


# ---------------------------------------------------------------------------
# ESP32 Automated Farmers System Integration (telemetry + blight risk + closed-loop irrigation)
# ---------------------------------------------------------------------------

def _load_telemetry() -> list[dict[str, Any]]:
    if not TELEMETRY_LOG_PATH.exists():
        return []
    try:
        data = json.loads(TELEMETRY_LOG_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def _save_telemetry(entries: list[dict[str, Any]]) -> None:
    TELEMETRY_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    # Keep last 240 readings (~10 days of hourly samples)
    TELEMETRY_LOG_PATH.write_text(json.dumps(entries[-240:], indent=2), encoding="utf-8")


def _compute_blight_risk(entries: list[dict[str, Any]]) -> dict[str, Any]:
    """Compute simplified Smith Period & Wallin risk from recent hourly ESP32 readings."""
    if not entries:
        return {
            "risk_level": "unknown",
            "smith_day_count": 0,
            "rh90_hours_last_24h": 0,
            "min_temp_last_24h": None,
            "recommended_irrigation": "normal",
            "advice": "No ESP32 sensor readings yet.",
        }

    recent = entries[-24:]
    rh90_last_24 = sum(1 for e in recent if float(e.get("humidity", 0)) >= 90.0)
    temps_24 = [float(e["temperature"]) for e in recent if e.get("temperature") is not None]
    min_temp_24 = min(temps_24) if temps_24 else None

    # Previous 24h window for 2-day consecutive Smith Period check
    prev = entries[-48:-24] if len(entries) > 24 else []
    day1_ok = False
    if prev:
        rh90_prev = sum(1 for e in prev if float(e.get("humidity", 0)) >= 90.0)
        temps_prev = [float(e["temperature"]) for e in prev if e.get("temperature") is not None]
        day1_ok = rh90_prev >= 11 and bool(temps_prev) and min(temps_prev) >= 10.0

    day2_ok = rh90_last_24 >= 11 and min_temp_24 is not None and min_temp_24 >= 10.0

    # Check if latest reading/flag reports active late blight or high-humidity disease
    latest = entries[-1]
    active_disease = str(latest.get("active_disease") or "").lower()
    has_late_blight = "late_blight" in active_disease or "late blight" in active_disease

    smith_days = (2 if (day1_ok and day2_ok) else 1 if day2_ok else 0)
    if has_late_blight or smith_days >= 2:
        risk = "high"
        irr_mode = "morning_base_only"
        advice = "High blight risk (Smith Period or confirmed blight). Switch to morning-only base/drip watering and run a W-pattern field survey."
    elif smith_days == 1 or rh90_last_24 >= 8:
        risk = "moderate"
        irr_mode = "avoid_evening_wet"
        advice = "Humid canopy detected. Avoid evening/overhead watering so leaves dry before nightfall."
    else:
        risk = "low"
        irr_mode = "normal"
        advice = "Low fungal risk from recent temperature/humidity readings. Normal soil-moisture irrigation allowed."

    return {
        "risk_level": risk,
        "smith_day_count": smith_days,
        "rh90_hours_last_24h": rh90_last_24,
        "min_temp_last_24h": round(min_temp_24, 1) if min_temp_24 is not None else None,
        "recommended_irrigation": irr_mode,
        "advice": advice,
    }


@app.post("/api/telemetry")
async def ingest_telemetry(payload: dict[str, Any]) -> dict[str, Any]:
    """Receive readings from ESP32 (temp, humidity, soil_moisture, solar_v, battery_v, pump_on)."""
    entry = {
        "timestamp": int(payload.get("timestamp") or time.time()),
        "device_id": str(payload.get("device_id") or "esp32-node-1"),
        "temperature": payload.get("temperature"),
        "humidity": payload.get("humidity"),
        "soil_moisture": payload.get("soil_moisture"),
        "solar_v": payload.get("solar_v"),
        "battery_v": payload.get("battery_v"),
        "pump_on": bool(payload.get("pump_on", False)),
        "active_disease": payload.get("active_disease"),
    }
    entries = _load_telemetry()
    entries.append(entry)
    _save_telemetry(entries)
    risk = _compute_blight_risk(entries)
    return {
        "ok": True,
        "saved_count": min(len(entries), 240),
        "blight_risk": risk,
        # Returned straight to ESP32 for closed-loop irrigation control
        "irrigation_mode": risk["recommended_irrigation"],
    }


@app.get("/api/system/status")
def system_status() -> dict[str, Any]:
    entries = _load_telemetry()
    latest = entries[-1] if entries else None
    return {
        "latest_reading": latest,
        "reading_count": len(entries),
        "blight_risk": _compute_blight_risk(entries),
    }


@app.post("/api/predict/local")
async def predict_local(file: UploadFile = File(...)) -> dict[str, Any]:
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Empty image upload.")
    return engine.predict(data)


@app.post("/api/predict/cloud")
async def predict_cloud(
    file: UploadFile = File(...),
    local_hint: str | None = Form(default=None),
    language: str = Form(default="en"),
    x_gemini_api_key: str | None = Header(default=None),
) -> dict[str, Any]:
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Empty image upload.")
    api_key = (x_gemini_api_key or os.getenv("GEMINI_API_KEY") or "").strip()
    if not api_key:
        raise HTTPException(
            status_code=400,
            detail="Cloud AI is not configured yet. Add GEMINI_API_KEY to backend/.env or enter your own Gemini API key in Cloud Settings.",
        )
    return _call_gemini_cloud(
        data,
        mime_type=file.content_type or "image/jpeg",
        api_key=api_key,
        local_hint=local_hint,
        language=language,
    )


@app.post("/api/predict/auto")
async def predict_auto(
    file: UploadFile = File(...),
    language: str = Form(default="en"),
    x_gemini_api_key: str | None = Header(default=None),
) -> dict[str, Any]:
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Empty image upload.")
    local_res = engine.predict(data)
    api_key = (x_gemini_api_key or os.getenv("GEMINI_API_KEY") or "").strip()
    if local_res["needs_cloud_review"] and api_key:
        hint = f"{local_res['top_prediction']['name']} ({local_res['top_prediction']['confidence'] * 100:.0f}%)"
        cloud_res = _call_gemini_cloud(data, file.content_type or "image/jpeg", api_key, hint, language)
        cloud_res["local_first_pass"] = local_res
        cloud_res["engine"] = "auto-escalated-cloud"
        return cloud_res
    return local_res


# Serve static frontend (PWA)
@app.get("/")
def serve_index() -> FileResponse:
    return FileResponse(FRONTEND_DIR / "index.html")


@app.get("/sw.js")
def serve_sw() -> FileResponse:
    return FileResponse(
        FRONTEND_DIR / "sw.js",
        media_type="application/javascript",
        headers={"Service-Worker-Allowed": "/"},
    )


if FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    host = os.getenv("HOST", "0.0.0.0")
    print(f"CropGuard AI running at http://localhost:{port}")
    uvicorn.run(app, host=host, port=port)
