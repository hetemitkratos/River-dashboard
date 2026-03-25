/**
 * Smart Water Quality Monitoring — Full-Feature Server (Local Dev)
 * =================================================================
 * Self-contained with ALL roadmap features integrated:
 *
 * ✅ Step 1: Weather API Integration (Open-Meteo)
 * ✅ Step 2: Persistent Storage (JSON file persistence)
 * ✅ Step 3: Enhanced ML (Z-score + spike + flatline detection)
 * ✅ Step 4: Data Fusion Intelligence (weather × water quality)
 * ✅ Step 5: Predictive Analytics (turbidity/DO/pH forecasting)
 * ✅ Step 6: Advanced Alerting (typed, context-aware, deduplicated)
 * ✅ Step 7: Enhanced Sensor Health (ONLINE/OFFLINE/CRITICAL)
 * ✅ Step 8: Analytics Engine + New APIs
 * ✅ Step 9: Frontend-ready endpoints
 * ✅ Step 10: River Baselines + Deviation Analysis
 * ✅ Step 11: Explainability Engine
 *
 * Pipeline (14 steps):
 *   MQTT → Validate → Season → Weather → Baseline → Compliance
 *   → Anomaly → Fusion → Predict → Explain → Store → Alert (dedup)
 *   → Persist → WebSocket
 */
const net = require("net");
const http = require("http");
const express = require("express");
const cors = require("cors");
const mqtt = require("mqtt");
const Aedes = require("aedes");

const db = require("./db");
const { validatePayload } = require("./validation");
const { evaluateCompliance } = require("./compliance");
const { getSeason } = require("./season");
const { isDuplicateAlert, connectRedis } = require("./alertDedup");
const { updateSensorHealth, getOfflineSensors } = require("./sensorHealth");
const { initWebSocket, broadcast } = require("./ws");
const { detectAnomaly } = require("./anomaly");
const { startGenerator } = require("./dataGenerator");
const { getWeatherForSensor, getAllSensorWeather } = require("./weatherService");
const { analyzeDataFusion } = require("./dataFusion");
const { generatePrediction, storePrediction, getAllPredictions, getPrediction } = require("./predictions");
const { initPersistence, startPeriodicSave } = require("./persistence");
const { getBaseline, computeDeviation, getAllBaselines } = require("./waterDataService");
const { generateExplanation } = require("./explainability");

// NEW Intelligence Layers
const { calculateWQI } = require("./wqiService");
const { detectEvent } = require("./eventDetection");
const { analyzeRootCause } = require("./rootCause");

const PORT = process.env.PORT || 3001;
const MQTT_PORT = 1883;

// ── Weather cache per sensor (for pipeline use) ────────────
const latestWeather = new Map();

// ── Explanations store (ring buffer, last 100) ─────────────
const explanationsStore = [];
const MAX_EXPLANATIONS = 100;
function storeExplanation(entry) {
  explanationsStore.push(entry);
  if (explanationsStore.length > MAX_EXPLANATIONS) explanationsStore.shift();
}

// ── WebSocket debounce (per sensor, max once per 10s) ───────
const WS_DEBOUNCE_MS = 10_000;
const lastBroadcast = new Map();
function shouldBroadcast(sensorId) {
  const now = Date.now();
  const last = lastBroadcast.get(sensorId) || 0;
  if (now - last < WS_DEBOUNCE_MS) return false;
  lastBroadcast.set(sensorId, now);
  return true;
}

// ── Periodic weather fetch for all sensors ─────────────────
async function refreshWeatherData() {
  try {
    const allWeather = await getAllSensorWeather();
    for (const [sensorId, data] of Object.entries(allWeather)) {
      latestWeather.set(sensorId, data);
    }
    console.log("[WEATHER] Refreshed weather data for all sensors");
  } catch (err) {
    console.error("[WEATHER] Refresh error:", err.message);
  }
}

// ── Express App ────────────────────────────────────────────
const app = express();
app.use(cors());
app.use(express.json());

// Health check
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    mode: "local-dev-full",
    features: ["weather", "persistence", "ml", "fusion", "predictions", "analytics", "baselines", "explainability"],
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

// ── Core API Routes ────────────────────────────────────────

app.get("/api/sensors", (req, res) => {
  const data = db.getSensorsWithLatest();
  res.json({ success: true, count: data.length, data });
});

app.get("/api/water-quality", (req, res) => {
  const result = db.getWaterQualityData(req.query);
  res.json({ success: true, ...result });
});

app.get("/api/alerts", (req, res) => {
  const result = db.getAlertsData(req.query);
  res.json({ success: true, ...result });
});

app.get("/api/sensor-health", (req, res) => {
  const result = db.getSensorHealth();
  res.json({ success: true, ...result });
});

app.get("/api/compliance-timeline", (req, res) => {
  const result = db.getComplianceTimeline(req.query);
  res.json({ success: true, data: result });
});

// ── NEW: Weather API ───────────────────────────────────────

app.get("/api/weather", async (req, res) => {
  try {
    const allWeather = {};
    for (const [sensorId, data] of latestWeather) {
      allWeather[sensorId] = data;
    }
    res.json({ success: true, data: allWeather });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get("/api/weather/:sensorId", async (req, res) => {
  try {
    const weather = await getWeatherForSensor(req.params.sensorId);
    if (!weather) return res.status(404).json({ error: "Sensor not found" });
    res.json({ success: true, data: weather });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── NEW: Analytics API ─────────────────────────────────────

app.get("/api/analytics", (req, res) => {
  const result = db.getAnalytics(req.query);
  res.json({ success: true, ...result });
});

// ── NEW: Predictions API ───────────────────────────────────

app.get("/api/predictions", (req, res) => {
  const { sensor_id } = req.query;
  if (sensor_id) {
    const pred = getPrediction(sensor_id);
    if (!pred) return res.json({ success: true, data: null, message: "No prediction yet" });
    return res.json({ success: true, data: pred });
  }
  const all = getAllPredictions();
  res.json({ success: true, count: all.length, data: all });
});

// ── NEW: Baselines API ────────────────────────────────────

app.get("/api/baselines", (req, res) => {
  const season = req.query.season || "pre_monsoon";
  const sensor_id = req.query.sensor_id;
  if (sensor_id) {
    const baseline = getBaseline(sensor_id, season);
    if (!baseline) return res.status(404).json({ error: "Sensor not found" });
    return res.json({ success: true, data: baseline });
  }
  res.json({ success: true, data: getAllBaselines(season) });
});

// ── NEW: Explanations API ─────────────────────────────────

app.get("/api/explanations", (req, res) => {
  const { sensor_id, severity, limit = 50 } = req.query;
  let results = [...explanationsStore];
  if (sensor_id) results = results.filter((e) => e.sensor_id === sensor_id);
  if (severity) results = results.filter((e) => e.severity === severity);
  results.reverse(); // newest first
  results = results.slice(0, parseInt(limit));
  res.json({ success: true, count: results.length, data: results });
});

// ── HTTP + WebSocket Server ────────────────────────────────
const server = http.createServer(app);
initWebSocket(server);

// ── Embedded MQTT Broker (aedes) ───────────────────────────
const aedes = new Aedes();
const mqttServer = net.createServer(aedes.handle);

// ── Full Processing Pipeline ───────────────────────────────
async function processReading(payload) {
  // 1. Validate
  const validation = validatePayload(payload);
  if (!validation.valid) return;

  // 2. Inject season
  if (!payload.season) payload.season = getSeason(payload.timestamp);

  // 3. Fetch weather data (from cache, non-blocking)
  const weather = latestWeather.get(payload.sensor_id) || {};

  // 3.5. Baseline + Deviation analysis
  const baseline = getBaseline(payload.sensor_id, payload.season);
  const deviation = baseline ? computeDeviation(payload, baseline) : null;

  // 4. Compliance evaluation (with dynamic seasonal thresholds)
  const compliance = evaluateCompliance({
    pH: payload.pH,
    turbidity: payload.turbidity,
    DO: payload.DO,
    BOD: payload.BOD || null,
    timestamp: payload.timestamp,
    season: payload.season,
  });

  // 5. Multi-method anomaly detection
  const anomalyResult = detectAnomaly(
    payload.pH, payload.turbidity, payload.DO,
    payload.season, payload.sensor_id
  );

  // 6. Data Fusion Intelligence (correlate weather + water quality)
  const fusion = analyzeDataFusion(
    { pH: payload.pH, turbidity: payload.turbidity, DO: payload.DO, BOD: payload.BOD || 0 },
    weather,
    payload.season
  );

  // 7. Predictive Analytics
  const prediction = generatePrediction(
    { sensor_id: payload.sensor_id, pH: payload.pH, turbidity: payload.turbidity, DO: payload.DO },
    weather,
    payload.season
  );
  storePrediction(prediction);

  // 7.1 WQI Assessment (Phase 1)
  const wqi = calculateWQI(payload.sensor_id, payload.pH, payload.turbidity, payload.DO, payload.timestamp);

  // 7.2 Persistent Event Detection (Phase 2)
  const event = detectEvent(payload, weather, baseline);

  // 7.3 Data-Driven Root Cause Analysis (Phase 3)
  const rootCause = event ? analyzeRootCause(event, payload, weather, baseline) : null;

  // Strict console monitoring of layer outputs to verify NO rapid toggling or null errors
  console.log({
    sensor: payload.sensor_id,
    WQI: wqi,
    event,
    rootCause
  });

  // 7.5. Explainability Engine — GATED: only runs on anomaly OR non-SAFE compliance
  const needsExplanation = anomalyResult.is_anomaly ||
    compliance.overallStatus !== "SAFE" ||
    fusion.classification === "POLLUTION_SUSPECTED" ||
    prediction.risk_level === "HIGH";

  let explanation = {
    reason: `All parameters within expected range for ${baseline?.river || "this river"}.`,
    confidence: 0.95, factors: ["Within baseline"], severity: "SAFE",
    recommendation: "No action required.",
  };

  if (needsExplanation) {
    explanation = generateExplanation({
      reading: payload, baseline, deviation, weather,
      fusion, anomaly: anomalyResult, compliance, season: payload.season,
    });

    // Only store non-SAFE explanations (reduces noise)
    storeExplanation({
      time: payload.timestamp,
      sensor_id: payload.sensor_id,
      ...explanation,
      baseline_river: baseline?.river || null,
      deviation_summary: deviation ? {
        turbidity_pct: deviation.turbidity?.pct || 0,
        DO_diff: deviation.DO?.diff || 0,
        pH_diff: deviation.pH?.diff || 0,
      } : null,
    });
  }

  // 8. Store reading
  const reading = {
    time: payload.timestamp,
    sensor_id: payload.sensor_id,
    ph: payload.pH,
    turbidity: payload.turbidity,
    dissolved_oxygen: payload.DO,
    bod: payload.BOD || null,
    temperature: payload.temperature || null,
    season: payload.season,
    compliance_status: compliance.overallStatus,
    bis_status: compliance.bis_status,
    cpcb_class: compliance.cpcb_class,
    is_anomaly: anomalyResult.is_anomaly,
    anomaly_type: anomalyResult.anomaly_type,
    fusion_classification: fusion.classification,
    weather_rainfall: weather?.rainfall_last_24h || 0,
    weather_temp: weather?.temperature || null,
    predicted_turbidity: prediction.predicted.turbidity,
    predicted_do: prediction.predicted.DO,
    risk_level: prediction.risk_level,
    baseline_deviation: deviation ? deviation.turbidity?.pct : null,
    explanation_severity: explanation.severity,
  };
  db.insertReading(reading);

  // 9. Store compliance log
  db.insertComplianceLog({
    time: payload.timestamp,
    sensor_id: payload.sensor_id,
    standard: "BIS_CPCB",
    classification: compliance.cpcb_class,
    details: { bis: compliance.bis, cpcb: compliance.cpcb },
  });

  // 10. Alert generation — typed alerts with dedup

  // 10a. Compliance alert
  if (compliance.overallStatus !== "SAFE") {
    const isDup = await isDuplicateAlert(payload.sensor_id, compliance.overallStatus, "compliance");
    if (!isDup) {
      const msg = `${compliance.overallStatus}: ${payload.sensor_id} — pH=${payload.pH}, Turb=${payload.turbidity}, DO=${payload.DO}, Class=${compliance.cpcb_class}`;
      db.insertAlert({
        time: payload.timestamp, sensor_id: payload.sensor_id,
        alert_type: "COMPLIANCE", severity: compliance.overallStatus,
        parameter: "multi", value: payload.turbidity, threshold: 5, message: msg,
      });
      broadcast("alert", { sensor_id: payload.sensor_id, severity: compliance.overallStatus, alert_type: "COMPLIANCE", message: msg, timestamp: payload.timestamp });
    }
  }

  // 10b. Anomaly alert
  if (anomalyResult.is_anomaly) {
    const isDup = await isDuplicateAlert(payload.sensor_id, "ANOMALY", anomalyResult.anomaly_type);
    if (!isDup) {
      const msg = `ML ${anomalyResult.anomaly_type}: ${payload.sensor_id} — pH=${payload.pH}, Turb=${payload.turbidity}, DO=${payload.DO} (confidence: ${anomalyResult.confidence})`;
      db.insertAlert({
        time: payload.timestamp, sensor_id: payload.sensor_id,
        alert_type: "ANOMALY", severity: "WARNING", anomaly_type: anomalyResult.anomaly_type,
        parameter: "multi", value: anomalyResult.confidence, threshold: 0.5, message: msg,
      });
      broadcast("alert", { sensor_id: payload.sensor_id, severity: "WARNING", alert_type: "ANOMALY", anomaly_type: anomalyResult.anomaly_type, message: msg, timestamp: payload.timestamp });
    }
  }

  // 10c. Pollution alert (from fusion)
  if (fusion.classification === "POLLUTION_SUSPECTED") {
    const isDup = await isDuplicateAlert(payload.sensor_id, "POLLUTION", "fusion");
    if (!isDup) {
      const msg = `🏭 POLLUTION: ${payload.sensor_id} — ${fusion.description}`;
      db.insertAlert({
        time: payload.timestamp, sensor_id: payload.sensor_id,
        alert_type: "POLLUTION", severity: "CRITICAL",
        parameter: "fusion", value: fusion.confidence, threshold: 0.5, message: msg,
      });
      broadcast("alert", { sensor_id: payload.sensor_id, severity: "CRITICAL", alert_type: "POLLUTION", message: msg, timestamp: payload.timestamp });
    }
  }

  // 10d. Predictive alert (high risk)
  if (prediction.risk_level === "HIGH") {
    const isDup = await isDuplicateAlert(payload.sensor_id, "PREDICTIVE", "risk");
    if (!isDup) {
      const msg = `⚠️ PREDICTION: ${payload.sensor_id} — ${prediction.risk_message}`;
      db.insertAlert({
        time: payload.timestamp, sensor_id: payload.sensor_id,
        alert_type: "PREDICTIVE", severity: "WARNING",
        parameter: "prediction", value: prediction.predicted.turbidity, threshold: 50, message: msg,
      });
      broadcast("alert", { sensor_id: payload.sensor_id, severity: "WARNING", alert_type: "PREDICTIVE", message: msg, timestamp: payload.timestamp });
    }
  }

  // 11. Update sensor health
  updateSensorHealth(payload.sensor_id);
  db.updateSensorLastSeen(payload.sensor_id, payload.timestamp);

  // 12. Broadcast full reading via WebSocket (debounced per sensor)
  //     Alerts always broadcast immediately; readings are throttled to 10s/sensor
  if (shouldBroadcast(payload.sensor_id) || anomalyResult.is_anomaly || compliance.overallStatus !== "SAFE") {
    broadcast("reading", {
      sensor_id: payload.sensor_id,
      pH: payload.pH, turbidity: payload.turbidity, DO: payload.DO,
      BOD: payload.BOD, temperature: payload.temperature,
      season: payload.season,
      compliance: compliance.overallStatus,
      cpcb_class: compliance.cpcb_class,
      is_anomaly: anomalyResult.is_anomaly,
      anomaly_type: anomalyResult.anomaly_type,
    fusion: fusion.classification,
    prediction: prediction.predicted,
    risk_level: prediction.risk_level,
    weather: { rainfall: weather?.rainfall_last_24h || 0, temperature: weather?.temperature || null },
    baseline: baseline ? { river: baseline.river, values: baseline.values } : null,
    deviation: deviation ? {
      turbidity_pct: deviation.turbidity?.pct || 0,
      DO_diff: deviation.DO?.diff || 0,
      pH_diff: deviation.pH?.diff || 0,
    } : null,
    wqi: wqi,
    event: event,
    rootCause: rootCause,
    explanation: {
      reason: explanation.reason,
      confidence: explanation.confidence,
      severity: explanation.severity,
      factors: explanation.factors,
      recommendation: explanation.recommendation,
    },
    timestamp: payload.timestamp,
    });
  } // end debounce if
} // end processReading
// ── MQTT Subscriber ────────────────────────────────────────
function setupMQTTSubscriber() {
  const client = mqtt.connect(`mqtt://localhost:${MQTT_PORT}`, {
    clientId: `wq_ingestion_${Date.now()}`, clean: true,
  });
  client.on("connect", () => {
    console.log("[MQTT] Ingestion subscriber connected");
    client.subscribe("telemetry/india/#", { qos: 1 });
  });
  client.on("message", async (topic, message) => {
    try {
      const payload = JSON.parse(message.toString());
      await processReading(payload);
    } catch (err) {
      console.error("[PIPELINE] Error:", err.message);
    }
  });
  return client;
}

// ── Sensor Health Monitor ──────────────────────────────────
setInterval(() => {
  const { offlineSensors } = db.getSensorHealth();
  offlineSensors.forEach((s) => {
    broadcast("sensor_offline", {
      sensor_id: s.sensor_id, lastSeen: s.last_seen,
      health_status: s.health_status, offline_duration_ms: s.offline_duration_ms,
    });
  });
}, 15000);

// ── Start Everything ───────────────────────────────────────
async function start() {
  console.log("═══════════════════════════════════════════════════════════");
  console.log("  Smart Water Quality Monitoring — Full Feature Mode");
  console.log("═══════════════════════════════════════════════════════════");

  // 1. Init persistence (load saved data)
  initPersistence(db);

  // 2. Init dedup
  await connectRedis();

  // 3. Start periodic persistence (save every 30s)
  startPeriodicSave(db.getRawReadings, db.getRawAlerts);

  // 4. Start embedded MQTT broker
  mqttServer.listen(MQTT_PORT, () => {
    console.log(`[MQTT] Embedded broker (aedes) on port ${MQTT_PORT}`);
  });
  await new Promise((resolve) => setTimeout(resolve, 500));

  // 5. Setup MQTT subscriber
  const subscriber = setupMQTTSubscriber();
  await new Promise((resolve) => subscriber.on("connect", resolve));

  // 6. Start data generator
  const generatorClient = mqtt.connect(`mqtt://localhost:${MQTT_PORT}`, {
    clientId: `wq_generator_${Date.now()}`, clean: true,
  });
  generatorClient.on("connect", () => {
    console.log("[GENERATOR] Connected to embedded MQTT broker");
    startGenerator(generatorClient);
  });

  // 7. Fetch initial weather data + refresh every 5 minutes
  refreshWeatherData();
  setInterval(refreshWeatherData, 5 * 60 * 1000);

  // 8. Start HTTP + WebSocket server
  server.listen(PORT, () => {
    console.log("");
    console.log(`  ✅ API Server:        http://localhost:${PORT}/api`);
    console.log(`  ✅ WebSocket:         ws://localhost:${PORT}/ws`);
    console.log(`  ✅ MQTT Broker:       mqtt://localhost:${MQTT_PORT}`);
    console.log(`  ✅ Data Generator:    6 sensors × 30s intervals`);
    console.log(`  ✅ Weather API:       Open-Meteo (5-min cache)`);
    console.log(`  ✅ Persistence:       JSON file (30s auto-save)`);
    console.log(`  ✅ Anomaly Detection: Z-score + Spike + Flatline`);
    console.log(`  ✅ Data Fusion:       Weather × Water Quality`);
    console.log(`  ✅ Predictions:       Turbidity/DO/pH forecasting`);
    console.log(`  ✅ Analytics:         GET /api/analytics`);
    console.log(`  ✅ Baselines:         River-specific deviation analysis`);
    console.log(`  ✅ Explainability:    Human-readable alert reasoning`);
    console.log("");
    console.log("  📊 Dashboard: cd dashboard && npx next dev -p 3002");
    console.log("═══════════════════════════════════════════════════════════");
  });
}

start().catch((err) => {
  console.error("[FATAL]", err);
  process.exit(1);
});
