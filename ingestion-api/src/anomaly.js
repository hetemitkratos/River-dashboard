/**
 * Enhanced Anomaly Detection — Stabilized
 * ==========================================
 * FIXED: Higher thresholds, persistence check (3+ consecutive readings),
 * and deviation-gated triggering to eliminate false positives.
 *
 * Methods: Z-score + Rate-of-Change + Flatline
 * Classification: SPIKE, DRIFT, FLATLINE, COMPOSITE
 * Persistence: Anomaly only confirmed after 3 consecutive detections
 */

const SEASONAL_STATS = {
  pre_monsoon: {
    ph:        { mu: 7.8, sigma: 0.3 },
    turbidity: { mu: 8.0, sigma: 3.0 },
    do:        { mu: 5.5, sigma: 1.2 },
  },
  monsoon: {
    ph:        { mu: 7.2, sigma: 0.4 },
    turbidity: { mu: 150.0, sigma: 50.0 },
    do:        { mu: 7.0, sigma: 0.8 },
  },
};

// ── Stabilized thresholds ──────────────────────────
const Z_THRESHOLD = 4.0;        // Was 2.5 — much less sensitive now
const RATE_THRESHOLD = 5.0;     // Was 3.0 — only extreme rate changes
const PERSISTENCE_REQUIRED = 3; // Must be anomalous for 3 consecutive readings

// Rolling buffers (per sensor)
const sensorHistory = new Map();
const MAX_HISTORY = 30;

// Anomaly persistence state (per sensor)
const anomalyStreaks = new Map();

function getSensorBuffer(sensorId) {
  if (!sensorHistory.has(sensorId)) sensorHistory.set(sensorId, []);
  return sensorHistory.get(sensorId);
}

function getAnomalyStreak(sensorId) {
  if (!anomalyStreaks.has(sensorId)) anomalyStreaks.set(sensorId, { count: 0, type: null });
  return anomalyStreaks.get(sensorId);
}

/**
 * Z-Score analysis
 */
function zScoreAnalysis(ph, turbidity, doVal, season) {
  const stats = SEASONAL_STATS[season] || SEASONAL_STATS.pre_monsoon;
  const zPh = Math.abs((ph - stats.ph.mu) / stats.ph.sigma);
  const zTurb = Math.abs((turbidity - stats.turbidity.mu) / stats.turbidity.sigma);
  const zDo = Math.abs((doVal - stats.do.mu) / stats.do.sigma);
  const maxZ = Math.max(zPh, zTurb, zDo);
  return { zPh: round(zPh), zTurb: round(zTurb), zDo: round(zDo), maxZ: round(maxZ), isAnomaly: maxZ > Z_THRESHOLD };
}

/**
 * Rate-of-Change analysis (spike detection) — stabilized
 */
function rateOfChangeAnalysis(sensorId, ph, turbidity, doVal) {
  const buffer = getSensorBuffer(sensorId);
  if (buffer.length < 5) return { isSpike: false, details: {} };

  const prev = buffer[buffer.length - 1];
  const phRate = Math.abs(ph - prev.ph);
  const turbRate = Math.abs(turbidity - prev.turbidity);
  const doRate = Math.abs(doVal - prev.do);

  // Average rate from history
  let avgPhRate = 0, avgTurbRate = 0, avgDoRate = 0;
  for (let i = 1; i < buffer.length; i++) {
    avgPhRate += Math.abs(buffer[i].ph - buffer[i - 1].ph);
    avgTurbRate += Math.abs(buffer[i].turbidity - buffer[i - 1].turbidity);
    avgDoRate += Math.abs(buffer[i].do - buffer[i - 1].do);
  }
  avgPhRate /= (buffer.length - 1);
  avgTurbRate /= (buffer.length - 1);
  avgDoRate /= (buffer.length - 1);

  // Only flag if both rate ratio is high AND absolute change is significant
  const phRateRatio = avgPhRate > 0.01 ? phRate / avgPhRate : 0;
  const turbRateRatio = avgTurbRate > 0.1 ? turbRate / avgTurbRate : 0;
  const doRateRatio = avgDoRate > 0.01 ? doRate / avgDoRate : 0;
  const maxRateRatio = Math.max(phRateRatio, turbRateRatio, doRateRatio);

  // Also require minimum absolute change (not just relative)
  const hasSignificantChange = phRate > 0.5 || turbRate > 10 || doRate > 1.0;

  return {
    isSpike: maxRateRatio > RATE_THRESHOLD && hasSignificantChange,
    details: {
      ph_rate: round(phRate), turbidity_rate: round(turbRate), do_rate: round(doRate),
      max_ratio: round(maxRateRatio),
    },
  };
}

/**
 * Flatline detection (sensor stuck) — needs longer history
 */
function flatlineAnalysis(sensorId, ph, turbidity, doVal) {
  const buffer = getSensorBuffer(sensorId);
  if (buffer.length < 10) return { isFlatline: false };

  const recent = buffer.slice(-10);
  const phVariance = variance(recent.map((r) => r.ph));
  const turbVariance = variance(recent.map((r) => r.turbidity));
  const doVariance = variance(recent.map((r) => r.do));

  // All three must be flat (tighter threshold now requires 10 readings)
  const isFlatline = phVariance < 0.0001 && turbVariance < 0.001 && doVariance < 0.0001;
  return { isFlatline };
}

/**
 * Main anomaly detection — with persistence check
 */
function detectAnomaly(ph, turbidity, doVal, season = "pre_monsoon", sensorId = null) {
  const zScore = zScoreAnalysis(ph, turbidity, doVal, season);
  const rateOfChange = sensorId ? rateOfChangeAnalysis(sensorId, ph, turbidity, doVal) : { isSpike: false, details: {} };
  const flatline = sensorId ? flatlineAnalysis(sensorId, ph, turbidity, doVal) : { isFlatline: false };

  // Update buffer AFTER analysis (so current reading doesn't pollute its own comparison)
  if (sensorId) {
    const buffer = getSensorBuffer(sensorId);
    buffer.push({ ph, turbidity, do: doVal, time: Date.now() });
    if (buffer.length > MAX_HISTORY) buffer.shift();
  }

  // Raw detection (any method triggered)
  const rawAnomaly = zScore.isAnomaly || rateOfChange.isSpike || flatline.isFlatline;

  // Classify anomaly type
  let anomalyType = null;
  if (rateOfChange.isSpike) anomalyType = "SPIKE";
  else if (flatline.isFlatline) anomalyType = "FLATLINE";
  else if (zScore.isAnomaly) anomalyType = "DRIFT";
  if (zScore.isAnomaly && rateOfChange.isSpike) anomalyType = "COMPOSITE";

  // ── Persistence check: require N consecutive raw anomalies ──
  let confirmedAnomaly = false;
  if (sensorId) {
    const streak = getAnomalyStreak(sensorId);
    if (rawAnomaly) {
      streak.count++;
      streak.type = anomalyType;
    } else {
      // Reset streak on normal reading
      streak.count = 0;
      streak.type = null;
    }
    // Only confirm if sustained for PERSISTENCE_REQUIRED consecutive readings
    confirmedAnomaly = streak.count >= PERSISTENCE_REQUIRED;
  } else {
    confirmedAnomaly = rawAnomaly;
  }

  // Confidence score
  let confidence = 0;
  if (confirmedAnomaly) {
    if (zScore.isAnomaly) confidence += 0.4 + Math.min(0.2, (zScore.maxZ - Z_THRESHOLD) * 0.1);
    if (rateOfChange.isSpike) confidence += 0.3;
    if (flatline.isFlatline) confidence += 0.2;
    confidence = Math.min(1.0, confidence);
  }

  return {
    is_anomaly: confirmedAnomaly,
    anomaly_type: confirmedAnomaly ? anomalyType : null,
    anomaly_score: -round(zScore.maxZ / 5, 3),
    confidence: round(confidence, 4),
    raw_triggered: rawAnomaly,
    persistence_count: sensorId ? getAnomalyStreak(sensorId).count : 0,
    methods: {
      z_score: { triggered: zScore.isAnomaly, max_z: zScore.maxZ },
      rate_of_change: { triggered: rateOfChange.isSpike, ...rateOfChange.details },
      flatline: { triggered: flatline.isFlatline },
    },
  };
}

function round(v, d = 2) { return Math.round(v * Math.pow(10, d)) / Math.pow(10, d); }
function variance(arr) {
  const mean = arr.reduce((s, v) => s + v, 0) / arr.length;
  return arr.reduce((s, v) => s + (v - mean) ** 2, 0) / arr.length;
}

module.exports = { detectAnomaly };
