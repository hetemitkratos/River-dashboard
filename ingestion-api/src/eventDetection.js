// services/eventDetection.js

// State machine for events
const eventState = new Map(); // sensorId -> { currentEvent, startTime, lastUpdated }

// Brief history to track DO drops
const doHistory = new Map(); // sensorId -> [doVal, doVal, doVal]

/**
 * Detect persistent environmental events
 * @param {object} reading { sensor_id, pH, turbidity, DO, timestamp }
 * @param {object} weather { rainfall_last_24h }
 * @param {object} baseline { values: { turbidity, pH, DO } }
 * @returns {object|null} current event metadata or null
 */
function detectEvent(reading, weather, baseline) {
  const sensorId = reading.sensor_id;
  
  // Track DO history
  if (!doHistory.has(sensorId)) doHistory.set(sensorId, []);
  const hist = doHistory.get(sensorId);
  hist.push(reading.DO);
  if (hist.length > 3) hist.shift();

  // Evaluate new true/expected event
  let newEvent = null;
  let severity = "LOW";

  if (baseline && baseline.values) {
    const rainfall = weather?.rainfall_last_24h || 0;
    const turbBaseline = baseline.values.turbidity;
    
    // Event 1 — Pollution
    if (reading.turbidity > turbBaseline * 2 && rainfall < 2) {
      newEvent = "POLLUTION";
      severity = "HIGH";
    }
    // Event 2 — Rain Runoff
    else if (reading.turbidity > turbBaseline * 2 && rainfall >= 2) {
      newEvent = "RUNOFF";
      severity = rainfall > 10 ? "HIGH" : "MODERATE";
    }
    // Event 3 — Oxygen Drop (Strictly dropping last 3 readings AND below baseline slightly)
    else if (
      hist.length === 3 && 
      hist[2] < hist[1] && hist[1] < hist[0] &&
      reading.DO < baseline.values.DO * 0.95
    ) {
      newEvent = "OXYGEN_DROP";
      severity = "MODERATE";
    }
  }

  // Calculate peak deviation intensity (e.g. turbidity multiplier)
  let currentDeviation = 0;
  if (baseline && baseline.values.turbidity > 0) {
    currentDeviation = reading.turbidity / baseline.values.turbidity;
  }

  // Manage State Transitions
  const now = new Date(reading.timestamp).getTime();
  let state = eventState.get(sensorId) || {
    currentEvent: null,
    unconfirmedEvent: null,
    unconfirmedCount: 0,
    clearCount: 0,
    startTime: 0,
    lastUpdated: 0,
    severity: "LOW",
    peak: 0
  };

  if (newEvent !== null) {
    // We have an active signal
    if (state.currentEvent === newEvent) {
      // Confirmed ongoing
      state.lastUpdated = now;
      state.clearCount = 0; // Seamlessly reset cooldown
      state.peak = Math.max(state.peak, currentDeviation);
      // Allow severity upgrades
      if (severity === "HIGH" || severity === "CRITICAL") state.severity = severity;
    } else {
      // Trying to establish a new event
      if (state.unconfirmedEvent === newEvent) {
        state.unconfirmedCount++;
        if (state.unconfirmedCount >= 2) { // Minimum persistence threshold
          state.currentEvent = newEvent;
          state.startTime = state.startTime || now; // use original start time if possible, otherwise now
          state.lastUpdated = now;
          state.clearCount = 0;
          state.severity = severity;
          state.peak = currentDeviation;
          
          state.unconfirmedEvent = null;
          state.unconfirmedCount = 0;
        }
      } else {
        // First tick of a totally new or changed signal
        state.unconfirmedEvent = newEvent;
        state.unconfirmedCount = 1;
        state.startTime = now; // mark potential start
      }
    }
  } else {
    // No active signal (Clear condition)
    if (state.currentEvent !== null) {
      state.clearCount++;
      if (state.clearCount >= 2) { // Cooldown reset threshold
        state.currentEvent = null;
        state.clearCount = 0;
      }
    }
    // Wipe unconfirmed tracks
    state.unconfirmedEvent = null;
    state.unconfirmedCount = 0;
  }
  
  eventState.set(sensorId, state);

  if (state.currentEvent) {
    return {
      type: state.currentEvent,
      severity: state.severity,
      startedAt: state.startTime,
      durationMs: state.lastUpdated - state.startTime,
      peak: parseFloat(state.peak.toFixed(2))
    };
  }

  return null;
}

module.exports = {
  detectEvent
};
