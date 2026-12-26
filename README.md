# CropGuard — Hybrid Offline/Cloud Tomato & Potato Disease AI

CropGuard helps rural farmers identify **tomato and potato crop diseases** with high accuracy while respecting limited connectivity and metered mobile data.

## Key Features

- **100% Offline / Local Mode (0 KB data)**
  - Runs directly inside the farmer's browser via **ONNX Runtime Web (WASM)** — no internet, no server GPU, and zero CDN requests after first load.
  - Powered by `imaflower/plantvillage-mobilenetv3` (MobileNetV3-Small, **1.53M params**, **6.10 MB** single ONNX file, **99.77%** PlantVillage test accuracy across 15 classes: 10 Tomato, 3 Potato, plus 2 Pepper out-of-scope guards).
  - Service Worker (`frontend/sw.js`) caches the app shell, disease knowledge base, ONNX Runtime WASM, and model weights for full field offline use.
- **Optional Cloud AI Mode (Gemini Vision)**
  - Best for **cluttered real-world field photos**, **tomato fruits**, **potato tubers**, poor lighting, or uncertain local predictions.
  - Client-side compression shrinks images to ~40–80 KB JPEG before upload to minimize rural mobile data costs.
  - Supports either a server-side `GEMINI_API_KEY` or a personal key entered in **Settings**.
- **Smart Auto Mode (Recommended)**
  - Runs locally first (0 KB). If confidence falls below the configurable threshold (default `75%`), entropy is high, or a non-tomato/potato crop (Pepper) is detected, CropGuard recommends Cloud AI or saving to the **Offline Sync Queue**.
- **Offline Sync Queue & Scan History (IndexedDB)**
  - Save uncertain photos while offline in the field; upload them in one tap when connectivity returns.
- **Farmer-Friendly Action Guide & Read Aloud**
  - Includes plain-language urgency, symptoms, **low-cost organic remedies**, chemical active ingredients, prevention, extension-officer escalation guidance, and browser **Read Aloud** (Web Speech API).

## Quick Start

1. **Install Python dependencies** (already installed if running from setup):
   ```powershell
   pip install -r requirements.txt
   ```

2. **(Optional) Enable Cloud AI on the server**:
   Copy `backend/.env.example` to `backend/.env` and add your Gemini API key:
   ```env
   GEMINI_API_KEY=your_key_here
   ```
   Leave it blank to run strictly offline/local (users can also enter their own key in the browser Settings modal).

3. **Start the server**:
   ```powershell
   python backend/app.py
   ```
   Open http://localhost:8000 (or `http://<your-laptop-ip>:8000` from phones on the same village Wi-Fi!).

## Project Structure

```text
cropguard/
  backend/
    app.py                 # FastAPI server: /api/predict/local, /cloud, /auto, /health, /diseases
    .env.example           # Optional Gemini Cloud API config
  frontend/
    index.html             # Mobile-first PWA UI (Diagnose, Disease Guide, Sync Queue, History)
    styles.css             # High-contrast sunlit field-guide theme
    app.js                 # On-device ONNX Runtime Web + IndexedDB queue + Cloud fallback
    sw.js                  # Service Worker for 100% offline execution
    manifest.webmanifest   # Installable mobile PWA manifest
    data/diseases.json     # Shared agricultural disease knowledge base
    models/plantvillage-mobilenetv3/
      model_single.onnx    # Self-contained 6.10 MB FP32 MobileNetV3-Small model
      class_names.json     # Exact ordered label list
      model_meta.json      # Preprocessing & tensor specs
    vendor/ort/            # Locally vendored onnxruntime-web JS/WASM (no CDN)
  scripts/
    download_model.py      # Download base model from Hugging Face
    prepare_model.py       # Merge external weights into single ONNX & verify shapes
    download_ort_web.py    # Vendor onnxruntime-web assets for offline use
    train_local_model.py   # Optional PyTorch fine-tuning on real-world field photos
  requirements.txt
```

## Improving Real-World Field Accuracy

PlantVillage models score ~99.8% on clean lab leaf backgrounds, but real rural field photos (soil, shadows, hands, weeds, fruits, tubers) are harder. CropGuard handles this in two ways:
1. **Cloud AI escalation** whenever local confidence is low or when inspecting fruits/tubers/messy field scenes.
2. **Custom field fine-tuning** using `scripts/train_local_model.py` (train on PlantDoc + your own farmers' photos on a GPU/Colab and export directly back to `model_single.onnx`).

## Safety & Accuracy Notice

CropGuard is an assistive decision-support tool, not a replacement for professional agronomic diagnosis. For suspected **Late Blight** outbreaks or before applying strong chemical pesticides, consult your local agricultural extension office.
