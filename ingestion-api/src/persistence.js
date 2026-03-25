/**
 * Persistence Layer — JSON File Storage
 * =======================================
 * Periodically dumps in-memory data to JSON files.
 * On startup, loads from files to survive restarts.
 */
const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "..", "data");
const READINGS_FILE = path.join(DATA_DIR, "readings.json");
const ALERTS_FILE = path.join(DATA_DIR, "alerts.json");
const SAVE_INTERVAL_MS = 30_000; // 30 seconds

/**
 * Ensure data directory exists
 */
function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    console.log("[PERSIST] Created data directory:", DATA_DIR);
  }
}

/**
 * Save data to JSON file (sync, fast for small datasets)
 */
function saveToFile(filepath, data) {
  try {
    // Keep only last N entries to avoid growing forever
    const trimmed = Array.isArray(data) ? data.slice(-5000) : data;
    fs.writeFileSync(filepath, JSON.stringify(trimmed, null, 0), "utf-8");
  } catch (err) {
    console.error("[PERSIST] Save error:", err.message);
  }
}

/**
 * Load data from JSON file
 */
function loadFromFile(filepath) {
  try {
    if (fs.existsSync(filepath)) {
      const raw = fs.readFileSync(filepath, "utf-8");
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error("[PERSIST] Load error:", err.message);
  }
  return [];
}

/**
 * Initialize persistence — load previous data
 */
function initPersistence(db) {
  ensureDataDir();
  const readings = loadFromFile(READINGS_FILE);
  const alerts = loadFromFile(ALERTS_FILE);

  if (readings.length > 0) {
    console.log(`[PERSIST] Restored ${readings.length} readings from disk`);
    readings.forEach((r) => db.insertReading(r));
  }
  if (alerts.length > 0) {
    console.log(`[PERSIST] Restored ${alerts.length} alerts from disk`);
    alerts.forEach((a) => db.insertAlert(a));
  }
}

/**
 * Start periodic save loop
 */
function startPeriodicSave(getReadings, getAlerts) {
  setInterval(() => {
    saveToFile(READINGS_FILE, getReadings());
    saveToFile(ALERTS_FILE, getAlerts());
  }, SAVE_INTERVAL_MS);
  console.log(`[PERSIST] Auto-save enabled (every ${SAVE_INTERVAL_MS / 1000}s)`);
}

module.exports = { initPersistence, startPeriodicSave, saveToFile, loadFromFile };
