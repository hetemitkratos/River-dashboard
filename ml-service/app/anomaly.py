"""
Anomaly Detection Engine — Isolation Forest
=============================================
Detects statistical anomalies in (pH, Turbidity, DO) feature vectors.
Subscribes to MQTT independently and writes anomaly flags back to the DB.
"""

import numpy as np
from sklearn.ensemble import IsolationForest

# Pre-trained model with typical Indian river water quality ranges
# Contamination = expected proportion of outliers (~5%)
model = IsolationForest(
    n_estimators=200,
    contamination=0.05,
    random_state=42,
    n_jobs=-1,
)

# Training data: synthetic samples across both seasons
_rng = np.random.default_rng(42)

# Pre-monsoon samples
pre_monsoon = np.column_stack([
    _rng.normal(7.8, 0.3, 500),   # pH
    _rng.normal(8, 3, 500),       # Turbidity
    _rng.normal(5.5, 1.2, 500),   # DO
])

# Monsoon samples
monsoon = np.column_stack([
    _rng.normal(7.2, 0.4, 500),   # pH
    _rng.normal(150, 50, 500),    # Turbidity
    _rng.normal(7.0, 0.8, 500),   # DO
])

training_data = np.vstack([pre_monsoon, monsoon])
model.fit(training_data)


def detect_anomaly(ph: float, turbidity: float, do: float) -> dict:
    """
    Run anomaly detection on a single reading.
    Returns:
        {
            "is_anomaly": bool,
            "anomaly_score": float,  # negative = more anomalous
            "confidence": float,     # 0-1, derived from score
        }
    """
    features = np.array([[ph, turbidity, do]])
    score = model.score_samples(features)[0]
    prediction = model.predict(features)[0]  # 1 = normal, -1 = anomaly
    is_anomaly = prediction == -1

    # Convert score to 0-1 confidence (higher = more confident it's anomalous)
    # Scores typically range from -0.5 (anomaly) to 0.1 (normal)
    confidence = max(0.0, min(1.0, -score))

    return {
        "is_anomaly": is_anomaly,
        "anomaly_score": round(float(score), 4),
        "confidence": round(confidence, 4),
    }
