/**
 * Season Detection Engine
 * Determines current season based on date and provides
 * dynamic threshold adjustments.
 */

/**
 * Get season from date (Jun-Sep = monsoon, rest = pre_monsoon)
 * @param {Date|string} date
 * @returns {"monsoon"|"pre_monsoon"}
 */
function getSeason(date = new Date()) {
  const d = typeof date === "string" ? new Date(date) : date;
  const month = d.getMonth() + 1; // 1-indexed
  return month >= 6 && month <= 9 ? "monsoon" : "pre_monsoon";
}

/**
 * Dynamic threshold multipliers by season.
 * During monsoon: turbidity thresholds are relaxed to prevent alert fatigue.
 */
const SEASON_THRESHOLDS = {
  pre_monsoon: {
    turbidity_acceptable: 1,
    turbidity_permissible: 5,
    turbidity_alert_factor: 1.0,
  },
  monsoon: {
    turbidity_acceptable: 10,   // Relaxed from 1
    turbidity_permissible: 50,  // Relaxed from 5
    turbidity_alert_factor: 3.0, // 3x tolerance during monsoon
  },
};

/**
 * Get thresholds adjusted for current season
 */
function getSeasonalThresholds(season) {
  return SEASON_THRESHOLDS[season] || SEASON_THRESHOLDS.pre_monsoon;
}

module.exports = { getSeason, getSeasonalThresholds, SEASON_THRESHOLDS };
