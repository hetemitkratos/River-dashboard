/**
 * Sensor Health Monitoring — In-Memory (replaces DB queries for local dev)
 */
const OFFLINE_THRESHOLD_MS = 30000; // 30 seconds

// In-memory cache of last seen times
const sensorLastSeen = new Map();

function updateSensorHealth(sensorId) {
  sensorLastSeen.set(sensorId, new Date());
}

function getOfflineSensors() {
  const now = Date.now();
  const offline = [];
  for (const [sensorId, lastSeen] of sensorLastSeen.entries()) {
    const diff = now - lastSeen.getTime();
    if (diff > OFFLINE_THRESHOLD_MS) {
      offline.push({ sensor_id: sensorId, lastSeen, offlineMs: diff });
    }
  }
  return offline;
}

module.exports = { updateSensorHealth, getOfflineSensors };
