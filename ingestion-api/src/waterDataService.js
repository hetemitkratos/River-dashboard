/**
 * Water Data Service — River Baselines & Deviation Analysis
 * ===========================================================
 * Provides India-specific baseline water quality values from empirical research
 * and computes real-time deviation from expected norms.
 *
 * Sources: CPCB RTWQMS, India-WRIS, BIS IS 2296, Kaggle Indian Water Quality
 * Reference: research.md §4.2 (Empirical Statistical Modeling Parameters)
 */

// ── Empirical Baseline Values per River (from research studies) ──
const RIVER_BASELINES = {
  ganga: {
    river_name: "Ganga",
    pre_monsoon: { pH: 7.8, turbidity: 8.0, DO: 5.5, BOD: 2.8, temperature: 28.0 },
    monsoon:     { pH: 7.2, turbidity: 150.0, DO: 7.0, BOD: 3.5, temperature: 26.0 },
    annual:      { pH: 7.6, turbidity: 20.0, DO: 6.2, BOD: 3.0, temperature: 27.0 },
    cpcb_class: "B",
    designated_use: "Outdoor bathing (Organized)",
    notable_stressors: ["Sewage discharge at Varanasi", "Industrial effluent at Kanpur", "Agricultural runoff in UP stretch"],
  },
  yamuna: {
    river_name: "Yamuna",
    pre_monsoon: { pH: 7.5, turbidity: 12.0, DO: 4.2, BOD: 4.5, temperature: 30.0 },
    monsoon:     { pH: 7.0, turbidity: 180.0, DO: 6.5, BOD: 5.0, temperature: 27.0 },
    annual:      { pH: 7.2, turbidity: 35.0, DO: 5.1, BOD: 4.2, temperature: 28.5 },
    cpcb_class: "C",
    designated_use: "Drinking water source with conventional treatment",
    notable_stressors: ["Wazirabad Barrage dead zone", "Agra industrial corridor", "Delhi sewage (22 drains)"],
  },
  godavari: {
    river_name: "Godavari",
    pre_monsoon: { pH: 7.6, turbidity: 6.0, DO: 6.0, BOD: 2.2, temperature: 29.0 },
    monsoon:     { pH: 7.1, turbidity: 120.0, DO: 7.5, BOD: 2.8, temperature: 25.0 },
    annual:      { pH: 7.5, turbidity: 25.0, DO: 6.0, BOD: 2.5, temperature: 27.0 },
    cpcb_class: "B",
    designated_use: "Outdoor bathing (Organized)",
    notable_stressors: ["Nashik temple waste", "Sugar mill effluent in Maharashtra", "Rajahmundry urban runoff"],
  },
};

// ── Sensor → River Mapping ──
const SENSOR_RIVER_MAP = {
  ganga_node_01:    "ganga",
  ganga_node_02:    "ganga",
  yamuna_node_01:   "yamuna",
  yamuna_node_02:   "yamuna",
  godavari_node_01: "godavari",
  godavari_node_02: "godavari",
};

/**
 * Get baseline values for a sensor (season-aware)
 */
function getBaseline(sensorId, season = "pre_monsoon") {
  const river = SENSOR_RIVER_MAP[sensorId];
  if (!river || !RIVER_BASELINES[river]) return null;

  const riverData = RIVER_BASELINES[river];
  const seasonKey = season === "monsoon" ? "monsoon" : "pre_monsoon";
  const baseline = riverData[seasonKey];

  return {
    river: riverData.river_name,
    season: seasonKey,
    cpcb_class: riverData.cpcb_class,
    designated_use: riverData.designated_use,
    values: { ...baseline },
  };
}

/**
 * Compute deviation from baseline
 */
function computeDeviation(reading, baseline) {
  if (!baseline || !baseline.values) return null;

  const bv = baseline.values;
  const pctDiff = (current, base) => base !== 0 ? Math.round(((current - base) / base) * 10000) / 100 : 0;
  const absDiff = (current, base) => Math.round((current - base) * 100) / 100;

  return {
    pH: {
      current: reading.pH,
      baseline: bv.pH,
      diff: absDiff(reading.pH, bv.pH),
      pct: pctDiff(reading.pH, bv.pH),
      status: Math.abs(reading.pH - bv.pH) > 0.5 ? "DEVIATED" : "NORMAL",
    },
    turbidity: {
      current: reading.turbidity,
      baseline: bv.turbidity,
      diff: absDiff(reading.turbidity, bv.turbidity),
      pct: pctDiff(reading.turbidity, bv.turbidity),
      status: reading.turbidity > bv.turbidity * 2 ? "HIGH" : reading.turbidity > bv.turbidity * 1.5 ? "ELEVATED" : "NORMAL",
    },
    DO: {
      current: reading.DO,
      baseline: bv.DO,
      diff: absDiff(reading.DO, bv.DO),
      pct: pctDiff(reading.DO, bv.DO),
      status: reading.DO < bv.DO - 1.5 ? "LOW" : reading.DO > bv.DO + 1.5 ? "HIGH" : "NORMAL",
    },
    BOD: {
      current: reading.BOD || 0,
      baseline: bv.BOD,
      diff: absDiff(reading.BOD || 0, bv.BOD),
      pct: pctDiff(reading.BOD || 0, bv.BOD),
      status: (reading.BOD || 0) > bv.BOD * 1.5 ? "HIGH" : "NORMAL",
    },
  };
}

/**
 * Get all baselines (for API)
 */
function getAllBaselines(season = "pre_monsoon") {
  const result = {};
  for (const [sensorId, river] of Object.entries(SENSOR_RIVER_MAP)) {
    result[sensorId] = getBaseline(sensorId, season);
  }
  return result;
}

module.exports = { getBaseline, computeDeviation, getAllBaselines, RIVER_BASELINES, SENSOR_RIVER_MAP };
