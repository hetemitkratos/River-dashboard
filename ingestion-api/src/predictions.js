/**
 * Predictive Analytics Engine
 * ============================
 * Predicts future water quality values based on current readings,
 * weather forecasts, and seasonal patterns.
 *
 * Models:
 *   Turbidity = f(current_turbidity, rainfall_forecast, season)
 *   DO = f(current_DO, temperature, season)
 *   pH = f(current_pH, rainfall, trend)
 */

/**
 * Predict turbidity based on rainfall forecast
 */
function predictTurbidity(currentTurbidity, rainfallNext24h, season) {
  const baselineTurb = season === "monsoon" ? 150 : 8;
  // Rainfall impact factor
  let rainfallFactor;
  if (rainfallNext24h < 5) {
    rainfallFactor = 1.0;
  } else if (rainfallNext24h < 20) {
    rainfallFactor = 1.0 + (rainfallNext24h / 10) * 1.5;
  } else {
    rainfallFactor = 4.0 + (rainfallNext24h / 30) * 2.0;
  }

  // Blend current + predicted
  const predicted = currentTurbidity * 0.6 + baselineTurb * rainfallFactor * 0.4;
  return Math.round(Math.max(0, predicted) * 100) / 100;
}

/**
 * Predict dissolved oxygen based on temperature
 * Higher temp → lower DO (inversely proportional)
 */
function predictDO(currentDO, temperature, season) {
  const baselineDO = season === "monsoon" ? 7.0 : 5.5;
  // Temperature impact: every degree above 30°C reduces DO by ~0.15
  const tempImpact = temperature > 30 ? (temperature - 30) * 0.15 : 0;
  const predicted = (currentDO * 0.7 + baselineDO * 0.3) - tempImpact;
  return Math.round(Math.max(0, predicted) * 100) / 100;
}

/**
 * Predict pH (tends toward seasonal mean)
 */
function predictPH(currentPH, rainfallNext24h, season) {
  const baselinePH = season === "monsoon" ? 7.2 : 7.8;
  // Rain tends to lower pH slightly (acid rain effect)
  const rainEffect = rainfallNext24h > 10 ? -0.1 * (rainfallNext24h / 30) : 0;
  const predicted = currentPH * 0.6 + baselinePH * 0.4 + rainEffect;
  return Math.round(Math.max(0, Math.min(14, predicted)) * 100) / 100;
}

/**
 * Generate full prediction for a sensor
 */
function generatePrediction(reading, weather, season) {
  const rainfallNext = weather?.rainfall_next_24h || 0;
  const ambientTemp = weather?.temperature || 30;

  const predictedTurbidity = predictTurbidity(reading.turbidity, rainfallNext, season);
  const predictedDO = predictDO(reading.DO, ambientTemp, season);
  const predictedPH = predictPH(reading.pH, rainfallNext, season);

  // Risk assessment
  const turbidityDelta = predictedTurbidity - reading.turbidity;
  const doDelta = predictedDO - reading.DO;
  let risk = "LOW";
  let riskMessage = "No significant changes predicted.";

  if (turbidityDelta > 50 || predictedDO < 4.0) {
    risk = "HIGH";
    riskMessage = turbidityDelta > 50
      ? `Turbidity spike expected (+${turbidityDelta.toFixed(0)} NTU) due to ${rainfallNext.toFixed(0)}mm rainfall forecast.`
      : `DO expected to drop to ${predictedDO} mg/L — below Class C threshold.`;
  } else if (turbidityDelta > 20 || predictedDO < 5.0) {
    risk = "MEDIUM";
    riskMessage = "Moderate water quality changes predicted in next 24 hours.";
  }

  return {
    sensor_id: reading.sensor_id,
    timestamp: new Date().toISOString(),
    horizon: "24h",
    current: {
      pH: reading.pH,
      turbidity: reading.turbidity,
      DO: reading.DO,
    },
    predicted: {
      pH: predictedPH,
      turbidity: predictedTurbidity,
      DO: predictedDO,
    },
    deltas: {
      pH: Math.round((predictedPH - reading.pH) * 100) / 100,
      turbidity: Math.round(turbidityDelta * 100) / 100,
      DO: Math.round(doDelta * 100) / 100,
    },
    risk_level: risk,
    risk_message: riskMessage,
    weather_factors: {
      rainfall_forecast_mm: rainfallNext,
      ambient_temperature: ambientTemp,
    },
  };
}

// Store recent predictions in memory
const predictions = new Map(); // sensor_id -> latest prediction

function storePrediction(prediction) {
  predictions.set(prediction.sensor_id, prediction);
}

function getPrediction(sensorId) {
  return predictions.get(sensorId) || null;
}

function getAllPredictions() {
  return Array.from(predictions.values());
}

module.exports = {
  generatePrediction,
  storePrediction,
  getPrediction,
  getAllPredictions,
  predictTurbidity,
  predictDO,
  predictPH,
};
