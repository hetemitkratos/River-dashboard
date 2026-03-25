// services/wqiService.js

// Keep history for trend calculations
const wqiHistory = new Map(); // sensorId -> [{ timestamp, score }]

function scorePH(pH) {
  const c = Math.max(0, Math.min(14, pH));
  return Math.max(0, 100 - Math.abs(7.5 - c) * 20);
}

function scoreTurbidity(t) {
  const c = Math.max(0, Math.min(500, t));
  return 100 * Math.exp(-c / 50);
}

function scoreDO(doVal) {
  const c = Math.max(0, Math.min(14, doVal));
  return Math.min(100, (c / 8) * 100);
}

/**
 * Calculates Water Quality Index (WQI)
 * @param {string} sensorId 
 * @param {number} pH 
 * @param {number} turbidity 
 * @param {number} DO 
 * @param {string} timestamp 
 * @returns {object} { score, status, trend }
 */
function calculateWQI(sensorId, pH, turbidity, DO, timestamp) {
  const phScore = scorePH(pH);
  const turbScore = scoreTurbidity(turbidity);
  const doScore = scoreDO(DO);

  // India realistic weights: Turbidity matters more
  let rawScore = 0.3 * phScore + 0.4 * turbScore + 0.3 * doScore;
  let currentScore = Math.max(0, Math.min(100, rawScore));

  // Manage history per sensor
  if (!wqiHistory.has(sensorId)) wqiHistory.set(sensorId, []);
  
  const history = wqiHistory.get(sensorId);
  
  // Temporal Smoothing implementation
  let smoothedScore = currentScore;
  if (history.length > 0) {
    const previous = history[history.length - 1].score;
    smoothedScore = 0.7 * currentScore + 0.3 * previous;
  }
  
  const finalScore = Math.max(0, Math.min(100, Math.round(smoothedScore)));

  let status = "POOR";
  if (finalScore > 80) status = "GOOD";
  else if (finalScore >= 50) status = "MODERATE";

  history.push({ timestamp: new Date(timestamp).getTime(), score: finalScore });

  // Keep only last 15 minutes of history
  const cutOff = Date.now() - 15 * 60 * 1000;
  while (history.length > 0 && history[0].timestamp < cutOff) {
    history.shift();
  }

  // Determine trend (Compare current to earliest available in history)
  let trend = "STABLE";
  if (history.length > 1) {
    const previous = history[0].score;
    const diff = finalScore - previous;
    if (diff <= -2) trend = "DEGRADING";
    else if (diff >= 2) trend = "IMPROVING";
  }

  return {
    score: finalScore,
    status,
    trend
  };
}

module.exports = {
  calculateWQI
};
