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

  // Manage State Transitions
  const now = new Date(reading.timestamp).getTime();
  let state = eventState.get(sensorId);

  if (!state) {
    state = { currentEvent: null };
  }

  if (newEvent === state.currentEvent && newEvent !== null) {
    // Ongoing event
    state.lastUpdated = now;
  } else if (newEvent !== state.currentEvent) {
    // Event changed
    if (newEvent === null) {
      // Cleared
      state = { currentEvent: null };
    } else {
      // Started new event
      state = {
        currentEvent: newEvent,
        startTime: now,
        lastUpdated: now,
        severity
      };
    }
  }
  
  eventState.set(sensorId, state);

  if (state.currentEvent) {
    return {
      type: state.currentEvent,
      severity: state.severity,
      startedAt: state.startTime,
      durationMs: state.lastUpdated - state.startTime
    };
  }

  return null;
}

module.exports = {
  detectEvent
};
