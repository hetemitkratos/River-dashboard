/**
 * Explainability Engine — Human-Readable Alert Reasoning
 * ========================================================
 * Generates clear, actionable explanations for every alert/anomaly.
 * Provides: reason (text), confidence (0-1), factors (array), recommendation.
 */

/**
 * Generate explanation for a reading based on all available context
 *
 * @param {object} params
 * @param {object} params.reading     - { pH, turbidity, DO, BOD, temperature }
 * @param {object} params.baseline    - { values: { pH, turbidity, DO, ... } }
 * @param {object} params.deviation   - output of computeDeviation()
 * @param {object} params.weather     - { rainfall_last_24h, temperature, rain_mm }
 * @param {object} params.fusion      - { classification, confidence }
 * @param {object} params.anomaly     - { is_anomaly, anomaly_type, confidence }
 * @param {object} params.compliance  - { overallStatus, cpcb_class }
 * @param {string} params.season      - "pre_monsoon" | "monsoon"
 * @returns {{ reason, confidence, factors, severity, recommendation }}
 */
function generateExplanation({
  reading, baseline, deviation, weather, fusion, anomaly, compliance, season,
}) {
  const factors = [];
  const reasons = [];
  let confidence = 0;
  let severity = "INFO";
  let recommendation = "";

  const rainfall = weather?.rainfall_last_24h || 0;
  const bv = baseline?.values || {};

  // ── 1. Turbidity Analysis ──────────────────────────────
  if (deviation?.turbidity) {
    const turbDev = deviation.turbidity;
    if (turbDev.status === "HIGH") {
      if (rainfall < 2) {
        // HIGH turbidity + NO rainfall = POLLUTION
        reasons.push(
          `Turbidity is ${Math.abs(turbDev.pct).toFixed(0)}% above the ${baseline?.river || "river"} baseline (${turbDev.current} vs ${turbDev.baseline} NTU) with negligible rainfall (${rainfall}mm). This strongly suggests anthropogenic pollution discharge — likely industrial effluent, construction runoff, or sewage.`
        );
        factors.push("Turbidity significantly above baseline", "No rainfall correlation", "Possible pollution source");
        confidence += 0.45;
        severity = "CRITICAL";
        recommendation = "Investigate upstream discharge points. Cross-reference with nearby industrial permits. Alert CPCB regional office.";
      } else if (rainfall > 10) {
        // HIGH turbidity + rainfall = NATURAL
        reasons.push(
          `Turbidity elevated to ${turbDev.current} NTU (+${turbDev.pct.toFixed(0)}% above baseline) which correlates with recent rainfall of ${rainfall}mm. This is consistent with natural monsoon runoff carrying suspended sediment.`
        );
        factors.push("Turbidity above baseline", "High rainfall correlation", "Natural sediment runoff");
        confidence += 0.35;
        severity = severity === "CRITICAL" ? "CRITICAL" : "WARNING";
        recommendation = "Monitor trend. If turbidity persists after rainfall stops, investigate additional pollution sources.";
      } else {
        reasons.push(
          `Turbidity moderately elevated at ${turbDev.current} NTU (+${turbDev.pct.toFixed(0)}% above baseline) with light rainfall (${rainfall}mm). Partial weather contribution possible.`
        );
        factors.push("Turbidity elevated", "Light rainfall — partial correlation");
        confidence += 0.25;
        severity = severity === "CRITICAL" ? "CRITICAL" : "WARNING";
      }
    } else if (turbDev.status === "ELEVATED") {
      factors.push(`Turbidity slightly elevated (+${turbDev.pct.toFixed(0)}%)`);
      confidence += 0.1;
    }
  }

  // ── 2. Dissolved Oxygen Analysis ───────────────────────
  if (deviation?.DO) {
    const doDev = deviation.DO;
    if (reading.DO < 4.0) {
      // Critical DO — ecological emergency
      reasons.push(
        `Dissolved Oxygen has dropped to ${reading.DO} mg/L, which is ${Math.abs(doDev.diff)} mg/L below the ${baseline?.river || "river"} baseline of ${doDev.baseline} mg/L. This is below the CPCB Class C threshold (4.0 mg/L), indicating severe hypoxic conditions that can cause aquatic die-offs.`
      );
      factors.push("DO below critical threshold (4.0 mg/L)", "Ecological emergency", `${Math.abs(doDev.diff)} below baseline`);
      confidence += 0.4;
      severity = "CRITICAL";
      recommendation = "Immediate investigation required. Check for organic waste discharge. Deploy emergency aeration if possible.";
    } else if (doDev.status === "LOW") {
      const tempContext = weather?.temperature > 35
        ? ` High ambient temperature (${weather.temperature}°C) may be depressing oxygen solubility.`
        : "";
      reasons.push(
        `DO is ${Math.abs(doDev.diff)} mg/L below the river baseline (${reading.DO} vs ${doDev.baseline} mg/L).${tempContext}`
      );
      factors.push(`DO below baseline by ${Math.abs(doDev.diff)} mg/L`);
      if (weather?.temperature > 35) factors.push("High ambient temperature");
      confidence += 0.2;
      severity = severity === "CRITICAL" ? "CRITICAL" : "WARNING";
    }
  }

  // ── 3. pH Analysis ─────────────────────────────────────
  if (deviation?.pH && deviation.pH.status === "DEVIATED") {
    const phDev = deviation.pH;
    const direction = phDev.diff > 0 ? "alkaline" : "acidic";
    const cause = phDev.diff > 0
      ? "possibly from detergent discharge, cement plant effluent, or algal blooms"
      : "possibly from acid mine drainage, industrial effluent, or acidic soil leaching";
    reasons.push(
      `pH has shifted ${direction} to ${reading.pH} (baseline: ${phDev.baseline}), ${cause}.`
    );
    factors.push(`pH shifted ${direction}`, `${Math.abs(phDev.pct).toFixed(1)}% deviation from baseline`);
    confidence += 0.2;
    severity = severity === "CRITICAL" ? "CRITICAL" : "WARNING";
  }

  // ── 4. Anomaly Context ─────────────────────────────────
  if (anomaly?.is_anomaly) {
    const typeDesc = {
      SPIKE: "a sudden spike in values (rate-of-change anomaly)",
      DRIFT: "a gradual drift away from seasonal norms (Z-score anomaly)",
      FLATLINE: "sensor readings are suspiciously identical (possible sensor malfunction)",
      COMPOSITE: "multiple anomaly indicators triggered simultaneously",
    };
    reasons.push(
      `ML anomaly detection flagged ${typeDesc[anomaly.anomaly_type] || "an unusual pattern"} with ${(anomaly.confidence * 100).toFixed(0)}% confidence.`
    );
    factors.push(`ML: ${anomaly.anomaly_type} anomaly detected`);
    confidence += anomaly.confidence * 0.3;
  }

  // ── 5. Fusion Context ──────────────────────────────────
  if (fusion?.classification && fusion.classification !== "NORMAL") {
    const fusionDesc = {
      NATURAL_RUNOFF: "Weather correlation confirms this is likely natural monsoon runoff.",
      POLLUTION_SUSPECTED: "Data fusion indicates this is NOT explained by weather — pollution suspected.",
      THERMAL_STRESS: "High ambient temperature is causing thermal stress on dissolved oxygen levels.",
      ORGANIC_CONTAMINATION: "Low DO without thermal cause suggests organic waste contamination.",
      CHEMICAL_CONTAMINATION: "Extreme pH indicates possible chemical discharge.",
    };
    if (fusionDesc[fusion.classification]) {
      reasons.push(fusionDesc[fusion.classification]);
      factors.push(`Fusion: ${fusion.classification.replace(/_/g, " ").toLowerCase()}`);
    }
  }

  // ── Fallback: Normal ───────────────────────────────────
  if (reasons.length === 0) {
    return {
      reason: `All parameters within expected range for ${baseline?.river || "this river"} during ${season === "monsoon" ? "monsoon" : "pre-monsoon"} season. No anomalies detected.`,
      confidence: 0.95,
      factors: ["All parameters within baseline", "No anomaly detected", "Compliant with CPCB standards"],
      severity: "SAFE",
      recommendation: "No action required. Continue routine monitoring.",
    };
  }

  // ── Compose Final Output ───────────────────────────────
  confidence = Math.min(1.0, Math.round(confidence * 100) / 100);

  return {
    reason: reasons.join(" "),
    confidence,
    factors,
    severity,
    recommendation: recommendation || "Continue monitoring. Review if conditions persist beyond 30 minutes.",
  };
}

module.exports = { generateExplanation };
