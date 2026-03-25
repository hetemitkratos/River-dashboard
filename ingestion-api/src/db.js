/**
 * In-Memory Data Store — Replaces TimescaleDB for local dev
 * ==========================================================
 * Stores water quality readings, alerts, compliance logs in memory.
 * Provides query methods matching the REST API contract.
 */

const MAX_READINGS = 10000;  // Keep last 10K readings
const MAX_ALERTS = 2000;

// ── Sensor Metadata (seeded) ───────────────────────────────
const sensorsMetadata = [
  { sensor_id: "ganga_node_01",    river_basin: "Ganga",    location_name: "Varanasi Dashashwamedh Ghat",  latitude: 25.3109, longitude: 83.0107, status: "active", last_seen: null },
  { sensor_id: "ganga_node_02",    river_basin: "Ganga",    location_name: "Haridwar Har Ki Pauri",        latitude: 29.9457, longitude: 78.1642, status: "active", last_seen: null },
  { sensor_id: "yamuna_node_01",   river_basin: "Yamuna",   location_name: "Delhi Wazirabad Barrage",      latitude: 28.7041, longitude: 77.2280, status: "active", last_seen: null },
  { sensor_id: "yamuna_node_02",   river_basin: "Yamuna",   location_name: "Agra Taj Mahal Stretch",       latitude: 27.1751, longitude: 78.0421, status: "active", last_seen: null },
  { sensor_id: "godavari_node_01", river_basin: "Godavari", location_name: "Nashik Ramkund",               latitude: 20.0063, longitude: 73.7900, status: "active", last_seen: null },
  { sensor_id: "godavari_node_02", river_basin: "Godavari", location_name: "Rajahmundry Pushkar Ghat",     latitude: 17.0005, longitude: 81.8040, status: "active", last_seen: null },
];

// ── In-Memory Tables ───────────────────────────────────────
const waterQuality = [];  // { time, sensor_id, ph, turbidity, dissolved_oxygen, bod, temperature, season, compliance_status, bis_status, cpcb_class, is_anomaly }
const alerts = [];        // { id, time, sensor_id, alert_type, severity, parameter, value, threshold, message, dedup_key }
const complianceLogs = [];

let alertIdCounter = 1;

// ── Insert Methods ─────────────────────────────────────────

function insertReading(reading) {
  // ON CONFLICT DO NOTHING equivalent: skip if same sensor_id + time
  const exists = waterQuality.find(
    (r) => r.sensor_id === reading.sensor_id && r.time === reading.time
  );
  if (exists) return false;

  waterQuality.push(reading);
  // Trim if over limit
  if (waterQuality.length > MAX_READINGS) {
    waterQuality.splice(0, waterQuality.length - MAX_READINGS);
  }
  return true;
}

function insertAlert(alert) {
  alert.id = alertIdCounter++;
  alerts.push(alert);
  if (alerts.length > MAX_ALERTS) {
    alerts.splice(0, alerts.length - MAX_ALERTS);
  }
  return alert;
}

function insertComplianceLog(log) {
  complianceLogs.push(log);
  if (complianceLogs.length > MAX_READINGS) {
    complianceLogs.splice(0, complianceLogs.length - MAX_READINGS);
  }
}

function updateSensorLastSeen(sensorId, time) {
  const sensor = sensorsMetadata.find((s) => s.sensor_id === sensorId);
  if (sensor) sensor.last_seen = time;
}

function markAnomaly(sensorId, time) {
  const reading = waterQuality.find(
    (r) => r.sensor_id === sensorId && r.time === time
  );
  if (reading) reading.is_anomaly = true;
}

// ── Query Methods ──────────────────────────────────────────

const TIME_INTERVALS = {
  "1h":  60 * 60 * 1000,
  "6h":  6 * 60 * 60 * 1000,
  "24h": 24 * 60 * 60 * 1000,
  "7d":  7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
};

function getSensorsWithLatest() {
  const now = Date.now();
  return sensorsMetadata.map((sm) => {
    // Find latest reading for this sensor
    const readings = waterQuality.filter((r) => r.sensor_id === sm.sensor_id);
    const latest = readings.length ? readings[readings.length - 1] : null;
    const isOnline = sm.last_seen && (now - new Date(sm.last_seen).getTime()) < 30000;

    return {
      ...sm,
      latest_ph: latest?.ph ?? null,
      latest_turbidity: latest?.turbidity ?? null,
      latest_do: latest?.dissolved_oxygen ?? null,
      latest_bod: latest?.bod ?? null,
      latest_temp: latest?.temperature ?? null,
      latest_status: latest?.compliance_status ?? null,
      latest_anomaly: latest?.is_anomaly ?? false,
      latest_reading_time: latest?.time ?? null,
      is_online: isOnline,
    };
  });
}

function getWaterQualityData({ sensor_id, timerange = "24h", page = 1, limit = 500 }) {
  const interval = TIME_INTERVALS[timerange] || TIME_INTERVALS["24h"];
  const now = Date.now();
  const cutoff = new Date(now - interval);

  let filtered = waterQuality.filter((r) => new Date(r.time) >= cutoff);
  if (sensor_id) filtered = filtered.filter((r) => r.sensor_id === sensor_id);

  // Sort ascending for chart consumption (oldest first)
  filtered.sort((a, b) => new Date(a.time) - new Date(b.time));

  // Downsample: keep chart readable (~200-400 points max)
  // Shorter ranges = more detail, longer ranges = more aggregation
  const DOWNSAMPLE = { "1h": 1, "6h": 3, "24h": 6, "7d": 30, "30d": 120 };
  const step = DOWNSAMPLE[timerange] || 6;
  if (step > 1 && filtered.length > 400) {
    filtered = filtered.filter((_, i) => i % step === 0);
  }

  const total = filtered.length;
  const offset = (Math.max(1, parseInt(page)) - 1) * parseInt(limit);
  const lim = Math.min(parseInt(limit) || 500, 2000);
  const paged = filtered.slice(offset, offset + lim);

  return {
    data: paged,
    total,
    page: parseInt(page),
    totalPages: Math.ceil(total / lim),
    timerange,
  };
}

function getAlertsData({ severity, sensor_id, timerange = "24h", page = 1, limit = 20 }) {
  const interval = TIME_INTERVALS[timerange] || TIME_INTERVALS["24h"];
  const cutoff = new Date(Date.now() - interval);

  let filtered = alerts.filter((a) => new Date(a.time) >= cutoff);
  if (severity) filtered = filtered.filter((a) => a.severity === severity.toUpperCase());
  if (sensor_id) filtered = filtered.filter((a) => a.sensor_id === sensor_id);

  filtered.sort((a, b) => new Date(b.time) - new Date(a.time));

  const total = filtered.length;
  const offset = (Math.max(1, parseInt(page)) - 1) * parseInt(limit);
  const lim = Math.min(parseInt(limit) || 20, 100);
  const paged = filtered.slice(offset, offset + lim);

  // Stats
  const allInRange = alerts.filter((a) => new Date(a.time) >= cutoff);
  const stats = {};
  allInRange.forEach((a) => { stats[a.severity] = (stats[a.severity] || 0) + 1; });

  return { data: paged, total, page: parseInt(page), totalPages: Math.ceil(total / lim), stats };
}

function getComplianceTimeline({ sensor_id, timerange = "24h" }) {
  const interval = TIME_INTERVALS[timerange] || TIME_INTERVALS["24h"];
  const cutoff = new Date(Date.now() - interval);
  const bucketSize = 30 * 60 * 1000; // 30 min buckets

  let filtered = waterQuality.filter((r) => new Date(r.time) >= cutoff);
  if (sensor_id) filtered = filtered.filter((r) => r.sensor_id === sensor_id);

  // Group into 30-min buckets
  const buckets = {};
  filtered.forEach((r) => {
    const t = new Date(r.time).getTime();
    const bucketStart = new Date(Math.floor(t / bucketSize) * bucketSize).toISOString();
    const key = `${bucketStart}::${r.sensor_id}`;
    if (!buckets[key]) {
      buckets[key] = { bucket: bucketStart, sensor_id: r.sensor_id, statuses: [], classes: [], samples: 0 };
    }
    buckets[key].statuses.push(r.compliance_status);
    buckets[key].classes.push(r.cpcb_class);
    buckets[key].samples++;
  });

  // Mode function
  const mode = (arr) => {
    const freq = {};
    arr.forEach((v) => { freq[v] = (freq[v] || 0) + 1; });
    return Object.entries(freq).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  };

  const result = Object.values(buckets).map((b) => ({
    bucket: b.bucket,
    sensor_id: b.sensor_id,
    dominant_status: mode(b.statuses),
    dominant_class: mode(b.classes),
    samples: b.samples,
  }));

  result.sort((a, b) => new Date(a.bucket) - new Date(b.bucket));
  return result;
}

function getSensorHealth() {
  const now = Date.now();
  const OFFLINE_30S = 30000;
  const CRITICAL_5M = 300000;

  const health = sensorsMetadata.map((s) => {
    const timeSinceLastSeen = s.last_seen ? (now - new Date(s.last_seen).getTime()) : Infinity;
    let healthStatus = "ONLINE";
    if (timeSinceLastSeen > CRITICAL_5M) healthStatus = "CRITICAL";
    else if (timeSinceLastSeen > OFFLINE_30S) healthStatus = "OFFLINE";

    return {
      sensor_id: s.sensor_id,
      last_seen: s.last_seen,
      status: s.status,
      health_status: healthStatus,
      is_online: timeSinceLastSeen < OFFLINE_30S,
      offline_duration_ms: timeSinceLastSeen === Infinity ? null : Math.max(0, timeSinceLastSeen),
    };
  });
  const offline = health.filter((s) => !s.is_online);
  return { data: health, offlineSensors: offline };
}

// ── Raw Data Getters (for persistence) ─────────────────────
function getRawReadings() { return waterQuality; }
function getRawAlerts() { return alerts; }

// ── Analytics Engine ───────────────────────────────────────
function getAnalytics({ sensor_id, timerange = "24h" }) {
  const interval = TIME_INTERVALS[timerange] || TIME_INTERVALS["24h"];
  const cutoff = new Date(Date.now() - interval);

  let filtered = waterQuality.filter((r) => new Date(r.time) >= cutoff);
  if (sensor_id) filtered = filtered.filter((r) => r.sensor_id === sensor_id);

  if (filtered.length === 0) {
    return { error: "No data available", readings: 0 };
  }

  // Averages
  const avgPh = filtered.reduce((s, r) => s + r.ph, 0) / filtered.length;
  const avgTurb = filtered.reduce((s, r) => s + r.turbidity, 0) / filtered.length;
  const avgDo = filtered.reduce((s, r) => s + (r.dissolved_oxygen || 0), 0) / filtered.length;

  // Min/Max
  const minPh = Math.min(...filtered.map((r) => r.ph));
  const maxPh = Math.max(...filtered.map((r) => r.ph));
  const minTurb = Math.min(...filtered.map((r) => r.turbidity));
  const maxTurb = Math.max(...filtered.map((r) => r.turbidity));
  const minDo = Math.min(...filtered.map((r) => r.dissolved_oxygen || 0));
  const maxDo = Math.max(...filtered.map((r) => r.dissolved_oxygen || 0));

  // Anomaly frequency
  const anomalyCount = filtered.filter((r) => r.is_anomaly).length;
  const anomalyRate = anomalyCount / filtered.length;

  // Compliance trend
  const statusCounts = { SAFE: 0, WARNING: 0, CRITICAL: 0 };
  filtered.forEach((r) => { statusCounts[r.compliance_status] = (statusCounts[r.compliance_status] || 0) + 1; });
  const complianceRate = statusCounts.SAFE / filtered.length;

  // Per-sensor breakdown
  const perSensor = {};
  filtered.forEach((r) => {
    if (!perSensor[r.sensor_id]) {
      perSensor[r.sensor_id] = { readings: 0, anomalies: 0, safe: 0, warning: 0, critical: 0, phSum: 0, turbSum: 0, doSum: 0 };
    }
    const ps = perSensor[r.sensor_id];
    ps.readings++;
    if (r.is_anomaly) ps.anomalies++;
    if (r.compliance_status === "SAFE") ps.safe++;
    else if (r.compliance_status === "WARNING") ps.warning++;
    else ps.critical++;
    ps.phSum += r.ph;
    ps.turbSum += r.turbidity;
    ps.doSum += (r.dissolved_oxygen || 0);
  });

  const sensorBreakdown = Object.entries(perSensor).map(([id, ps]) => ({
    sensor_id: id,
    readings: ps.readings,
    avg_ph: Math.round((ps.phSum / ps.readings) * 100) / 100,
    avg_turbidity: Math.round((ps.turbSum / ps.readings) * 100) / 100,
    avg_do: Math.round((ps.doSum / ps.readings) * 100) / 100,
    anomaly_count: ps.anomalies,
    anomaly_rate: Math.round((ps.anomalies / ps.readings) * 10000) / 10000,
    compliance: { safe: ps.safe, warning: ps.warning, critical: ps.critical },
  }));

  return {
    timerange,
    total_readings: filtered.length,
    averages: {
      ph: Math.round(avgPh * 100) / 100,
      turbidity: Math.round(avgTurb * 100) / 100,
      dissolved_oxygen: Math.round(avgDo * 100) / 100,
    },
    ranges: {
      ph: { min: Math.round(minPh * 100) / 100, max: Math.round(maxPh * 100) / 100 },
      turbidity: { min: Math.round(minTurb * 100) / 100, max: Math.round(maxTurb * 100) / 100 },
      dissolved_oxygen: { min: Math.round(minDo * 100) / 100, max: Math.round(maxDo * 100) / 100 },
    },
    anomaly: { count: anomalyCount, rate: Math.round(anomalyRate * 10000) / 10000 },
    compliance: { ...statusCounts, compliance_rate: Math.round(complianceRate * 10000) / 10000 },
    sensor_breakdown: sensorBreakdown,
  };
}

module.exports = {
  insertReading,
  insertAlert,
  insertComplianceLog,
  updateSensorLastSeen,
  markAnomaly,
  getSensorsWithLatest,
  getWaterQualityData,
  getAlertsData,
  getComplianceTimeline,
  getSensorHealth,
  getRawReadings,
  getRawAlerts,
  getAnalytics,
  sensorsMetadata,
};

