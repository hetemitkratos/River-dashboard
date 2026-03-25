"""
Smart Water Quality Monitoring — AR(1) Synthetic Data Generator
================================================================
Publishes realistic sensor telemetry to MQTT using a first-order
autoregressive model with seasonal parameters for Indian river basins.

AR(1): X_t = c + φ·X_{t-1} + ε_t   (φ ≈ 0.9)
"""

import json
import time
import os
import random
from datetime import datetime, timezone

import numpy as np
import paho.mqtt.client as mqtt

# ── Configuration ───────────────────────────────────────────
MQTT_HOST = os.getenv("MQTT_BROKER", "mosquitto")
MQTT_PORT = int(os.getenv("MQTT_PORT", 1883))
PUBLISH_INTERVAL = float(os.getenv("PUBLISH_INTERVAL", 5.0))
PHI = 0.9  # AR(1) autoregressive coefficient

# ── Sensor Definitions ─────────────────────────────────────
SENSORS = [
    {"sensor_id": "ganga_node_01",    "river": "ganga",    "lat": 25.3109, "lon": 83.0107},
    {"sensor_id": "ganga_node_02",    "river": "ganga",    "lat": 29.9457, "lon": 78.1642},
    {"sensor_id": "yamuna_node_01",   "river": "yamuna",   "lat": 28.7041, "lon": 77.2280},
    {"sensor_id": "yamuna_node_02",   "river": "yamuna",   "lat": 27.1751, "lon": 78.0421},
    {"sensor_id": "godavari_node_01", "river": "godavari", "lat": 20.0063, "lon": 73.7900},
    {"sensor_id": "godavari_node_02", "river": "godavari", "lat": 17.0005, "lon": 81.8040},
]

# ── Seasonal Parameters ────────────────────────────────────
SEASON_PARAMS = {
    "pre_monsoon": {
        "ph":        {"mu": 7.8, "sigma": 0.3},
        "turbidity": {"mu": 8.0, "sigma": 3.0},
        "do":        {"mu": 5.5, "sigma": 1.2},
        "bod":       {"mu": 2.5, "sigma": 0.8},
        "temp":      {"mu": 32.0, "sigma": 2.0},
    },
    "monsoon": {
        "ph":        {"mu": 7.2, "sigma": 0.4},
        "turbidity": {"mu": 150.0, "sigma": 50.0},
        "do":        {"mu": 7.0, "sigma": 0.8},
        "bod":       {"mu": 3.5, "sigma": 1.2},
        "temp":      {"mu": 28.0, "sigma": 1.5},
    },
}


def get_season() -> str:
    """Determine season based on current month (Jun-Sep = monsoon)."""
    month = datetime.now().month
    return "monsoon" if 6 <= month <= 9 else "pre_monsoon"


class AR1Generator:
    """First-order autoregressive time-series generator per parameter."""

    def __init__(self, mu: float, sigma: float, phi: float = PHI):
        self.mu = mu
        self.sigma = sigma
        self.phi = phi
        # Mean-reversion constant: c = μ·(1 - φ)
        self.c = mu * (1 - phi)
        # Initialize at mean with small perturbation
        self.x = mu + np.random.normal(0, sigma * 0.3)

    def next(self) -> float:
        """Generate next value using AR(1) model."""
        noise = np.random.normal(0, self.sigma * np.sqrt(1 - self.phi ** 2))
        self.x = self.c + self.phi * self.x + noise
        return round(self.x, 4)

    def update_params(self, mu: float, sigma: float):
        """Update seasonal parameters (on season change)."""
        self.mu = mu
        self.sigma = sigma
        self.c = mu * (1 - self.phi)


class SensorSimulator:
    """Simulates a single sensor node with AR(1) generators for each param."""

    def __init__(self, sensor_cfg: dict, season: str):
        self.sensor_id = sensor_cfg["sensor_id"]
        self.river = sensor_cfg["river"]
        self.lat = sensor_cfg["lat"]
        self.lon = sensor_cfg["lon"]
        self.season = season
        params = SEASON_PARAMS[season]
        self.generators = {
            "ph":        AR1Generator(params["ph"]["mu"], params["ph"]["sigma"]),
            "turbidity": AR1Generator(params["turbidity"]["mu"], params["turbidity"]["sigma"]),
            "do":        AR1Generator(params["do"]["mu"], params["do"]["sigma"]),
            "bod":       AR1Generator(params["bod"]["mu"], params["bod"]["sigma"]),
            "temp":      AR1Generator(params["temp"]["mu"], params["temp"]["sigma"]),
        }

    def update_season(self, season: str):
        """Switch seasonal parameters."""
        if season != self.season:
            self.season = season
            params = SEASON_PARAMS[season]
            for key, gen in self.generators.items():
                gen.update_params(params[key]["mu"], params[key]["sigma"])

    def generate_reading(self) -> dict:
        """Generate a single telemetry reading."""
        now = datetime.now(timezone.utc).isoformat()
        ph_val = self.generators["ph"].next()
        # Clamp pH to physical bounds [0, 14]
        ph_val = max(0.0, min(14.0, ph_val))
        turb_val = max(0.0, self.generators["turbidity"].next())
        do_val = max(0.0, self.generators["do"].next())
        bod_val = max(0.0, self.generators["bod"].next())
        temp_val = self.generators["temp"].next()

        return {
            "sensor_id": self.sensor_id,
            "timestamp": now,
            "pH": round(ph_val, 2),
            "turbidity": round(turb_val, 2),
            "DO": round(do_val, 2),
            "BOD": round(bod_val, 2),
            "temperature": round(temp_val, 2),
            "season": self.season,
        }

    @property
    def topic(self) -> str:
        return f"telemetry/india/{self.river}/{self.sensor_id}"


def on_connect(client, userdata, flags, rc):
    if rc == 0:
        print(f"[GENERATOR] Connected to MQTT broker at {MQTT_HOST}:{MQTT_PORT}")
    else:
        print(f"[GENERATOR] MQTT connection failed with code {rc}")


def main():
    print(f"[GENERATOR] Starting AR(1) synthetic data generator...")
    print(f"[GENERATOR] PHI={PHI}, interval={PUBLISH_INTERVAL}s")

    # Setup MQTT client
    client = mqtt.Client(client_id=f"wq_generator_{random.randint(1000,9999)}")
    client.on_connect = on_connect

    # Retry connection
    while True:
        try:
            client.connect(MQTT_HOST, MQTT_PORT, 60)
            client.loop_start()
            break
        except Exception as e:
            print(f"[GENERATOR] Waiting for MQTT broker... ({e})")
            time.sleep(3)

    # Initialize simulators
    season = get_season()
    print(f"[GENERATOR] Current season: {season}")
    simulators = [SensorSimulator(s, season) for s in SENSORS]

    cycle = 0
    try:
        while True:
            current_season = get_season()
            for sim in simulators:
                sim.update_season(current_season)
                reading = sim.generate_reading()
                payload = json.dumps(reading)
                result = client.publish(sim.topic, payload, qos=1)
                if cycle % 12 == 0:  # Log every ~minute
                    print(f"[GENERATOR] {sim.topic} → pH={reading['pH']}, "
                          f"turb={reading['turbidity']}, DO={reading['DO']}")
            cycle += 1
            time.sleep(PUBLISH_INTERVAL)
    except KeyboardInterrupt:
        print("[GENERATOR] Shutting down...")
    finally:
        client.loop_stop()
        client.disconnect()


if __name__ == "__main__":
    main()
