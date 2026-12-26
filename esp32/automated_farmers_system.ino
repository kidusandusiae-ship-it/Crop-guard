/*
  Automated Farmers System — ESP32 Node Firmware (CropGuard Integrated)
  Upgraded from Arduino Uno R3 -> ESP32

  Features:
  - Temp & Humidity monitoring (DHT22; BME280 recommended for outdoor condensation)
  - Soil moisture auto-irrigation WITH closed-loop disease-aware scheduling
  - Dual-LDR single-axis solar panel tracker (servo)
  - Local Smith Period Late Blight risk counter (works offline)
  - Syncs hourly telemetry to CropGuard backend (/api/telemetry) and receives
    irrigation_mode ("normal" | "avoid_evening_wet" | "morning_base_only")

  Libraries required (Arduino Library Manager):
  - DHT sensor library (Adafruit)
  - ESP32Servo (Kevin Harrington)
  - ArduinoJson (Benoit Blanchon)
*/

#include <WiFi.h>
#include <HTTPClient.h>
#include <time.h>
#include <DHT.h>
#include <ESP32Servo.h>
#include <ArduinoJson.h>

// ---------- CONFIG ----------
const char* WIFI_SSID     = "YOUR_WIFI_NAME";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* SERVER_URL    = "http://192.168.1.100:8000/api/telemetry"; // Laptop running CropGuard
const char* DEVICE_ID     = "esp32-field-1";

// Pin map (ESP32 DevKit v1 — avoids ADC2 pins that conflict with Wi-Fi)
#define DHT_PIN       4
#define DHT_TYPE      DHT22
#define SOIL_PIN      34   // ADC1_CH6 (input only)
#define LDR_EAST_PIN  35   // ADC1_CH7 (input only)
#define LDR_WEST_PIN  32   // ADC1_CH4
#define SOLAR_V_PIN   33   // ADC1_CH5 (voltage divider!)
#define PUMP_RELAY    26   // Active LOW on most blue relay modules — adjust if needed
#define SERVO_PIN     18
#define ALERT_LED     2

// Calibration (measure your own dry/wet soil sensor ADC values!)
const int SOIL_DRY_ADC = 3100;
const int SOIL_WET_ADC = 1400;
const int MOISTURE_LOW_PCT  = 35;  // Start pump below this
const int MOISTURE_HIGH_PCT = 60;  // Stop pump above this

// Timezone offset (Ethiopia EAT = UTC+3)
const long GMT_OFFSET_SEC = 3 * 3600;

// Timing
const unsigned long TRACK_INTERVAL_MS  = 5000;     // Solar track every 5s
const unsigned long SENSOR_INTERVAL_MS = 30000;    // Control loop every 30s
const unsigned long UPLOAD_INTERVAL_MS = 3600000;  // Upload & Smith Period tick every 1h

// Relay polarity (true if module turns ON when pin is LOW)
const bool RELAY_ACTIVE_LOW = true;

// ---------- STATE ----------
DHT dht(DHT_PIN, DHT_TYPE);
Servo trackerServo;

int servoAngle = 90;
bool pumpOn = false;
String irrigationMode = "normal"; // Updated by CropGuard backend

// Local offline Smith Period state
int lastEvaluatedDay = -1;
int rh90HoursToday = 0;
float minTempToday = 100.0;
bool prevDaySmith = false;
bool localBlightAlert = false;

unsigned long lastTrackMs = 0;
unsigned long lastSensorMs = 0;
unsigned long lastUploadMs = 0;

void setPump(bool on) {
  pumpOn = on;
  digitalWrite(PUMP_RELAY, RELAY_ACTIVE_LOW ? (on ? LOW : HIGH) : (on ? HIGH : LOW));
}

int readSoilPercent() {
  int raw = analogRead(SOIL_PIN);
  int pct = map(raw, SOIL_DRY_ADC, SOIL_WET_ADC, 0, 100);
  return constrain(pct, 0, 100);
}

int getCurrentHour() {
  struct tm info;
  if (!getLocalTime(&info, 100)) return -1;
  return info.tm_hour;
}

int getCurrentDayOfYear() {
  struct tm info;
  if (!getLocalTime(&info, 100)) return -1;
  return info.tm_yday;
}

void trackSolarPanel() {
  int east = analogRead(LDR_EAST_PIN);
  int west = analogRead(LDR_WEST_PIN);
  int diff = east - west;
  const int DEADBAND = 120; // Stops jitter & saves power

  if (abs(diff) > DEADBAND) {
    if (diff > 0 && servoAngle < 170) servoAngle += 2;
    else if (diff < 0 && servoAngle > 10) servoAngle -= 2;
    trackerServo.write(servoAngle);
  }
}

void updateIrrigationControl(int soilPct, int hourNow) {
  // Disease-aware closed-loop watering rules:
  // 1. "morning_base_only" (high blight risk / confirmed Late Blight):
  //    only allow watering between 05:00–09:00 so foliage dries quickly.
  // 2. "avoid_evening_wet" (moderate humidity risk):
  //    block watering between 17:00–04:59.
  // 3. "normal": standard soil-moisture hysteresis.
  bool allowedWindow = true;
  if (hourNow >= 0) {
    if (irrigationMode == "morning_base_only" || localBlightAlert) {
      allowedWindow = (hourNow >= 5 && hourNow <= 9);
    } else if (irrigationMode == "avoid_evening_wet") {
      allowedWindow = (hourNow >= 5 && hourNow <= 16);
    }
  }

  if (!allowedWindow) {
    if (pumpOn) setPump(false);
    return;
  }

  if (!pumpOn && soilPct < MOISTURE_LOW_PCT) {
    setPump(true);
  } else if (pumpOn && soilPct >= MOISTURE_HIGH_PCT) {
    setPump(false);
  }
}

void evaluateOfflineSmithHour(float temp, float hum) {
  int day = getCurrentDayOfYear();
  if (day >= 0 && lastEvaluatedDay >= 0 && day != lastEvaluatedDay) {
    bool todayQualified = (rh90HoursToday >= 11 && minTempToday >= 10.0);
    localBlightAlert = (prevDaySmith && todayQualified);
    prevDaySmith = todayQualified;
    rh90HoursToday = 0;
    minTempToday = 100.0;
    digitalWrite(ALERT_LED, localBlightAlert ? HIGH : LOW);
  }
  if (day >= 0) lastEvaluatedDay = day;

  if (!isnan(temp) && temp < minTempToday) minTempToday = temp;
  if (!isnan(hum) && hum >= 90.0) rh90HoursToday++;
}

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 10000) {
    delay(250);
  }
  if (WiFi.status() == WL_CONNECTED) {
    configTime(GMT_OFFSET_SEC, 0, "pool.ntp.org");
  }
}

void uploadTelemetry(float temp, float hum, int soilPct, float solarV) {
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
    if (WiFi.status() != WL_CONNECTED) return;
  }

  HTTPClient http;
  http.begin(SERVER_URL);
  http.addHeader("Content-Type", "application/json");

  StaticJsonDocument<256> doc;
  doc["device_id"]     = DEVICE_ID;
  if (!isnan(temp)) doc["temperature"] = temp;
  if (!isnan(hum))  doc["humidity"]    = hum;
  doc["soil_moisture"] = soilPct;
  doc["solar_v"]       = solarV;
  doc["pump_on"]       = pumpOn;

  String body;
  serializeJson(doc, body);

  int code = http.POST(body);
  if (code == 200) {
    String resp = http.getString();
    StaticJsonDocument<512> resDoc;
    if (!deserializeJson(resDoc, resp)) {
      const char* mode = resDoc["irrigation_mode"];
      if (mode) irrigationMode = String(mode);
      const char* risk = resDoc["blight_risk"]["risk_level"];
      if (risk && String(risk) == "high") {
        digitalWrite(ALERT_LED, HIGH);
      }
      Serial.printf("[SYNC] irrigation_mode=%s risk=%s\n", irrigationMode.c_str(), risk ? risk : "?");
    }
  } else {
    Serial.printf("[SYNC] HTTP %d\n", code);
  }
  http.end();
}

void setup() {
  Serial.begin(115200);
  pinMode(PUMP_RELAY, OUTPUT);
  pinMode(ALERT_LED, OUTPUT);
  setPump(false);

  dht.begin();
  trackerServo.attach(SERVO_PIN);
  trackerServo.write(servoAngle);

  connectWiFi();
  Serial.println("Automated Farmers System (ESP32) ready.");
}

void loop() {
  unsigned long now = millis();

  if (now - lastTrackMs >= TRACK_INTERVAL_MS) {
    lastTrackMs = now;
    trackSolarPanel();
  }

  if (now - lastSensorMs >= SENSOR_INTERVAL_MS) {
    lastSensorMs = now;
    float temp = dht.readTemperature();
    float hum  = dht.readHumidity();
    int soilPct = readSoilPercent();
    updateIrrigationControl(soilPct, getCurrentHour());
    Serial.printf("T=%.1fC RH=%.1f%% Soil=%d%% Pump=%s Mode=%s\n",
                  temp, hum, soilPct, pumpOn ? "ON" : "OFF", irrigationMode.c_str());
  }

  if (now - lastUploadMs >= UPLOAD_INTERVAL_MS || lastUploadMs == 0) {
    lastUploadMs = now;
    float temp = dht.readTemperature();
    float hum  = dht.readHumidity();
    int soilPct = readSoilPercent();
    // Adjust multiplier to match your voltage divider resistor ratio!
    float solarV = (analogRead(SOLAR_V_PIN) / 4095.0) * 3.3 * 3.0;
    evaluateOfflineSmithHour(temp, hum);
    uploadTelemetry(temp, hum, soilPct, solarV);
  }
}
