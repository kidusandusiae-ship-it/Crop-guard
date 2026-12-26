# Automated Farmers System (Year 2 — ESP32 + CropGuard AI + Drone Screening)

This document ties together your Year 1 hardware project (**auto irrigator, solar-tracking panel, temp/humidity sensor, companion app**) with your Year 2 upgrades (**ESP32, CropGuard offline/cloud disease AI with Amharic mode, FAO Field Survey, and YDJA D73 two-tier scouting**).

---

## 1. End-to-End Closed-Loop Architecture

```text
  [YDJA D73 FPV Drone]         [ESP32 Field Node (Solar-Powered)]
   Manual low-alt video/          - Temp & Humidity (DHT22 / BME280)
   snapshots over plot            - Soil Moisture + Pump Relay
          |                       - Dual-LDR Solar Panel Tracker
          v                       - On-board Smith Period Counter
  1) CropGuard "Drone Check"             |
     ExG/VARI grid highlights            | POST /api/telemetry
     stressed zones (e.g. B2)            v
          |                     [CropGuard Hub / Local App]
          v                       - Offline MobileNetV3 ONNX (0 KB)
  2) Farmer walks W-pattern       - Optional Cloud Gemini Vision
     (or flagged zones) and       - Amharic (አማርኛ) + English + Audio
     runs "Field Survey"          - FAO 50 photos/ha sampling guide
          |                       - Smith Period & Blight Risk Engine
          +------------+-----------------+
                       v
        CLOSED-LOOP ACTION (sent back to ESP32!)
        - High risk / Late Blight -> "morning_base_only" watering
          (reduces leaf wetness hours & slows fungal spread)
        - Moderate risk           -> "avoid_evening_wet"
        - Low risk                -> "normal" soil-moisture auto-irrigation
```

---

## 2. Arduino Uno R3 -> ESP32 Upgrade (Why Judges Will Care)

| Feature | Year 1 (Uno R3) | Year 2 (ESP32) |
|---|---|---|
| Connectivity | None / external module | Built-in Wi-Fi + Bluetooth |
| Timekeeping | Needs external RTC for schedules | NTP sync (`pool.ntp.org`) |
| Sensor ADCs | 10-bit (0–1023) | 12-bit (0–4095) — finer soil/LDR resolution |
| Disease prediction | None | Runs offline **Smith Period** hourly risk tracker |
| Irrigation control | Moisture threshold only | **Disease-aware closed-loop watering** |
| Power | Always on | Supports deep sleep + solar/battery telemetry |

> **Hardware tip:** Use **ADC1 pins** (`GPIO 32–36, 39`) for analog sensors (`SOIL`, `LDR`, `SOLAR_V`). ADC2 pins conflict with Wi-Fi on ESP32!
> Also upgrade `DHT22` → **BME280** inside a ventilated white shade/radiation shield if possible — high humidity (`>= 90%`) causes condensation drift on cheaper DHT sensors.

---

## 3. Honest & Smart Way to Use the YDJA D73 Quadcopter

Let's be realistic about the hardware — **judges reward engineering honesty!**

- **What the YDJA D73 is:** A budget brushed-motor quadcopter (~6–8 min flight time, ~3.7V 600 mAh LiPo, ~100 m range, **no SDK, no GPS, no autonomous waypoints**, SD/720p Wi-Fi FPV if it's the D73WG variant).
- **What NOT to claim:** Autonomous waypoint mapping or directly spotting small Septoria/Early Blight spots from aerial video (motion blur + low resolution will produce false diagnoses).
- **Two-tier scouting workflow that ACTUALLY works:**
  1. **Tier 1 — Aerial Screening (YDJA D73):** Fly manually 3–5 m above a test plot and capture clear FPV snapshots looking down at rows. Load those snapshots into CropGuard's **Drone / Canopy** tab. It splits the image into a grid (`A1..D3`) and computes the **Excess Green Index (`ExG = 2g - r - b`)** offline — highlighting yellowing, bare, or stressed patches (e.g., `B3`).
  2. **Tier 2 — Ground Verification (CropGuard AI):** Walk straight to the flagged zones (plus a quick W-pattern / X-pattern check) and take sharp close-up leaf photos in shade. Run offline ONNX diagnosis (and Cloud AI if confidence is low).
- **Why this wins points:** Explain that *the same software pipeline works with any future GPS/mapping drone* — the D73 proves the concept cheaply for smallholder budgets!

*(Payload warning: avoid strapping heavy extra batteries or ESP32-CAM modules onto the ~416 g D73 — it will cut flight time drastically and overheat brushed motors.)*

---

## 4. Extra Competition-Winning Ideas (High Impact, Low Cost)

1. **Disease-Aware Closed-Loop Irrigation (Built!)** — Most projects build an irrigator *next to* a disease detector. Yours **connects them**: confirming Late Blight or hitting a 2-day Smith Period switches the pump to **morning-only base watering (05:00–09:00)** so leaves dry fast.
2. **Offline-First + Local Language (`አማርኛ`) + Voice Read-Aloud (Built!)** — Farmers with no signal and limited English literacy can actually use it in the field.
3. **Measure & Show "Impact Metrics" on Your Poster:**
   - **Mobile data saved:** `0 KB` per offline scan vs `~50 KB` compressed cloud escalation vs `~3–5 MB` raw smartphone photo.
   - **Water saved:** compare soil-moisture + disease-aware irrigation vs timed manual watering over 1 week.
   - **Blight warning lead time:** show how a 2-day **Smith Period** (`>= 11 hrs RH >= 90%`, `min T >= 10°C`) warns farmers *before* visible spots spread.
4. **Community Outbreak Alert (Future / Stretch Goal):** Add a cheap GSM/SMS module (SIM800L) or LoRa (SX1278) so when one node confirms Late Blight, neighboring farmers within a few kilometers get an automated Amharic/English alert.
5. **Standard Calibration Card:** Print a small white/grey card with a 5 cm ruler — placing infected leaves on it improves offline MobileNetV3 accuracy *and* lets judges see why your lab-vs-field gap shrinks.

---

## 5. Crisp 3-Minute Live Demo Script for Judges

1. **Problem (20s):** Late Blight can wipe out a tomato/potato plot in 1–2 weeks; rural farmers lack agronomists, reliable internet, and English tools.
2. **Prevent Before Symptoms (40s):** Show the **ESP32 sensor node + solar tracker** feeding live temperature/humidity into `/api/telemetry` to track a **Smith Period**.
3. **Two-Tier Drone + W-Pattern Check (40s):** Drop a **YDJA D73** top-down snapshot into **Drone / Canopy** → show stressed zone highlight → switch to **Field Survey** (enter `2 timad`) to show the FAO W-pattern plan.
4. **Offline AI + Amharic (45s):** Turn Airplane Mode ON, switch to **`አማርኛ`**, scan a tomato/potato leaf photo (`0 KB sent`), and hit **Read Aloud**.
5. **Closed-Loop Action (35s):** Show how high blight risk or a Late Blight detection automatically changes the ESP32 response from `normal` to **`morning_base_only`** — saving water *and* slowing disease spread.
