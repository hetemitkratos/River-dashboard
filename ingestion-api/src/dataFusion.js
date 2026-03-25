/**
 * Data Fusion Intelligence
 * =========================
 * Correlates weather data with water quality readings to classify
 * the probable cause of quality changes.
 *
 * Core Logic:
 *   High turbidity + high rainfall  → NATURAL (monsoon runoff)
 *   High turbidity + low rainfall   → POLLUTION (industrial/agricultural)
 *   Low DO + high temperature       → THERMAL (heat-related oxygen depletion)
 *   Low DO + low temperature        → CONTAMINATION (organic load)
 */

const TURBIDITY_HIGH_THRESHOLD = 20; // NTU
const RAINFALL_HIGH_THRESHOLD = 5;   // mm in last 24h
const DO_LOW_THRESHOLD = 4.0;        // mg/L
const TEMP_HIGH_THRESHOLD = 35;      // °C

/**
 * Analyze the relationship between weather and water quality
 * @param {object} reading - { pH, turbidity, DO, BOD, temperature }
 * @param {object} weather - { rainfall_last_24h, temperature, rain_mm }
 * @param {string} season  - "monsoon" | "pre_monsoon"
 * @returns {{ classification, confidence, factors, description }}
 */
function analyzeDataFusion(reading, weather, season = "pre_monsoon") {
  const factors = [];
  let classification = "NORMAL";
  let confidence = 0;
  let description = "Water quality within expected parameters.";

  const rainfall = weather?.rainfall_last_24h || 0;
  const ambientTemp = weather?.temperature || 30;
  const turbHigh = reading.turbidity > TURBIDITY_HIGH_THRESHOLD;
  const doLow = reading.DO < DO_LOW_THRESHOLD;

  // ── Turbidity Analysis ───────────────────────────────
  if (turbHigh && rainfall > RAINFALL_HIGH_THRESHOLD) {
    classification = "NATURAL_RUNOFF";
    confidence = Math.min(0.95, 0.5 + (rainfall / 50));
    description = `High turbidity (${reading.turbidity} NTU) correlates with recent rainfall (${rainfall}mm). Likely natural monsoon runoff.`;
    factors.push({
      type: "rainfall_correlation",
      turbidity: reading.turbidity,
      rainfall: rainfall,
      verdict: "Turbidity spike explained by rainfall",
    });
  } else if (turbHigh && rainfall <= RAINFALL_HIGH_THRESHOLD) {
    classification = "POLLUTION_SUSPECTED";
    confidence = Math.min(0.9, 0.6 + (reading.turbidity / 200));
    description = `High turbidity (${reading.turbidity} NTU) with minimal rainfall (${rainfall}mm). Possible industrial discharge or agricultural runoff.`;
    factors.push({
      type: "no_rainfall_correlation",
      turbidity: reading.turbidity,
      rainfall: rainfall,
      verdict: "Turbidity NOT explained by rainfall — pollution suspected",
    });
  }

  // ── Dissolved Oxygen Analysis ────────────────────────
  if (doLow && ambientTemp > TEMP_HIGH_THRESHOLD) {
    if (classification === "NORMAL") classification = "THERMAL_STRESS";
    confidence = Math.max(confidence, 0.7);
    description += ` Low DO (${reading.DO} mg/L) may be linked to high ambient temperature (${ambientTemp}°C).`;
    factors.push({
      type: "thermal_correlation",
      do: reading.DO,
      temperature: ambientTemp,
      verdict: "Low DO linked to high temperature",
    });
  } else if (doLow && ambientTemp <= TEMP_HIGH_THRESHOLD) {
    if (classification === "NORMAL") classification = "ORGANIC_CONTAMINATION";
    confidence = Math.max(confidence, 0.75);
    description += ` Low DO (${reading.DO} mg/L) without thermal stress — indicates possible organic contamination.`;
    factors.push({
      type: "organic_contamination",
      do: reading.DO,
      bod: reading.BOD,
      verdict: "Low DO without thermal cause — organic load suspected",
    });
  }

  // ── pH Analysis ──────────────────────────────────────
  if (reading.pH < 6.0 || reading.pH > 9.0) {
    factors.push({
      type: "ph_extreme",
      ph: reading.pH,
      verdict: reading.pH < 6.0 ? "Acidic — possible acid mine drainage or industrial effluent" : "Alkaline — possible detergent or chemical discharge",
    });
    if (classification === "NORMAL") classification = "CHEMICAL_CONTAMINATION";
    confidence = Math.max(confidence, 0.8);
  }

  // ── Seasonal Context ─────────────────────────────────
  const seasonalNote = season === "monsoon"
    ? "During monsoon season, elevated turbidity is expected. Alert thresholds are relaxed."
    : "Pre-monsoon period — water quality fluctuations may indicate pollution events.";

  return {
    classification,
    confidence: Math.round(confidence * 100) / 100,
    factors,
    description,
    season_context: seasonalNote,
    weather_summary: {
      rainfall_24h: rainfall,
      ambient_temperature: ambientTemp,
      current_rain: weather?.rain_mm || 0,
    },
  };
}

module.exports = { analyzeDataFusion };
