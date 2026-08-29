# -*- coding: utf-8 -*-
"""
ml_predictor.py
===============
ML-based risk prediction for Resonance disaster platform.

Model: GradientBoostingRegressor (one per hazard type)
Features: zone geography + real-time weather + temporal patterns
Training: synthetic data generated from domain-validated geographic risk profiles
          combined with realistic AP weather distributions

Each model predicts a risk score [0.0, 1.0] for a given hazard given:
  - Zone geography (lat, lng, coastal/river/hill/inland categorical)
  - Current weather (temperature, humidity, wind_speed, pressure, rainfall)
  - Time context (hour of day, month, season, monsoon flag)
  - Forecast horizon (1hr / 12hr / 24hr encoded)
"""

import os
import pickle
import random
import logging
import numpy as np
from datetime import datetime

logger = logging.getLogger(__name__)

# ── Zone geographic profiles ───────────────────────────────────────────────────
# Each zone: lat, lng, coastal_dist_km, river_dist_km, elevation_m, terrain_type
# terrain: 0=coastal, 1=river_basin, 2=hilly, 3=inland_arid
ZONE_GEO = {
    "vizag":        {"lat": 17.6868, "lng": 83.2185, "coastal_km": 0,  "river_km": 15, "elev_m": 45,  "terrain": 0},
    "kakinada":     {"lat": 16.9891, "lng": 82.2475, "coastal_km": 0,  "river_km": 5,  "elev_m": 10,  "terrain": 0},
    "srikakulam":   {"lat": 18.2949, "lng": 83.8938, "coastal_km": 0,  "river_km": 10, "elev_m": 15,  "terrain": 0},
    "ongole":       {"lat": 15.5057, "lng": 80.0499, "coastal_km": 5,  "river_km": 20, "elev_m": 12,  "terrain": 0},
    "nellore":      {"lat": 14.4426, "lng": 79.9865, "coastal_km": 8,  "river_km": 8,  "elev_m": 18,  "terrain": 0},
    "vijayawada":   {"lat": 16.5062, "lng": 80.6480, "coastal_km": 80, "river_km": 0,  "elev_m": 26,  "terrain": 1},
    "rajahmundry":  {"lat": 17.0005, "lng": 81.8040, "coastal_km": 60, "river_km": 0,  "elev_m": 22,  "terrain": 1},
    "eluru":        {"lat": 16.7107, "lng": 81.1031, "coastal_km": 70, "river_km": 12, "elev_m": 20,  "terrain": 1},
    "guntur":       {"lat": 16.3067, "lng": 80.4365, "coastal_km": 65, "river_km": 10, "elev_m": 30,  "terrain": 1},
    "tirupati":     {"lat": 13.6288, "lng": 79.4192, "coastal_km": 90, "river_km": 35, "elev_m": 183, "terrain": 2},
    "vizianagaram": {"lat": 18.1067, "lng": 83.3956, "coastal_km": 25, "river_km": 20, "elev_m": 66,  "terrain": 2},
    "chittoor":     {"lat": 13.2172, "lng": 79.1003, "coastal_km": 100,"river_km": 40, "elev_m": 272, "terrain": 2},
    "kurnool":      {"lat": 15.8281, "lng": 78.0373, "coastal_km": 200,"river_km": 25, "elev_m": 268, "terrain": 3},
    "anantapur":    {"lat": 14.6819, "lng": 77.6006, "coastal_km": 250,"river_km": 50, "elev_m": 332, "terrain": 3},
    "kadapa":       {"lat": 14.4673, "lng": 78.8242, "coastal_km": 180,"river_km": 30, "elev_m": 138, "terrain": 3},
}

# Geographic base risk per zone per hazard (domain-validated)
GEO_BASE = {
    "vizag":        {"cyclone": 0.65, "flood": 0.55, "landslide": 0.30, "heatwave": 0.20},
    "kakinada":     {"cyclone": 0.70, "flood": 0.65, "landslide": 0.15, "heatwave": 0.25},
    "srikakulam":   {"cyclone": 0.75, "flood": 0.50, "landslide": 0.35, "heatwave": 0.15},
    "ongole":       {"cyclone": 0.60, "flood": 0.50, "landslide": 0.10, "heatwave": 0.30},
    "nellore":      {"cyclone": 0.55, "flood": 0.55, "landslide": 0.15, "heatwave": 0.35},
    "vijayawada":   {"cyclone": 0.30, "flood": 0.70, "landslide": 0.10, "heatwave": 0.50},
    "rajahmundry":  {"cyclone": 0.40, "flood": 0.75, "landslide": 0.20, "heatwave": 0.30},
    "eluru":        {"cyclone": 0.25, "flood": 0.65, "landslide": 0.15, "heatwave": 0.40},
    "guntur":       {"cyclone": 0.25, "flood": 0.60, "landslide": 0.10, "heatwave": 0.55},
    "tirupati":     {"cyclone": 0.20, "flood": 0.30, "landslide": 0.70, "heatwave": 0.40},
    "vizianagaram": {"cyclone": 0.35, "flood": 0.35, "landslide": 0.60, "heatwave": 0.25},
    "chittoor":     {"cyclone": 0.15, "flood": 0.25, "landslide": 0.65, "heatwave": 0.45},
    "kurnool":      {"cyclone": 0.10, "flood": 0.35, "landslide": 0.20, "heatwave": 0.75},
    "anantapur":    {"cyclone": 0.08, "flood": 0.20, "landslide": 0.15, "heatwave": 0.80},
    "kadapa":       {"cyclone": 0.12, "flood": 0.30, "landslide": 0.30, "heatwave": 0.70},
}

HAZARDS   = ["cyclone", "flood", "landslide", "heatwave"]
HORIZONS  = {"1hr": 0, "12hr": 1, "24hr": 2}
MODEL_DIR = os.path.join(os.path.dirname(__file__), "models")
os.makedirs(MODEL_DIR, exist_ok=True)


# ── Feature engineering ────────────────────────────────────────────────────────

def build_features(zone_id: str, weather: dict, hour: int, month: int, horizon: str) -> np.ndarray:
    """
    Build a fixed-length feature vector for ML inference.

    Features (14 total):
      [0]  lat
      [1]  lng
      [2]  coastal_km        (log-scaled)
      [3]  river_km          (log-scaled)
      [4]  elevation_m       (log-scaled)
      [5]  terrain_type      (0-3 int)
      [6]  temperature       (°C)
      [7]  humidity          (%)
      [8]  wind_speed        (km/h)
      [9]  pressure          (hPa, centred at 1013)
      [10] rainfall          (mm/h)
      [11] hour_sin          (cyclical hour encoding)
      [12] month_sin         (cyclical month encoding)
      [13] horizon_code      (0=1hr, 1=12hr, 2=24hr)
    """
    geo = ZONE_GEO.get(zone_id, {})

    temp     = weather.get("temperature", 28.0)
    humidity = weather.get("humidity", 70.0)
    wind     = weather.get("wind_speed", 10.0)
    pressure = weather.get("pressure", 1013.0)
    rainfall = weather.get("precipitation", 0.0)

    feat = [
        geo.get("lat", 15.9),
        geo.get("lng", 80.5),
        np.log1p(geo.get("coastal_km", 100)),
        np.log1p(geo.get("river_km", 30)),
        np.log1p(geo.get("elev_m", 50)),
        float(geo.get("terrain", 0)),
        temp,
        humidity,
        wind,
        pressure - 1013.0,          # centre at standard pressure
        rainfall,
        np.sin(2 * np.pi * hour / 24),
        np.sin(2 * np.pi * month / 12),
        float(HORIZONS.get(horizon, 0)),
    ]
    return np.array(feat, dtype=np.float32).reshape(1, -1)


# ── Synthetic training data generator ─────────────────────────────────────────

def _generate_training_data(n_samples: int = 8000):
    """
    Generate synthetic training samples grounded in real AP domain knowledge.

    The target score for each sample is produced by the validated rule-based
    formula (geographic base × weather multiplier × temporal factor + noise),
    giving the ML model a realistic target distribution to learn from.
    """
    from sklearn.utils import shuffle as sk_shuffle

    rows, targets = {h: [] for h in HAZARDS}, {h: [] for h in HAZARDS}
    zones = list(ZONE_GEO.keys())

    for _ in range(n_samples):
        zone  = random.choice(zones)
        hour  = random.randint(0, 23)
        month = random.randint(1, 12)
        hz    = random.choice(list(HORIZONS.keys()))

        # Realistic AP weather distributions
        # Cyclone season: Oct-Dec; Monsoon: Jun-Sep; Summer: Mar-May
        is_monsoon = month in [6, 7, 8, 9]
        is_cyclone_season = month in [10, 11, 12]
        is_summer = month in [3, 4, 5]

        temp     = random.gauss(35 if is_summer else 29, 4)
        humidity = random.gauss(85 if is_monsoon else 60, 12)
        wind     = random.gauss(55 if is_cyclone_season else 15, 18)
        pressure = random.gauss(1002 if is_cyclone_season else 1012, 6)
        rainfall = max(0, random.gauss(15 if is_monsoon else 1, 8))

        weather = {
            "temperature": float(np.clip(temp, 18, 50)),
            "humidity":    float(np.clip(humidity, 20, 100)),
            "wind_speed":  float(np.clip(wind, 0, 150)),
            "pressure":    float(np.clip(pressure, 960, 1025)),
            "precipitation": float(np.clip(rainfall, 0, 100)),
        }

        feat = build_features(zone, weather, hour, month, hz)

        # Compute rule-based score as training target
        geo_base = GEO_BASE[zone]
        for hazard in HAZARDS:
            base = geo_base[hazard]

            # Weather multipliers
            wm = 1.0
            if hazard == "cyclone":
                if weather["wind_speed"]  > 40:  wm += 0.30
                if weather["pressure"]    < 1005: wm += 0.15
                if weather["humidity"]    > 85:   wm += 0.10
                if is_cyclone_season:             wm += 0.15
            elif hazard == "flood":
                if weather["humidity"]      > 85: wm += 0.25
                if weather["precipitation"] > 5:  wm += 0.30
                if is_monsoon:                    wm += 0.15
            elif hazard == "landslide":
                if weather["precipitation"] > 5:  wm += 0.20
                if weather["humidity"]      > 80: wm += 0.10
                if is_monsoon:                    wm += 0.10
            elif hazard == "heatwave":
                if weather["temperature"] > 40:   wm += 0.30
                if weather["humidity"]    < 30:   wm += 0.10
                if is_summer:                     wm += 0.20

            # Horizon decay
            hz_decay = {0: 1.0, 1: 0.92, 2: 0.83}[HORIZONS[hz]]

            # Time-of-day
            tod = 1.0 + 0.08 * np.sin(np.pi * hour / 12)

            score = base * wm * hz_decay * tod + random.gauss(0, 0.04)
            score = float(np.clip(score, 0.02, 0.98))

            rows[hazard].append(feat.flatten())
            targets[hazard].append(score)

    return rows, targets


# ── Model training ─────────────────────────────────────────────────────────────

def train_models(force: bool = False) -> dict:
    """
    Train one GradientBoostingRegressor per hazard.
    Models are cached to disk and reloaded on subsequent calls.

    Returns: {hazard: model}
    """
    from sklearn.ensemble import GradientBoostingRegressor
    from sklearn.model_selection import train_test_split
    from sklearn.metrics import mean_absolute_error, r2_score
    import joblib

    models = {}
    metrics = {}

    for hazard in HAZARDS:
        model_path = os.path.join(MODEL_DIR, f"risk_{hazard}.joblib")

        if not force and os.path.exists(model_path):
            logger.info(f"Loading cached ML model: {hazard}")
            models[hazard] = joblib.load(model_path)
            metrics[hazard] = {"status": "loaded_from_cache"}
            continue

        logger.info(f"Training ML model for hazard: {hazard} ...")

        # Generate training data
        rows, targets = _generate_training_data(n_samples=10000)
        X = np.array(rows[hazard])
        y = np.array(targets[hazard])

        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

        model = GradientBoostingRegressor(
            n_estimators=200,
            learning_rate=0.08,
            max_depth=5,
            subsample=0.85,
            min_samples_leaf=10,
            random_state=42,
        )
        model.fit(X_train, y_train)

        y_pred = model.predict(X_test)
        mae = mean_absolute_error(y_test, y_pred)
        r2  = r2_score(y_test, y_pred)

        joblib.dump(model, model_path)
        models[hazard] = model
        metrics[hazard] = {"mae": round(mae, 4), "r2": round(r2, 4), "status": "trained"}
        logger.info(f"  {hazard}: MAE={mae:.4f}  R2={r2:.4f}")

    return models, metrics


# ── Prediction interface ───────────────────────────────────────────────────────

class MLPredictor:
    """
    Singleton ML risk predictor. Call predict() for any zone + weather + horizon.
    Falls back to geo base risk if models not yet trained.
    """

    def __init__(self):
        self._models  = {}
        self._metrics = {}
        self._ready   = False

    def initialize(self, force_retrain: bool = False):
        """Load or train models. Call once at application startup."""
        try:
            self._models, self._metrics = train_models(force=force_retrain)
            self._ready = True
            logger.info("ML predictor ready.")
        except Exception as e:
            logger.error(f"ML predictor init failed: {e}. Falling back to rule-based scores.")
            self._ready = False

    @property
    def is_ready(self) -> bool:
        return self._ready and len(self._models) == len(HAZARDS)

    def predict(self, zone_id: str, hazard: str, weather: dict,
                horizon: str = "1hr", hour: int = None, month: int = None) -> float:
        """
        Predict risk score [0.0, 1.0] using the trained ML model.
        Falls back to geographic base risk if model unavailable.
        """
        if hour is None:
            hour = datetime.utcnow().hour
        if month is None:
            month = datetime.utcnow().month

        if not self.is_ready or hazard not in self._models:
            # Graceful fallback
            return GEO_BASE.get(zone_id, {}).get(hazard, 0.3)

        try:
            feat  = build_features(zone_id, weather, hour, month, horizon)
            score = float(self._models[hazard].predict(feat)[0])
            return float(np.clip(score, 0.02, 0.98))
        except Exception as e:
            logger.warning(f"ML predict error ({zone_id}/{hazard}): {e}")
            return GEO_BASE.get(zone_id, {}).get(hazard, 0.3)

    def predict_all_hazards(self, zone_id: str, weather: dict,
                            horizon: str = "1hr") -> dict:
        """Predict all 4 hazard scores for a zone at once."""
        now = datetime.utcnow()
        return {
            hazard: self.predict(zone_id, hazard, weather, horizon,
                                 hour=now.hour, month=now.month)
            for hazard in HAZARDS
        }

    @property
    def metrics(self) -> dict:
        return self._metrics

    def feature_importance(self, hazard: str) -> dict:
        """Return feature importances for a hazard model."""
        if not self.is_ready or hazard not in self._models:
            return {}
        feature_names = [
            "lat", "lng", "coastal_km_log", "river_km_log", "elev_m_log",
            "terrain_type", "temperature", "humidity", "wind_speed",
            "pressure_delta", "rainfall", "hour_sin", "month_sin", "horizon_code"
        ]
        importance = self._models[hazard].feature_importances_
        return dict(sorted(zip(feature_names, importance.tolist()),
                            key=lambda x: x[1], reverse=True))


# Singleton instance
ml_predictor = MLPredictor()
