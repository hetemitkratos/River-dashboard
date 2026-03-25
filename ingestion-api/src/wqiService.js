// services/wqiService.js

// Keep history for trend calculations
const wqiHistory = new Map(); // sensorId -> [{ timestamp, score }]

function scorePH(pH) {
  return Math.max(0, 100 - Math.abs(7.5 - pH) * 20);
}

function scoreTurbidity(t) {
  return Math.max(0, 100 - (t / 100) * 100);
}

function scoreDO(doVal) {
  return Math.min(100, (doVal / 8) * 100);
}

/**
 * Calculates Water Quality Index (WQI)
 * @param {string} sensorId 
 * @param {number} pH 
 * @param {number} turbidity 
 * @param {number} DO 
 * @param {string} timestamp 
 * @returns {object} { score, status, trend, history }
 */
function calculateWQI(sensorId, pH, turbidity, DO, timestamp) {
  const phScore = scorePH(pH);
  const turbScore = scoreTurbidity(turbidity);
  const doScore = scoreDO(DO);

  // India realistic weights: Turbidity matters more
  let rawScore = 0.3 * phScore + 0.4 * turbScore + 0.3 * doScore;
  const score = Math.max(0, Math.min(100, Math.round(rawScore)));

  let status = "POOR";
  if (score > 80) status = "GOOD";
  else if (score >= 50) status = "MODERATE";

  // Manage history per sensor
  if (!wqiHistory.has(sensorId)) wqiHistory.set(sensorId, []);
  
  const history = wqiHistory.get(sensorId);
  history.push({ timestamp: new Date(timestamp).getTime(), score });

  // Keep only last 15 minutes of history
  const cutOff = Date.now() - 15 * 60 * 1000;
  while (history.length > 0 && history[0].timestamp < cutOff) {
    history.shift();
  }

  // Determine trend (Compare current to 10 mins ago, or earliest available)
  let trend = "STABLE";
  if (history.length > 1) {
    const previous = history[0].score;
    const diff = score - previous;
    if (diff <= -2) trend = "DEGRADING";
    else if (diff >= 2) trend = "IMPROVING";
  }

  return {
    score,
    status,
    trend
  };
}

module.exports = {
  calculateWQI
};
