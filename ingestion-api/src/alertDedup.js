/**
 * Alert Deduplication — In-Memory (replaces Redis for local dev)
 * Prevents spam by skipping duplicate alerts within a cooldown window.
 */

const DEDUP_WINDOW_MS = 2 * 60 * 1000; // 2 minutes cooldown

// Map<dedupKey, expiryTimestamp>
const dedupCache = new Map();

/**
 * Check if an alert is a duplicate. If not, mark it as sent.
 * @returns {Promise<boolean>} true = duplicate (skip), false = new alert (proceed)
 */
async function isDuplicateAlert(sensorId, alertType, parameter) {
  const key = `${sensorId}:${alertType}:${parameter}`;
  const now = Date.now();

  // Clean expired entries periodically
  if (dedupCache.size > 500) {
    for (const [k, expiry] of dedupCache) {
      if (expiry < now) dedupCache.delete(k);
    }
  }

  const expiry = dedupCache.get(key);
  if (expiry && expiry > now) return true; // duplicate

  dedupCache.set(key, now + DEDUP_WINDOW_MS);
  return false;
}

async function connectRedis() {
  console.log("[ALERT_DEDUP] Using in-memory dedup (no Redis required)");
}

module.exports = { isDuplicateAlert, connectRedis };
