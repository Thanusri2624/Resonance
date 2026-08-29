<div align="center">

```
██████╗ ███████╗███████╗ ██████╗ ███╗   ██╗ █████╗ ███╗   ██╗ ██████╗███████╗
██╔══██╗██╔════╝██╔════╝██╔═══██╗████╗  ██║██╔══██╗████╗  ██║██╔════╝██╔════╝
██████╔╝█████╗  ███████╗██║   ██║██╔██╗ ██║███████║██╔██╗ ██║██║     █████╗  
██╔══██╗██╔══╝  ╚════██║██║   ██║██║╚██╗██║██╔══██║██║╚██╗██║██║     ██╔══╝  
██║  ██║███████╗███████║╚██████╔╝██║ ╚████║██║  ██║██║ ╚████║╚██████╗███████╗
╚═╝  ╚═╝╚══════╝╚══════╝ ╚═════╝ ╚═╝  ╚═══╝╚═╝  ╚═╝╚═╝  ╚═══╝ ╚═════╝╚══════╝
```

### *Real-Time Disaster Intelligence & Emergency Response Platform*
### Andhra Pradesh, India

[![FastAPI](https://img.shields.io/badge/FastAPI-0.104-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
[![Python](https://img.shields.io/badge/Python-3.11-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://python.org)
[![scikit-learn](https://img.shields.io/badge/scikit--learn-1.9-F7931E?style=for-the-badge&logo=scikit-learn&logoColor=white)](https://scikit-learn.org)
[![SQLite](https://img.shields.io/badge/SQLite-embedded-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://sqlite.org)
[![License](https://img.shields.io/badge/License-MIT-22c55e?style=for-the-badge)](LICENSE)

> **"When seconds matter, intelligence saves lives."**

</div>

---

## What is Resonance?

Resonance is a full-stack, real-time disaster intelligence and emergency coordination platform built for **Andhra Pradesh** — one of India's most disaster-prone states, with 974 km of coastline, 13 flood-prone districts, and Rayalaseema summers that regularly exceed 47°C.

It unifies **live meteorological data**, **machine learning risk prediction**, **GPS-aware citizen panels**, **automated rescue dispatch**, and **zone-targeted scenario simulation** into a single interface — giving administrators, rescue teams, and citizens the same real-time intelligence at the same moment on the same map.

```
┌────────────────────────────────────────────────────────────────────┐
│  15 AP Zones  ×  4 Hazards  ×  3 Forecast Horizons                │
│  Updated every 10 seconds via ML inference + live weather          │
│  Broadcast to all users simultaneously via WebSocket              │
└────────────────────────────────────────────────────────────────────┘
```

---

## The Problem Resonance Solves

| Year | Event | Impact |
|------|-------|--------|
| 2014 | Cyclone Hudhud — Vizag | ₹21,000 Cr damage · 61 deaths |
| 2020 | Cyclone Nivar — Nellore | 3.5 lakh evacuated |
| 2022 | Godavari Floods — Rajahmundry | 20 districts submerged |
| 2023 | Heatwave — Rayalaseema | 100+ deaths · 47°C peak |

Existing systems are **siloed, manual, and slow** — PDF bulletins, single-hazard dashboards, and phone-based rescue coordination. Resonance replaces all five gaps simultaneously:

- ❌ No unified real-time multi-hazard dashboard → **✅ 15-zone live map, 4 hazards, 3 horizons**
- ❌ Rescue allocation is manual and phone-based → **✅ One-click automated round-robin dispatch**
- ❌ Citizens have no personal risk awareness → **✅ GPS-aware risk panel for every citizen**
- ❌ No simulation for disaster preparedness drills → **✅ Zone-targeted scenario injection engine**
- ❌ Predictions are rule-tables, not learned models → **✅ GradientBoosting ML · R² > 0.95**

---

## Live Demo

```bash
# Clone
git clone https://github.com/yourname/resonance.git
cd resonance

# Backend
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000

# Frontend (new terminal)
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`

| Role | Phone | Password |
|------|-------|----------|
| 🛡️ Admin | `admin` | `1234` |
| 👤 Citizen (Srikakulam) | `9876543210` | `test123` |
| 🚁 Rescue Team | `rescue1` | `rescue123` |

---

## Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                          BROWSER CLIENTS                             │
│                                                                      │
│   CitizenView              AdminView             RescueView          │
│   ├─ OSM Risk Map          ├─ Command Center     ├─ Assignment Feed  │
│   ├─ GPS WeatherPanel      ├─ Scenario Launcher  ├─ Live Navigation  │
│   ├─ Rescue SOS button     ├─ Dispatch Console   └─ Status Updates   │
│   └─ Live Rescue Tracker   └─ Live Stat Cards                        │
│                                                                      │
│              React 18 + Vite · Leaflet.js · Axios · WebSocket        │
└────────────────────────────┬─────────────────────────────────────────┘
                             │  REST + WebSocket (< 120 ms LAN)
┌────────────────────────────▼─────────────────────────────────────────┐
│                         FASTAPI BACKEND                              │
│                    Python 3.11 · Uvicorn ASGI                        │
│                                                                      │
│  main.py            simulation.py         ml_predictor.py            │
│  ├─ 20+ endpoints   ├─ 10s tick loop      ├─ 4× GradientBoosting    │
│  ├─ JWT auth        ├─ ML hybrid scoring  ├─ 14-feature vectors      │
│  ├─ WebSocket push  ├─ Scenario engine    ├─ joblib model cache       │
│  └─ Dispatch logic  └─ GPS movement       └─ Graceful fallback        │
│                                                                      │
│  weather_service.py         pathfinding.py        auth.py            │
│  └─ OpenMeteo API           └─ Dijkstra routing   └─ bcrypt + JWT    │
└────────────────────────────┬─────────────────────────────────────────┘
                             │
┌────────────────────────────▼─────────────────────────────────────────┐
│                          DATA LAYER                                  │
│                    SQLite · SQLAlchemy 2.0 ORM                       │
│                                                                      │
│  Users · RiskScores (14,000+) · RescueAssignments                   │
│  RoadNodes · RoadEdges · Hospitals · Shelters · EmergencyEvents      │
└──────────────────────────────────────────────────────────────────────┘
```

---

## Three-Layer Hybrid Risk Engine

### Layer 1 — Geographic Base Profile *(static)*
Each of the 15 zones has a domain-validated risk profile per hazard, encoded from terrain analysis, historical disaster records, and coastal/river proximity:

```
Zone          Cyclone  Flood  Landslide  Heatwave  Character
────────────────────────────────────────────────────────────
Srikakulam     0.75    0.50     0.35      0.15    Bay of Bengal coast
Rajahmundry    0.40    0.75     0.20      0.30    Godavari delta
Tirupati       0.20    0.30     0.70      0.40    Tirumala Hills
Anantapur      0.08    0.20     0.15      0.80    Driest district in AP
```

### Layer 2 — Machine Learning Prediction *(learned)*
Four `GradientBoostingRegressor` models — one per hazard — trained on **10,000 domain-validated samples** across **14 features**:

| Feature Group | Features |
|---|---|
| **Geography** | lat, lng, coastal_km (log), river_km (log), elevation (log), terrain_type |
| **Weather** | temperature, humidity, wind_speed, pressure Δ from 1013 hPa, rainfall |
| **Temporal** | hour_sin (cyclic), month_sin (cyclic), horizon_code |

**Model Performance:**

| Hazard | MAE | R² |
|--------|-----|-----|
| Cyclone | 0.033 | **0.973** |
| Flood | 0.034 | **0.964** |
| Landslide | 0.034 | **0.964** |
| Heatwave | 0.036 | **0.951** |

**Top features — Cyclone model:**
```
coastal_km_log   ████████████████████  0.41
terrain_type     █████████████████     0.35
wind_speed       ███                   0.07
lng              ███                   0.07
pressure_delta   █                     0.02
```

### Layer 3 — Real-Time Weather Sensitivity *(dynamic)*

```python
if wind_speed > 40 km/h:   cyclone_mult  += 0.30
if pressure   < 1005 hPa:  cyclone_mult  += 0.15
if humidity   > 85%:       flood_mult    += 0.25
if rainfall   > 5 mm/h:    landslide_mult += 0.20
if temperature > 40°C:     heatwave_mult  += 0.30
```

### Final Blend
```
Score = (0.70 × ML prediction) + (0.30 × rule-based score) + N(0, 0.02)
      → clamped to [0.02, 0.98]
      → written per zone × hazard × horizon every 10 seconds
```

---

## Features

### 🗺️ Live Risk Map
- OpenStreetMap canvas with 15 colour-coded zone circles
- Circle **colour** = hazard type (rule-based geography)
- Circle **size** = ML-predicted risk score (dynamic)
- Toggle between 1hr / 12hr / 24hr forecast horizons
- All 15 circles resize live on every simulation tick

### 📡 GPS-Aware Citizen Panel
- Browser GPS → Haversine nearest-zone lookup (no city selection needed)
- Shows: primary hazard, live risk score, temperature, wind, humidity, pressure
- Synced to the same risk scores powering the map — zero divergence

### 🛑 Zone-Targeted Scenario Simulator
1. Select hazard type (Cyclone / Flood / Landslide / Heatwave)
2. Select zones — individual cities or entire regions (Coastal / River Basin / Eastern Ghats / Rayalaseema)
3. Launch — simulation escalates risk scores for only those zones over 18 ticks (~3 minutes)
4. Non-targeted zones continue normal ML-based scoring throughout

### 🚁 Automated Rescue Dispatch
- Citizens press SOS → GPS coordinates + name logged
- Admin dispatches with one click → round-robin assignment across all rescue teams
- Simulation moves rescue team GPS toward citizen every 10 seconds
- Within 1 km → assignment auto-completes, citizen SOS clears
- **Live Rescue Tracker panel** shows citizen: team name, live coordinates, distance (km), ETA (minutes), approach progress bar

### 🛡️ Dijkstra Safe Routing
- AP road network: 15 nodes (cities) + weighted edges
- Safest evacuation path computed on demand, rendered as green dashed polyline on map

### 🔌 WebSocket Real-Time Broadcasting
Every 10-second tick pushes to all connected clients:
```json
{
  "type": "tick",
  "timestamp": "2026-08-29T04:44:10Z",
  "scenario_active": true,
  "scenario_hazard": "cyclone",
  "scenario_progress": 0.44
}
```

---

## Project Structure

```
resonance/
├── backend/
│   ├── main.py              # FastAPI app — 20+ endpoints, WebSocket, lifespan
│   ├── simulation.py        # 10s tick loop — ML hybrid scoring + GPS movement
│   ├── ml_predictor.py      # GradientBoosting models — train, cache, predict
│   ├── weather_service.py   # OpenMeteo API client
│   ├── pathfinding.py       # Dijkstra + Haversine utilities
│   ├── auth.py              # JWT sessions + bcrypt passwords
│   ├── models.py            # SQLAlchemy ORM models
│   ├── database.py          # Engine, session, init
│   ├── data_loader.py       # Seed hospitals, shelters, road graph
│   ├── models/              # Cached joblib ML model files (auto-generated)
│   └── requirements.txt
│
└── frontend/
    ├── src/
    │   ├── views/
    │   │   ├── CitizenView.jsx    # Map + GPS panel + SOS + rescue tracker
    │   │   ├── AdminView.jsx      # Command center + scenario launcher + dispatch
    │   │   └── Login.jsx          # Auth form (citizen + admin)
    │   ├── components/
    │   │   ├── Map.jsx            # Leaflet risk map — circles + markers + routing
    │   │   └── WeatherPanel.jsx   # GPS weather + risk score panel
    │   ├── lib/
    │   │   └── useDisasterData.js # WebSocket + polling data hook
    │   └── config/api.js          # Endpoint constants
    └── package.json
```

---

## API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/login` | Authenticate user (citizen / admin) |
| `POST` | `/api/signup` | Register new citizen account |
| `GET`  | `/api/live_data` | All live data — users, risks, assignments, graph |
| `POST` | `/api/admin/scenario` | Trigger zone-targeted disaster simulation |
| `POST` | `/api/admin/dispatch` | Dispatch rescue teams (round-robin) |
| `POST` | `/api/citizen/rescue` | Toggle citizen SOS |
| `GET`  | `/api/ml_status` | ML model metrics + feature importances |
| `GET`  | `/api/system_status` | System health + connection counts |
| `WS`   | `/ws` | Real-time tick broadcast |

---

## Scale & Performance

| Metric | Value |
|--------|-------|
| Monitored AP zones | 15 cities |
| Hazard types | 4 — Cyclone, Flood, Landslide, Heatwave |
| Forecast horizons | 3 — 1hr, 12hr, 24hr |
| ML models | 4 × GradientBoostingRegressor |
| ML features | 14 per prediction |
| ML accuracy | R² > 0.95 · MAE < 0.036 across all hazards |
| New risk scores per tick | 180 (15 × 4 × 3) |
| Tick rate | Every 10 seconds |
| Risk score DB records | 14,000+ (growing) |
| Model cache reload time | < 1 second (joblib) |
| WebSocket latency | < 120 ms on LAN |
| REST endpoints | 20+ |
| User roles | 3 — Citizen, Admin, Rescue |

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React 18 · Vite · Vanilla CSS |
| Map | Leaflet.js · OpenStreetMap |
| HTTP | Axios · Browser WebSocket |
| Backend | FastAPI · Uvicorn ASGI |
| ML | scikit-learn GradientBoosting · joblib |
| Weather | OpenMeteo API (open-source, no key) |
| ORM | SQLAlchemy 2.0 |
| Database | SQLite |
| Auth | JWT · bcrypt (passlib) |
| Routing | Dijkstra · Haversine |
| Geolocation | Browser GPS API |

---

## ML Model API

```bash
# Check model status and accuracy
GET http://localhost:8000/api/ml_status

# Response
{
  "ready": true,
  "model_type": "GradientBoostingRegressor",
  "blend": { "ml_weight": 0.70, "rule_weight": 0.30 },
  "hazards": {
    "cyclone":   { "mae": 0.0331, "r2": 0.9730, "top_features": {...} },
    "flood":     { "mae": 0.0338, "r2": 0.9637, "top_features": {...} },
    "landslide": { "mae": 0.0343, "r2": 0.9642, "top_features": {...} },
    "heatwave":  { "mae": 0.0358, "r2": 0.9505, "top_features": {...} }
  }
}
```

To retrain from scratch:
```python
from ml_predictor import ml_predictor
ml_predictor.initialize(force_retrain=True)
```

---

## Roadmap

| Phase | Feature |
|-------|---------|
| **v2** | Integrate 26,455 historical AP meteorological records (2018–2024) for supervised retraining |
| **v3** | IMD official API — certified cyclone track + storm surge data |
| **v4** | React Native mobile app with offline GPS caching |
| **v5** | Drone pre-positioning system integrated with rescue dispatch |
| **v6** | Multilingual alerts — Telugu · Urdu · Hindi via SMS + WhatsApp |
| **v7** | Population density overlay for predictive evacuation demand |

---

## Contributing

```bash
# Fork, clone, create a branch
git checkout -b feature/your-feature

# Backend changes: ensure uvicorn hot-reloads cleanly
uvicorn main:app --reload

# Frontend changes: Vite HMR handles it
npm run dev

# ML changes: retrain and check metrics
python -c "from ml_predictor import ml_predictor; ml_predictor.initialize(force_retrain=True)"
```

---

## License

MIT © 2026 — Built for Andhra Pradesh Disaster Management Authority (APDMA)

---

<div align="center">

*Andhra Pradesh has 974 km of coastline — the second longest in India.*
*13 of its 26 districts are flood-prone.*
*4 districts regularly face temperatures exceeding 45°C.*

**Resonance gives every stakeholder the same real-time intelligence,**
**at the same moment, on the same map.**

*In disaster response, the gap between 2 minutes and 20 minutes is measured in lives.*

---

`FastAPI` · `React` · `Leaflet.js` · `scikit-learn` · `OpenStreetMap` · `SQLAlchemy`

</div>
