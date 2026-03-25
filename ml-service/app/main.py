"""
Smart Water Quality — ML & Weather Service (FastAPI)
=====================================================
- Decoupled MQTT subscriber for anomaly detection
- REST endpoints for anomaly analysis and weather correlation
- Writes anomaly flags directly to TimescaleDB
"""

import os
import json
import threading
import time

import psycopg2
import psycopg2.pool
import paho.mqtt.client as mqtt
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from contextlib import asynccontextmanager

from .anomaly import detect_anomaly
from .weather import (
    fetch_rainfall,
    predict_turbidity_from_rainfall,
    detect_abnormal_pollution,
)

# ── Configuration ───────────────────────────────────────────
DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://watermon:watermon_secret_2026@localhost:5432/water_quality",
)
MQTT_BROKER = os.getenv("MQTT_BROKER", "mqtt://mosquitto:1883")
MQTT_HOST = MQTT_BROKER.replace("mqtt://", "").split(":")[0]
MQTT_PORT = int(MQTT_BROKER.replace("mqtt://", "").split(":")[-1]) if ":" in MQTT_BROKER.replace("mqtt://", "") else 1883

# ── Database Pool ───────────────────────────────────────────
db_pool = None


def get_db_pool():
    global db_pool
    if db_pool is None:
        db_pool = psycopg2.pool.ThreadedConnectionPool(
            minconn=2,
            maxconn=10,
            dsn=DATABASE_URL,
        )
    return db_pool


# ── MQTT Anomaly Subscriber (Decoupled from Node.js) ───────
def mqtt_anomaly_worker():
    """
    Independent MQTT subscriber that:
    1. Reads each telemetry message
    2. Runs Isolation Forest anomaly detection
    3. Writes is_anomaly flag back to TimescaleDB
    """

    def on_connect(client, userdata, flags, rc):
        if rc == 0:
            print("[ML-MQTT] Connected to broker, subscribing to telemetry/india/#")
            client.subscribe("telemetry/india/#", qos=1)
        else:
            print(f"[ML-MQTT] Connection failed with code {rc}")

    def on_message(client, userdata, msg):
        try:
            payload = json.loads(msg.payload.decode())
            ph = payload.get("pH", 7.0)
            turbidity = payload.get("turbidity", 0.0)
            do = payload.get("DO", 5.0)
            sensor_id = payload.get("sensor_id")
            timestamp = payload.get("timestamp")

            result = detect_anomaly(ph, turbidity, do)

            if result["is_anomaly"]:
                # Update the DB record
                pool = get_db_pool()
                conn = pool.getconn()
                try:
                    with conn.cursor() as cur:
                        cur.execute(
                            """UPDATE water_quality
                               SET is_anomaly = TRUE
                               WHERE sensor_id = %s AND time = %s""",
                            (sensor_id, timestamp),
                        )
                        conn.commit()
                    print(
                        f"[ML-MQTT] ANOMALY: {sensor_id} score={result['anomaly_score']} "
                        f"confidence={result['confidence']}"
                    )
                finally:
                    pool.putconn(conn)

        except Exception as e:
            print(f"[ML-MQTT] Error processing message: {e}")

    client = mqtt.Client(client_id=f"wq_ml_anomaly_{int(time.time())}")
    client.on_connect = on_connect
    client.on_message = on_message

    while True:
        try:
            client.connect(MQTT_HOST, MQTT_PORT, 60)
            client.loop_forever()
        except Exception as e:
            print(f"[ML-MQTT] Connection error: {e}, retrying in 5s...")
            time.sleep(5)


# ── FastAPI App ─────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Start MQTT anomaly worker in background thread
    mqtt_thread = threading.Thread(target=mqtt_anomaly_worker, daemon=True)
    mqtt_thread.start()
    print("[ML] MQTT anomaly worker started")
    yield
    print("[ML] Shutting down...")


app = FastAPI(
    title="Water Quality ML Service",
    description="Anomaly detection and weather correlation for Indian river basins",
    version="1.0.0",
    lifespan=lifespan,
)


# ── Request/Response Models ─────────────────────────────────
class AnalyzeRequest(BaseModel):
    pH: float
    turbidity: float
    DO: float


class WeatherCorrelationRequest(BaseModel):
    actual_turbidity: float
    rainfall_mm: float
    season: str = "pre_monsoon"


# ── Endpoints ───────────────────────────────────────────────
@app.get("/health")
async def health():
    return {"status": "ok", "service": "ml-service"}


@app.post("/analyze")
async def analyze(req: AnalyzeRequest):
    """Run Isolation Forest anomaly detection on a single reading."""
    result = detect_anomaly(req.pH, req.turbidity, req.DO)
    return {
        "input": {"pH": req.pH, "turbidity": req.turbidity, "DO": req.DO},
        **result,
    }


@app.get("/weather/{lat}/{lon}")
async def get_weather(lat: float, lon: float):
    """Fetch weather data for a location (cached 30 min in Redis)."""
    try:
        data = await fetch_rainfall(lat, lon)
        return {"success": True, **data}
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Weather API error: {str(e)}")


@app.get("/predict-turbidity/{lat}/{lon}")
async def predict_turbidity(lat: float, lon: float, season: str = "pre_monsoon"):
    """Predict expected turbidity based on recent rainfall."""
    try:
        weather = await fetch_rainfall(lat, lon)
        rainfall = weather["rainfall_last_24h_mm"]
        prediction = predict_turbidity_from_rainfall(rainfall, season)
        return {"success": True, "weather": weather, "prediction": prediction}
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@app.post("/correlate")
async def correlate(req: WeatherCorrelationRequest):
    """Compare actual turbidity vs rainfall-predicted turbidity."""
    prediction = predict_turbidity_from_rainfall(req.rainfall_mm, req.season)
    analysis = detect_abnormal_pollution(
        req.actual_turbidity, prediction["expected_turbidity_ntu"]
    )
    return {
        "success": True,
        "prediction": prediction,
        "analysis": analysis,
    }
