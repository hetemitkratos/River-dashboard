/**
 * Weather Service — Open-Meteo Integration
 * ==========================================
 * Fetches real-time rainfall + temperature for sensor locations.
 * In-memory cache with 5-minute TTL (no Redis needed).
 */

const OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast";
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

// Cache: Map<cacheKey, { data, expiry }>
const weatherCache = new Map();

// Sensor locations for weather lookup
const SENSOR_LOCATIONS = {
  ganga_node_01:    { lat: 25.3109, lon: 83.0107, name: "Varanasi" },
  ganga_node_02:    { lat: 29.9457, lon: 78.1642, name: "Haridwar" },
  yamuna_node_01:   { lat: 28.7041, lon: 77.2280, name: "Delhi" },
  yamuna_node_02:   { lat: 27.1751, lon: 78.0421, name: "Agra" },
  godavari_node_01: { lat: 20.0063, lon: 73.7900, name: "Nashik" },
  godavari_node_02: { lat: 17.0005, lon: 81.8040, name: "Rajahmundry" },
};

/**
 * Generate cache key from lat/lon
 */
function cacheKey(lat, lon) {
  return `${Math.round(lat * 100)}:${Math.round(lon * 100)}`;
}

/**
 * Fetch weather data from Open-Meteo with caching
 */
async function fetchWeather(lat, lon) {
  const key = cacheKey(lat, lon);
  const now = Date.now();

  // Check cache
  const cached = weatherCache.get(key);
  if (cached && cached.expiry > now) {
    return { ...cached.data, cached: true };
  }

  try {
    const params = new URLSearchParams({
      latitude: lat,
      longitude: lon,
      current: "temperature_2m,rain,relative_humidity_2m,wind_speed_10m",
      hourly: "precipitation,temperature_2m",
      past_days: 1,
      forecast_days: 1,
      timezone: "Asia/Kolkata",
    });

    const response = await fetch(`${OPEN_METEO_URL}?${params}`);
    if (!response.ok) throw new Error(`Open-Meteo API error: ${response.status}`);

    const raw = await response.json();
    const current = raw.current || {};
    const hourly = raw.hourly || {};

    // Calculate rainfall in the last 24 hours
    const precip = hourly.precipitation || [];
    const rainfall24h = precip.slice(0, 24).reduce((sum, v) => sum + (v || 0), 0);
    const rainfallNext24h = precip.slice(24).reduce((sum, v) => sum + (v || 0), 0);

    const data = {
      temperature: current.temperature_2m ?? null,
      rain_mm: current.rain ?? 0,
      humidity: current.relative_humidity_2m ?? null,
      wind_speed: current.wind_speed_10m ?? null,
      rainfall_last_24h: Math.round(rainfall24h * 100) / 100,
      rainfall_next_24h: Math.round(rainfallNext24h * 100) / 100,
      fetched_at: new Date().toISOString(),
      cached: false,
    };

    // Cache it
    weatherCache.set(key, { data, expiry: now + CACHE_TTL_MS });
    return data;
  } catch (err) {
    console.error("[WEATHER] Fetch error:", err.message);
    // Return fallback
    return {
      temperature: null,
      rain_mm: 0,
      humidity: null,
      wind_speed: null,
      rainfall_last_24h: 0,
      rainfall_next_24h: 0,
      fetched_at: new Date().toISOString(),
      error: err.message,
      cached: false,
    };
  }
}

/**
 * Get weather for a specific sensor
 */
async function getWeatherForSensor(sensorId) {
  const loc = SENSOR_LOCATIONS[sensorId];
  if (!loc) return null;
  const weather = await fetchWeather(loc.lat, loc.lon);
  return { ...weather, location: loc.name, sensor_id: sensorId };
}

/**
 * Get weather for all sensors
 */
async function getAllSensorWeather() {
  const results = {};
  // Batch by unique locations (some sensors share similar coords)
  for (const [sensorId, loc] of Object.entries(SENSOR_LOCATIONS)) {
    results[sensorId] = await fetchWeather(loc.lat, loc.lon);
    results[sensorId].location = loc.name;
  }
  return results;
}

module.exports = { fetchWeather, getWeatherForSensor, getAllSensorWeather, SENSOR_LOCATIONS };
