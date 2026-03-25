/**
 * BIS IS 10500:2012 & CPCB Compliance Engine
 * Evaluates water quality readings against Indian regulatory standards
 * with dynamic seasonal threshold adjustments.
 */
const { getSeason, getSeasonalThresholds } = require("./season");

/**
 * Evaluate BIS IS 10500:2012 compliance
 * @returns {{ status: "SAFE"|"WARNING"|"CRITICAL", details: object }}
 */
function evaluateBIS(reading, season) {
  const thresholds = getSeasonalThresholds(season);
  const issues = [];
  let status = "SAFE";

  // pH check (no seasonal relaxation)
  if (reading.pH < 6.5 || reading.pH > 8.5) {
    status = "CRITICAL";
    issues.push({
      parameter: "pH",
      value: reading.pH,
      range: "6.5–8.5",
      violation: "Outside BIS acceptable range",
    });
  }

  // Turbidity check (seasonally adjusted)
  if (reading.turbidity > thresholds.turbidity_permissible) {
    status = "CRITICAL";
    issues.push({
      parameter: "turbidity",
      value: reading.turbidity,
      threshold: thresholds.turbidity_permissible,
      violation: `Exceeds BIS permissible limit (${thresholds.turbidity_permissible} NTU)`,
    });
  } else if (reading.turbidity > thresholds.turbidity_acceptable) {
    if (status !== "CRITICAL") status = "WARNING";
    issues.push({
      parameter: "turbidity",
      value: reading.turbidity,
      threshold: thresholds.turbidity_acceptable,
      violation: `Exceeds BIS acceptable limit (${thresholds.turbidity_acceptable} NTU)`,
    });
  }

  return { standard: "BIS_IS_10500", status, issues };
}

/**
 * Evaluate CPCB Surface Water Classification
 * Class A: DO≥6, BOD≤2 → SAFE
 * Class B: DO≥5, BOD≤3 → WARNING
 * Class C: DO≥4, BOD≤3 → CRITICAL
 * Below Class C → CRITICAL
 * @returns {{ status, classification, details }}
 */
function evaluateCPCB(reading) {
  const DO = reading.DO;
  const BOD = reading.BOD ?? 2.0; // Default if not provided
  const pH = reading.pH;
  const pHInRange = pH >= 6.5 && pH <= 8.5;

  let classification, status;

  if (DO >= 6 && BOD <= 2 && pHInRange) {
    classification = "A";
    status = "SAFE";
  } else if (DO >= 5 && BOD <= 3 && pHInRange) {
    classification = "B";
    status = "WARNING";
  } else if (DO >= 4 && BOD <= 3) {
    classification = "C";
    status = "CRITICAL";
  } else {
    classification = "BELOW_C";
    status = "CRITICAL";
  }

  return {
    standard: "CPCB",
    status,
    classification,
    details: { DO, BOD, pH, pHInRange },
  };
}

/**
 * Run full compliance evaluation
 * @returns {{ overallStatus, bis, cpcb, season }}
 */
function evaluateCompliance(reading) {
  const season = reading.season || getSeason(reading.timestamp);
  const bis = evaluateBIS(reading, season);
  const cpcb = evaluateCPCB(reading);

  // Overall status = worst of BIS and CPCB
  const severity = { SAFE: 0, WARNING: 1, CRITICAL: 2 };
  const overallStatus =
    severity[bis.status] >= severity[cpcb.status] ? bis.status : cpcb.status;

  return {
    overallStatus,
    bis_status: bis.status,
    cpcb_class: cpcb.classification,
    bis,
    cpcb,
    season,
  };
}

module.exports = { evaluateCompliance, evaluateBIS, evaluateCPCB };
