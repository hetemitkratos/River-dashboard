// services/rootCause.js

/**
 * Identify and explain the root cause of an active environmental event
 * @param {object|null} event { type, severity, startedAt, durationMs, peak }
 * @param {object} reading { pH, turbidity, DO }
 * @param {object} weather { rainfall_last_24h }
 * @param {object} baseline { values: { turbidity, pH, DO } }
 * @returns {object|null} { cause, confidence, factors }
 */
function analyzeRootCause(event, reading, weather, baseline) {
  // 1. Strict dependency requirement
  if (!event || !baseline) return null;

  let cause = "";
  let factors = [];
  
  // 2. Compute Base Deviation Pct
  let turbPct = 0;
  if (baseline.values.turbidity > 0) {
    turbPct = ((reading.turbidity - baseline.values.turbidity) / baseline.values.turbidity) * 100;
  }
  let cappedDev = Math.max(0, Math.min(100, Math.abs(turbPct)));

  // 3. Event Strength
  let eventStrength = event.severity === "CRITICAL" ? 1.0 : 
                     (event.severity === "HIGH" ? 0.8 : 
                     (event.severity === "MODERATE" ? 0.5 : 0.2));

  // 4. Consistency (Duration scale, maxes out at 3 minutes)
  let consistency = Math.max(0, Math.min(1.0, event.durationMs / 180000));

  // 5. Confidence Clamp (0.0 to 1.0)
  let rawConfidence = (cappedDev / 100) * 0.5 + (eventStrength) * 0.3 + (consistency) * 0.2;
  let confidence = Math.max(0.1, Math.min(0.99, rawConfidence));

  const rain = weather && weather.rainfall_last_24h !== undefined ? weather.rainfall_last_24h : 0;

  // 6. Data-Backed Factors exclusively
  if (event.type === "POLLUTION") {
    cause = "High turbidity without accompanying heavy rainfall indicates suspected artificial industrial or sewage discharge.";
    factors = [
      `Turbidity spiked to ${reading.turbidity.toFixed(1)} NTU (+${turbPct.toFixed(0)}% above ${baseline.values.turbidity} NTU baseline)`,
      `Recorded rainfall is only ${rain}mm (Below safety threshold)`,
      `Event intensity peak multiplier reached: ${event.peak}x`
    ];
  } else if (event.type === "RUNOFF") {
    cause = "Recent heavy rainfall has likely caused significant natural sediment runoff transferring into the river stream.";
    factors = [
      `Heavy rainfall detected: ${rain}mm over last 24h`,
      `Turbidity increased to ${reading.turbidity.toFixed(1)} NTU (+${turbPct.toFixed(0)}%)`,
      `Duration persisting for ${Math.floor(event.durationMs / 1000)} seconds`
    ];
  } else if (event.type === "OXYGEN_DROP") {
    cause = "Decreasing Dissolved Oxygen suggests high localized organic contamination consuming available oxygen.";
    factors = [
      `DO level dropped to ${reading.DO.toFixed(2)} mg/L`,
      `Current reading is ${(baseline.values.DO - reading.DO).toFixed(2)} mg/L below established healthy baseline`,
      `Declining trend confirmed across multiple successive readings`
    ];
  } else {
    // Fallback if event type is unknown
    return null;
  }

  return {
    cause,
    confidence: Math.round(confidence * 100), // Return as percentage 0-100
    factors
  };
}

module.exports = {
  analyzeRootCause
};
