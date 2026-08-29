import asyncio
import random
import math
from sqlalchemy.orm import Session
from datetime import datetime
from database import SessionLocal
from models import User, RiskScore, RescueAssignment, EmergencyEvent, RoadNode
from pathfinding import haversine
from weather_service import weather_service
from ml_predictor import ml_predictor
import logging

logger = logging.getLogger(__name__)

connected_clients = set()

# Scenario state
scenario_active  = False
scenario_hazard  = None
scenario_zones   = []    # list of zone_ids to affect; empty = all
scenario_step    = 0
MAX_STEPS        = 18   # ~3 minutes at 10s per tick

async def broadcast_update(message: dict):
    """This function sends a message to all connected websockets"""
    if not connected_clients:
        return
    disconnected = set()
    for ws in connected_clients:
        try:
            await ws.send_json(message)
        except Exception:
            disconnected.add(ws)
    for ws in disconnected:
        connected_clients.remove(ws)

async def update_real_time_risk_scores(db: Session):
    """
    Hybrid ML + rule-based risk scoring.

    For each zone:
      1. Fetch real weather data from OpenMeteo API
      2. Run ML model (GradientBoosting) to get base prediction
      3. Apply rule-based weather multipliers for real-time sensitivity
      4. Blend: 70% ML + 30% rule-based  (configurable)
      5. Write one RiskScore record per hazard per horizon
    """
    ML_WEIGHT   = 0.70   # ML model contribution
    RULE_WEIGHT = 0.30   # Rule-based weather contribution

    # All 15 AP zone IDs
    ZONES = [
        "vizag", "kakinada", "srikakulam", "ongole", "nellore",
        "vijayawada", "rajahmundry", "eluru", "guntur",
        "tirupati", "vizianagaram", "chittoor",
        "kurnool", "anantapur", "kadapa",
    ]

    # Fallback geo base (used when weather fetch fails)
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

    now  = datetime.utcnow()
    hour = now.hour

    for zone in ZONES:
        try:
            # Fetch weather for this zone (or nearest available city)
            wx_city = zone if zone in [
                "vizag", "vijayawada", "tirupati", "guntur",
                "kakinada", "ongole", "nellore"
            ] else "vijayawada"
            weather_obj = await weather_service.fetch_current_weather(wx_city)

            if weather_obj:
                weather_dict = {
                    "temperature":   weather_obj.temperature,
                    "humidity":      weather_obj.humidity,
                    "wind_speed":    weather_obj.wind_speed,
                    "pressure":      weather_obj.pressure,
                    "precipitation": weather_obj.precipitation,
                }
            else:
                weather_dict = {
                    "temperature": 30.0, "humidity": 65.0,
                    "wind_speed": 12.0,  "pressure": 1012.0, "precipitation": 0.0,
                }

            # Rule-based weather multipliers (real-time sensitivity layer)
            rule_mult = {"cyclone": 1.0, "flood": 1.0, "landslide": 1.0, "heatwave": 1.0}
            if weather_dict["wind_speed"]    > 40:  rule_mult["cyclone"]   += 0.30
            if weather_dict["pressure"]      < 1005: rule_mult["cyclone"]   += 0.15
            if weather_dict["humidity"]      > 85:  rule_mult["flood"]     += 0.25
            if weather_dict["precipitation"] > 5:   rule_mult["landslide"] += 0.20
            if weather_dict["temperature"]   > 40:  rule_mult["heatwave"]  += 0.30

        except Exception as e:
            logger.debug(f"Weather fetch error for {zone}: {e}")
            weather_dict = {
                "temperature": 30.0, "humidity": 65.0,
                "wind_speed": 12.0,  "pressure": 1012.0, "precipitation": 0.0,
            }
            rule_mult = {"cyclone": 1.0, "flood": 1.0, "landslide": 1.0, "heatwave": 1.0}

        geo_bases = GEO_BASE.get(zone, {})

        for hazard in ["cyclone", "flood", "landslide", "heatwave"]:
            base_geo = geo_bases.get(hazard, 0.3)

            for horizon in ["1hr", "12hr", "24hr"]:
                # --- ML prediction ---
                ml_score = ml_predictor.predict(
                    zone_id=zone,
                    hazard=hazard,
                    weather=weather_dict,
                    horizon=horizon,
                    hour=hour,
                    month=now.month,
                )

                # --- Rule-based score (geo base × weather multiplier) ---
                hz_decay = {"1hr": 1.0, "12hr": 0.92, "24hr": 0.83}[horizon]
                rule_score = base_geo * rule_mult.get(hazard, 1.0) * hz_decay

                # --- Hybrid blend ---
                if ml_predictor.is_ready:
                    score = ML_WEIGHT * ml_score + RULE_WEIGHT * rule_score
                else:
                    score = rule_score  # pure rule-based fallback

                # Small stochastic noise for realism
                score += random.gauss(0, 0.02)
                score = float(max(0.02, min(0.98, score)))

                db.add(RiskScore(
                    zone_id=zone,
                    hazard=hazard,
                    horizon=horizon,
                    score=score,
                    computed_at=now,
                ))


async def simulate_scenario_progression(db: Session):
    """Simulate disaster scenario progression for targeted zones."""
    global scenario_active, scenario_step, scenario_hazard, scenario_zones

    if not scenario_active:
        return

    scenario_step += 1
    progress = scenario_step / MAX_STEPS

    # Score ramps up then stays high, decays slightly toward end
    peak = min(0.98, progress * 2.0) if progress < 0.5 else max(0.70, 0.98 - (progress - 0.5) * 0.5)
    score_1hr  = min(0.98, peak * random.uniform(0.93, 1.05))
    score_12hr = min(0.98, peak * random.uniform(0.85, 0.98))
    score_24hr = min(0.98, peak * random.uniform(0.75, 0.90))

    ALL_ZONES = [
        'vizag', 'vijayawada', 'tirupati', 'guntur', 'kakinada',
        'ongole', 'nellore', 'srikakulam', 'vizianagaram', 'rajahmundry',
        'eluru', 'kurnool', 'anantapur', 'kadapa', 'chittoor'
    ]
    target_zones = scenario_zones if scenario_zones else ALL_ZONES

    for zone in target_zones:
        for horizon, score in [('1hr', score_1hr), ('12hr', score_12hr), ('24hr', score_24hr)]:
            risk = RiskScore(
                zone_id=zone,
                hazard=scenario_hazard,
                horizon=horizon,
                score=score,
                computed_at=datetime.utcnow()
            )
            db.add(risk)

    # Create emergency event on first step
    if scenario_step == 1:
        zone_label = ','.join(target_zones) if target_zones else 'state_wide'
        emergency = EmergencyEvent(
            hazard=scenario_hazard,
            zone_id=zone_label,
            started_at=datetime.utcnow()
        )
        db.add(emergency)

    if scenario_step >= MAX_STEPS:
        scenario_active = False
        emergency = db.query(EmergencyEvent).filter(
            EmergencyEvent.hazard == scenario_hazard,
            EmergencyEvent.ended_at == None
        ).first()
        if emergency:
            emergency.ended_at = datetime.utcnow()

async def update_user_movements(db: Session):
    """Update GPS locations of users with realistic movement patterns."""
    users = db.query(User).filter(User.location_lat.isnot(None)).all()

    for u in users:
        try:
            # Citizens: tiny random drift (unless needing rescue — stay put)
            if u.role == 'citizen' and not u.needs_rescue:
                u.location_lat = max(12.5, min(19.5, u.location_lat + random.uniform(-0.0002, 0.0002)))
                u.location_lng = max(77.0, min(85.0, u.location_lng + random.uniform(-0.0002, 0.0002)))

            # Rescue teams: move toward assigned citizen at realistic speed
            elif u.role == 'rescue':
                assignment = db.query(RescueAssignment).filter(
                    RescueAssignment.rescue_user_id == u.id,
                    RescueAssignment.status == 'assigned'
                ).first()

                if assignment:
                    citizen = db.query(User).filter(User.id == assignment.citizen_user_id).first()
                    if citizen and citizen.location_lat and citizen.location_lng:
                        lat_diff = citizen.location_lat - u.location_lat
                        lng_diff = citizen.location_lng - u.location_lng
                        dist = math.hypot(lat_diff, lng_diff)

                        if dist < 0.01:  # Within ~1 km — rescue complete
                            assignment.status = 'collected'
                            citizen.needs_rescue = False
                            print(f"Rescue team {u.name} reached citizen {citizen.name}")
                        else:
                            # Speed: ~0.008 deg/tick = ~900m per 10s = realistic fast response
                            speed = min(0.008, dist * 0.25)  # Don't overshoot
                            u.location_lat = max(12.5, min(19.5, u.location_lat + (lat_diff / dist) * speed))
                            u.location_lng = max(77.0, min(85.0, u.location_lng + (lng_diff / dist) * speed))
                else:
                    # Unassigned: slow patrol drift
                    u.location_lat = max(12.5, min(19.5, u.location_lat + random.uniform(-0.0001, 0.0001)))
                    u.location_lng = max(77.0, min(85.0, u.location_lng + random.uniform(-0.0001, 0.0001)))

        except Exception as e:
            print(f"Error updating user {u.id} movement: {e}")

async def simulation_loop():
    """Main simulation loop with improved real-time data."""
    global scenario_active, scenario_step, scenario_hazard
    
    logger.info("Starting enhanced simulation loop...")
    
    while True:
        try:
            await asyncio.sleep(10)  # Tick every 10 seconds for realistic updates
            
            db = SessionLocal()
            try:
                logger.debug(f"Simulation tick at {datetime.utcnow()}")
                
                # 1. Update Risk Scores
                if scenario_active:
                    await simulate_scenario_progression(db)
                    logger.debug(f"Scenario {scenario_hazard} - Step {scenario_step}/{MAX_STEPS}")
                else:
                    # Use real weather data for risk assessment
                    await update_real_time_risk_scores(db)
                
                # 2. Update GPS for users
                await update_user_movements(db)
                
                db.commit()

                # 3. Broadcast updates to connected clients
                await broadcast_update({
                    "type": "tick",
                    "timestamp": datetime.utcnow().isoformat(),
                    "scenario_active": scenario_active,
                    "scenario_hazard": scenario_hazard if scenario_active else None,
                    "scenario_progress": scenario_step / MAX_STEPS if scenario_active else 0
                })

            except Exception as e:
                logger.error(f"Simulation tick error: {e}")
                try:
                    db.rollback()
                except:
                    pass
            finally:
                try:
                    db.close()
                except:
                    pass
                
        except asyncio.CancelledError:
            logger.info("Simulation loop cancelled")
            break
        except Exception as e:
            logger.error(f"Simulation loop error: {e}")
            # Continue running even if there's an error
            await asyncio.sleep(5)
    
    logger.info("Simulation loop stopped")

def trigger_scenario(hazard: str, zones: list = None):
    """Trigger a disaster scenario for specific zones (or all zones if none given)."""
    global scenario_active, scenario_step, scenario_hazard, scenario_zones
    print(f"Triggering scenario: {hazard} for zones: {zones or 'ALL'}")
    scenario_active  = True
    scenario_step    = 0
    scenario_hazard  = hazard
    scenario_zones   = zones or []
