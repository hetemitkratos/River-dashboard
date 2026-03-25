"""
Weather Service — Open-Meteo Integration with Redis Caching
=============================================================
Fetches rainfall data and correlates with turbidity spikes.
Caches responses in Redis for 30 minutes to avoid rate limit exhaustion.
"""

import json
import hashlib
from datetime import datetime, timedelta

import httpx
import redis as redis_lib
import os

OPEN_METEO_BASE = "https://api.open-meteo.com/v1/forecast"
CACHE_TTL_SECONDS = 1800  # 30 minutes

# Redis connection
redis_client = redis_lib.Redis.from_url(
    os.getenv("REDIS_URL", "redis://localhost:6379"),
    decode_responses=True,
)


def _cache_key(lat: float, lon: float, endpoint: str) -> str:
    """Generate a cache key for weather data."""
    raw = f"{endpoint}:{round(lat, 2)}:{round(lon, 2)}"
    return f"weather:{hashlib.md5(raw.encode()).hexdigest()}"


async def fetch_rainfall(lat: float, lon: float) -> dict:
    """
    Fetch current and forecast rainfall from Open-Meteo.
    Returns hourly precipitation for the last 24h and next 24h.
    Cached in Redis for 30 minutes.
    """
    cache_key = _cache_key(lat, lon, "rainfall")

    # Check cache first
    try:
        cached = redis_client.get(cache_key)
        if cached:
            return json.loads(cached)
    except Exception:
        pass  # Redis down, proceed without cache

    params = {
        "latitude": lat,
        "longitude": lon,
        "hourly": "precipitation,rain",
        "past_days": 1,
        "forecast_days": 1,
        "timezone": "Asia/Kolkata",
    }

    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(OPEN_METEO_BASE, params=params)
        response.raise_for_status()
        data = response.json()

    hourly = data.get("hourly", {})
    times = hourly.get("time", [])
    precipitation = hourly.get("precipitation", [])
    rain = hourly.get("rain", [])

    result = {
        "latitude": lat,
        "longitude": lon,
        "fetched_at": datetime.utcnow().isoformat(),
        "hourly": [
            {"time": t, "precipitation_mm": p, "rain_mm": r}
            for t, p, r in zip(times, precipitation, rain)
        ],
        "rainfall_last_24h_mm": sum(precipitation[:24]) if len(precipitation) >= 24 else sum(precipitation),
        "rainfall_next_24h_mm": sum(precipitation[24:]) if len(precipitation) > 24 else 0,
    }

    # Cache the result
    try:
        redis_client.setex(cache_key, CACHE_TTL_SECONDS, json.dumps(result))
    except Exception:
        pass

    return result


def predict_turbidity_from_rainfall(rainfall_mm: float, season: str = "pre_monsoon") -> dict:
    """
    Simple correlation model: rainfall → expected turbidity.
    Based on empirical observations from Indian rivers:
    - Light rain (<5mm): minimal impact
    - Moderate rain (5-20mm): 2-5x turbidity increase
    - Heavy rain (>20mm): 5-20x turbidity increase
    During monsoon, baseline turbidity is already high.
    """
    if season == "monsoon":
        base_turbidity = 150.0
        if rainfall_mm < 5:
            factor = 1.0
        elif rainfall_mm < 20:
            factor = 1.2 + (rainfall_mm / 20) * 0.8
        else:
            factor = 2.0 + (rainfall_mm / 50) * 2.0
    else:
        base_turbidity = 8.0
        if rainfall_mm < 5:
            factor = 1.0
        elif rainfall_mm < 20:
            factor = 2.0 + (rainfall_mm / 10) * 3.0
        else:
            factor = 8.0 + (rainfall_mm / 20) * 4.0

    expected = round(base_turbidity * factor, 2)

    return {
        "rainfall_mm": rainfall_mm,
        "season": season,
        "expected_turbidity_ntu": expected,
        "turbidity_factor": round(factor, 2),
    }


def detect_abnormal_pollution(actual_turbidity: float, expected_turbidity: float) -> dict:
    """
    Compare actual vs expected turbidity.
    If actual >> expected, it indicates abnormal pollution (not just runoff).
    """
    ratio = actual_turbidity / max(expected_turbidity, 0.1)
    is_abnormal = ratio > 2.0  # More than 2x expected = abnormal

    return {
        "actual_turbidity": actual_turbidity,
        "expected_turbidity": expected_turbidity,
        "ratio": round(ratio, 2),
        "is_abnormal_pollution": is_abnormal,
        "interpretation": (
            "Likely abnormal pollution source (not just rainfall runoff)"
            if is_abnormal
            else "Within expected range for current weather conditions"
        ),
    }
