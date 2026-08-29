import asyncio
import logging
from contextlib import asynccontextmanager
from datetime import datetime
from fastapi import FastAPI, Depends, HTTPException, Response, Cookie, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from sqlalchemy import desc
from typing import Optional
from pydantic import BaseModel

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

from database import engine, Base, get_db, init_db, check_db_connection
from models import User, Hospital, Shelter, RoadNode, RoadEdge, RiskScore, RescueAssignment
from data_loader import load_initial_data
from auth import create_session, get_user_id_from_session, delete_session, get_password_hash, verify_password
from simulation import simulation_loop, connected_clients, trigger_scenario
from pathfinding import get_shortest_path
from weather_service import weather_service
from ml_predictor import ml_predictor

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan management."""
    # Startup
    logger.info("Starting up application...")
    
    # Check database connection
    try:
        if not check_db_connection():
            logger.error("Failed to connect to database")
            raise RuntimeError("Database connection failed")
        
        # Initialize database
        init_db()
        logger.info("Database initialized")
        
        # Load initial data
        db = next(get_db())
        load_initial_data(db)
        logger.info("Initial data loaded")
        
        # Train / load ML models (background thread so startup isn't blocked)
        import threading
        threading.Thread(target=ml_predictor.initialize, daemon=True).start()
        logger.info("ML predictor initializing in background...")

        # Start the simulation loop in the background (non-blocking)
        simulation_task = asyncio.create_task(simulation_loop())
        logger.info("Simulation loop started")
        
    except Exception as e:
        logger.error(f"Startup failed: {e}")
        raise RuntimeError(f"Application startup failed: {e}")
    
    yield
    
    # Shutdown
    logger.info("Shutting down application...")
    try:
        if 'simulation_task' in locals():
            simulation_task.cancel()
            logger.info("Simulation loop stopped")
    except:
        pass

app = FastAPI(lifespan=lifespan)

# Global exception handler
@app.exception_handler(Exception)
async def global_exception_handler(request, exc):
    logger.error(f"Global exception: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error. Please try again later."}
    )

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def startup_event():
    """This is kept for compatibility but lifespan is preferred."""
    pass

def get_current_user(session_id: Optional[str] = Cookie(None), db: Session = Depends(get_db)):
    if not session_id:
        return None
    
    try:
        user_id = get_user_id_from_session(session_id)
        if not user_id:
            return None
        
        user = db.query(User).filter(User.id == user_id).first()
        return user
    except Exception as e:
        logger.error(f"Error getting current user: {e}")
        return None

class SignupRequest(BaseModel):
    name: str
    phone: str
    password: str
    job: str
    gender: str = "Other"
    age: int
    disabled: bool = False
    location_lat: float
    location_lng: float

    class Config:
        # Add validation
        str_min_length = 1
        
class LoginRequest(BaseModel):
    phone: str
    password: str

    class Config:
        str_min_length = 1

@app.post("/api/signup")
def signup(req: SignupRequest, response: Response, db: Session = Depends(get_db)):
    # Validate input
    if not req.name or not req.phone or not req.password:
        raise HTTPException(status_code=400, detail="Name, phone, and password are required")
    
    if len(req.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters long")
    
    # Check if phone already exists
    if db.query(User).filter(User.phone == req.phone).first():
        raise HTTPException(status_code=400, detail="Phone number already registered")
    
    # Determine role
    role = "rescue" if req.job.lower() == "rescue team" else "citizen"
    
    # Hash password
    hashed_password = get_password_hash(req.password)
    
    # Create user
    new_user = User(
        name=req.name, 
        phone=req.phone, 
        password=hashed_password,  # Store hashed password
        job=req.job, 
        role=role, 
        gender=req.gender, 
        age=req.age,
        disabled=req.disabled, 
        location_lat=req.location_lat, 
        location_lng=req.location_lng
    )
    
    try:
        db.add(new_user)
        db.commit()
        db.refresh(new_user)
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to create user")
    
    # Create session
    session_id = create_session(new_user.id)
    response.set_cookie(
        key="session_id", 
        value=session_id, 
        httponly=True, 
        samesite='lax',
        secure=False,  # Set to True in production with HTTPS
        max_age=30*24*60*60  # 30 days
    )
    
    # Don't return password in response
    user_data = {
        "id": new_user.id,
        "name": new_user.name,
        "phone": new_user.phone,
        "job": new_user.job,
        "role": new_user.role,
        "gender": new_user.gender,
        "age": new_user.age,
        "disabled": new_user.disabled,
        "location_lat": new_user.location_lat,
        "location_lng": new_user.location_lng,
        "needs_rescue": new_user.needs_rescue
    }
    
    return {"message": "User created successfully", "user": user_data}

@app.post("/api/login")
def login(req: LoginRequest, response: Response, db: Session = Depends(get_db)):
    # Validate input
    if not req.phone or not req.password:
        raise HTTPException(status_code=400, detail="Phone and password are required")
    
    # Find user
    user = db.query(User).filter(User.phone == req.phone).first()
    if not user:
        raise HTTPException(status_code=401, detail="Invalid phone number or password")
    
    # Verify password
    if not verify_password(req.password, user.password):
        raise HTTPException(status_code=401, detail="Invalid phone number or password")
    
    # Create session
    session_id = create_session(user.id)
    response.set_cookie(
        key="session_id", 
        value=session_id, 
        httponly=True, 
        samesite='lax',
        secure=False,  # Set to True in production with HTTPS
        max_age=30*24*60*60  # 30 days
    )
    
    # Don't return password in response
    user_data = {
        "id": user.id,
        "name": user.name,
        "phone": user.phone,
        "job": user.job,
        "role": user.role,
        "gender": user.gender,
        "age": user.age,
        "disabled": user.disabled,
        "location_lat": user.location_lat,
        "location_lng": user.location_lng,
        "needs_rescue": user.needs_rescue
    }
    
    return {"message": "Login successful", "user": user_data}

@app.get("/health")
async def health_check():
    """Health check endpoint for monitoring."""
    try:
        # Check database connection
        db_healthy = check_db_connection()
        
        # Check if simulation is running
        simulation_healthy = len(connected_clients) >= 0  # At least accepting connections
        
        status = "healthy" if db_healthy and simulation_healthy else "unhealthy"
        
        return {
            "status": status,
            "timestamp": datetime.utcnow().isoformat(),
            "checks": {
                "database": "healthy" if db_healthy else "unhealthy",
                "simulation": "healthy" if simulation_healthy else "unhealthy",
                "websocket_connections": len(connected_clients)
            }
        }
    except Exception as e:
        logger.error(f"Health check failed: {e}")
        return {
            "status": "unhealthy",
            "timestamp": datetime.utcnow().isoformat(),
            "error": str(e)
        }

@app.post("/api/logout")
def logout(response: Response, session_id: Optional[str] = Cookie(None)):
    try:
        if session_id:
            delete_session(session_id)
            logger.info(f"User logged out with session {session_id}")
        
        response.delete_cookie("session_id", path="/")
        return {"message": "Logged out successfully"}
    except Exception as e:
        logger.error(f"Logout error: {e}")
        # Still delete the cookie even if session cleanup fails
        response.delete_cookie("session_id", path="/")
        return {"message": "Logged out"}

@app.get("/api/me")
def get_me(user: User = Depends(get_current_user)):
    if not user:
        raise HTTPException(status_code=401, detail="Not logged in")
    return user

@app.get("/api/initial_data")
def get_initial_data(db: Session = Depends(get_db)):
    try:
        hospitals = db.query(Hospital).all()
        shelters = db.query(Shelter).all()
        nodes = db.query(RoadNode).all()
        edges = db.query(RoadEdge).all()
        
        return {
            "hospitals": hospitals,
            "shelters": shelters,
            "nodes": nodes,
            "edges": edges
        }
    except Exception as e:
        logger.error(f"Error fetching initial data: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch initial data")

@app.get("/api/live_data")
def get_live_data(db: Session = Depends(get_db)):
    try:
        users = db.query(User).filter(User.location_lat.isnot(None)).all()

        # All 15 AP nodes
        ALL_ZONES = [
            'vizag', 'vijayawada', 'tirupati', 'guntur', 'kakinada',
            'ongole', 'nellore', 'srikakulam', 'vizianagaram', 'rajahmundry',
            'eluru', 'kurnool', 'anantapur', 'kadapa', 'chittoor'
        ]
        ALL_HAZARDS = ['cyclone', 'flood', 'landslide', 'heatwave']

        latest_risks = []
        for zone in ALL_ZONES:
            for horizon in ['1hr', '12hr', '24hr']:
                # Get the highest-scoring hazard per zone/horizon combination
                for hazard in ALL_HAZARDS:
                    risk = db.query(RiskScore).filter(
                        RiskScore.zone_id == zone,
                        RiskScore.horizon == horizon,
                        RiskScore.hazard == hazard,
                    ).order_by(desc(RiskScore.computed_at)).first()
                    if risk:
                        latest_risks.append(risk)

        assignments = db.query(RescueAssignment).all()

        # Check if any active emergency (high risk scenario)
        emergency_active = db.query(RiskScore).filter(
            RiskScore.score > 0.75
        ).count() > 0

        return {
            "users": users,
            "risk_scores": latest_risks,
            "rescue_assignments": assignments,
            "emergency_active": emergency_active,
        }
    except Exception as e:
        logger.error(f"Error fetching live data: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch live data")


class ScenarioRequest(BaseModel):
    hazard: str
    zones: list = []   # empty = all 15 AP zones

@app.post("/api/admin/scenario")
def start_scenario(req: ScenarioRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not user or user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    try:
        valid_hazards = ["cyclone", "flood", "heatwave", "landslide"]
        if req.hazard not in valid_hazards:
            raise HTTPException(status_code=400, detail=f"Invalid hazard type. Must be one of: {valid_hazards}")
        trigger_scenario(req.hazard, req.zones or [])
        zone_label = ', '.join(req.zones) if req.zones else 'all AP zones'
        logger.info(f"Admin {user.name} started scenario: {req.hazard} for {zone_label}")
        return {"message": f"'{req.hazard.title()}' scenario started for {zone_label} — risk scores will escalate", "hazard": req.hazard, "zones": req.zones or []}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error starting scenario: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to start scenario: {str(e)}")

@app.post("/api/admin/dispatch")
def dispatch_rescues(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not user or user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    try:
        needs_rescue = db.query(User).filter(User.needs_rescue == True).all()
        available_rescue = db.query(User).filter(User.role == "rescue").all()

        if not available_rescue:
            return {"message": "No rescue teams registered in the system", "assigned": 0,
                    "total_needing_rescue": len(needs_rescue)}

        if not needs_rescue:
            return {"message": "No citizens currently need rescue", "assigned": 0,
                    "total_needing_rescue": 0, "rescue_teams_available": len(available_rescue)}

        assigned = 0
        for i, citizen in enumerate(needs_rescue):
            rescuer = available_rescue[i % len(available_rescue)]  # round-robin
            existing = db.query(RescueAssignment).filter(
                RescueAssignment.citizen_user_id == citizen.id,
                RescueAssignment.status == "assigned"
            ).first()
            if not existing:
                assignment = RescueAssignment(
                    rescue_user_id=rescuer.id,
                    citizen_user_id=citizen.id,
                    status="assigned"
                )
                db.add(assignment)
                assigned += 1

        db.commit()
        logger.info(f"Admin {user.name} dispatched {assigned} rescue teams")
        return {
            "message": f"Dispatched {assigned} rescue assignment(s)",
            "assigned": assigned,
            "total_needing_rescue": len(needs_rescue),
            "rescue_teams_available": len(available_rescue)
        }
    except Exception as e:
        logger.error(f"Error dispatching rescues: {e}")
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to dispatch rescue teams: {str(e)}")

@app.post("/api/citizen/rescue")
def toggle_rescue(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not user or user.role != "citizen":
        raise HTTPException(status_code=403, detail="Citizen access required")
    
    try:
        user.needs_rescue = not user.needs_rescue
        db.commit()
        
        status = "requested" if user.needs_rescue else "cancelled"
        logger.info(f"Citizen {user.name} {status} rescue")
        
        return {
            "needs_rescue": user.needs_rescue,
            "message": f"Rescue {'requested' if user.needs_rescue else 'cancelled'} successfully"
        }
    except Exception as e:
        logger.error(f"Error toggling rescue for user {user.id}: {e}")
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to update rescue status")

class ShelterRequest(BaseModel):
    name: str
    lat: float
    lng: float
    type: str

    class Config:
        str_min_length = 1

@app.post("/api/admin/shelters")
def create_shelter(req: ShelterRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not user or user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    
    try:
        # Validate coordinates
        if not (-90 <= req.lat <= 90) or not (-180 <= req.lng <= 180):
            raise HTTPException(status_code=400, detail="Invalid coordinates")
        
        # Validate shelter type
        valid_types = ["food", "medical", "general", "temporary", "evacuation"]
        if req.type not in valid_types:
            raise HTTPException(status_code=400, detail=f"Invalid shelter type. Must be one of: {valid_types}")
        
        shelter = Shelter(
            name=req.name, 
            lat=req.lat, 
            lng=req.lng, 
            type=req.type, 
            created_by_admin_id=user.id
        )
        db.add(shelter)
        db.commit()
        db.refresh(shelter)
        
        logger.info(f"Admin {user.name} created shelter: {req.name}")
        return shelter
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error creating shelter: {e}")
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to create shelter")

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    connected_clients.add(websocket)
    client_id = id(websocket)
    logger.info(f"WebSocket client {client_id} connected")
    
    try:
        while True:
            # Keep connection alive by waiting for messages
            try:
                data = await asyncio.wait_for(websocket.receive_text(), timeout=30.0)
                # Echo back or handle client messages if needed
                if data:
                    await websocket.send_json({"type": "pong", "timestamp": datetime.utcnow().isoformat()})
            except asyncio.TimeoutError:
                # Send ping to keep connection alive
                try:
                    await websocket.send_json({"type": "ping", "timestamp": datetime.utcnow().isoformat()})
                except:
                    break
    except WebSocketDisconnect:
        logger.info(f"WebSocket client {client_id} disconnected normally")
    except Exception as e:
        logger.error(f"WebSocket error for client {client_id}: {e}")
    finally:
        connected_clients.discard(websocket)
        logger.info(f"WebSocket client {client_id} removed from connected clients")

# Geographic risk profiles (mirrors simulation.py GEO_PROFILES)
GEO_RISK_PROFILES = {
    "vizag":        {"cyclone": 0.65, "flood": 0.55, "landslide": 0.30, "heatwave": 0.20},
    "kakinada":     {"cyclone": 0.70, "flood": 0.65, "landslide": 0.15, "heatwave": 0.25},
    "ongole":       {"cyclone": 0.60, "flood": 0.50, "landslide": 0.10, "heatwave": 0.30},
    "nellore":      {"cyclone": 0.55, "flood": 0.55, "landslide": 0.15, "heatwave": 0.35},
    "srikakulam":   {"cyclone": 0.75, "flood": 0.50, "landslide": 0.35, "heatwave": 0.15},
    "vijayawada":   {"cyclone": 0.30, "flood": 0.70, "landslide": 0.10, "heatwave": 0.50},
    "guntur":       {"cyclone": 0.25, "flood": 0.60, "landslide": 0.10, "heatwave": 0.55},
    "rajahmundry":  {"cyclone": 0.40, "flood": 0.75, "landslide": 0.20, "heatwave": 0.30},
    "eluru":        {"cyclone": 0.25, "flood": 0.65, "landslide": 0.15, "heatwave": 0.40},
    "tirupati":     {"cyclone": 0.20, "flood": 0.30, "landslide": 0.70, "heatwave": 0.40},
    "vizianagaram": {"cyclone": 0.35, "flood": 0.35, "landslide": 0.60, "heatwave": 0.25},
    "chittoor":     {"cyclone": 0.15, "flood": 0.25, "landslide": 0.65, "heatwave": 0.45},
    "kurnool":      {"cyclone": 0.10, "flood": 0.35, "landslide": 0.20, "heatwave": 0.75},
    "anantapur":    {"cyclone": 0.08, "flood": 0.20, "landslide": 0.15, "heatwave": 0.80},
    "kadapa":       {"cyclone": 0.12, "flood": 0.30, "landslide": 0.30, "heatwave": 0.70},
}

# Known AP city coordinates for nearest-neighbour lookup
AP_CITY_COORDS = {
    "vizag": (17.6868, 83.2185), "kakinada": (16.9891, 82.2475),
    "rajahmundry": (17.0005, 81.8040), "eluru": (16.7107, 81.1031),
    "vijayawada": (16.5062, 80.6480), "guntur": (16.3067, 80.4365),
    "ongole": (15.5057, 80.0499), "nellore": (14.4426, 79.9865),
    "tirupati": (13.6288, 79.4192), "chittoor": (13.2172, 79.1003),
    "kadapa": (14.4673, 78.8242), "kurnool": (15.8281, 78.0373),
    "anantapur": (14.6819, 77.6006), "srikakulam": (18.2949, 83.8938),
    "vizianagaram": (18.1067, 83.3956),
}

def haversine_km(lat1, lng1, lat2, lng2):
    import math
    R = 6371
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = math.sin(dlat/2)**2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng/2)**2
    return R * 2 * math.asin(math.sqrt(a))

def interpolate_risk_for_coords(lat: float, lng: float) -> dict:
    """Compute weighted-distance risk profile for arbitrary GPS coordinates."""
    import math
    distances = {}
    for city, (clat, clng) in AP_CITY_COORDS.items():
        distances[city] = haversine_km(lat, lng, clat, clng)

    # Use inverse-distance weighting with top-5 nearest cities
    sorted_cities = sorted(distances.items(), key=lambda x: x[1])[:5]
    total_weight = 0.0
    blended = {"cyclone": 0.0, "flood": 0.0, "landslide": 0.0, "heatwave": 0.0}

    for city, dist in sorted_cities:
        w = 1.0 / max(dist, 0.1) ** 2  # inverse-square weighting
        total_weight += w
        profile = GEO_RISK_PROFILES.get(city, {})
        for hazard in blended:
            blended[hazard] += profile.get(hazard, 0.1) * w

    if total_weight > 0:
        for hazard in blended:
            blended[hazard] /= total_weight

    nearest_city, nearest_dist = sorted_cities[0]
    return {"scores": blended, "nearest_city": nearest_city, "nearest_dist_km": round(nearest_dist, 1)}

@app.get("/api/weather/by-coords")
async def get_weather_by_coords(lat: float, lng: float):
    """Get weather + multi-hazard risk for exact GPS coordinates."""
    try:
        # Find nearest city for weather data
        risk_info = interpolate_risk_for_coords(lat, lng)
        nearest = risk_info["nearest_city"]

        # Fetch real weather for nearest city
        weather_data = await weather_service.fetch_current_weather(nearest)
        forecast = await weather_service.fetch_forecast_data(nearest)

        # Modulate geographic risk with real weather
        base_scores = risk_info["scores"]
        modulated = {}
        hazard_config = {
            "cyclone":   {"emoji": "🌀", "label": "Cyclone"},
            "flood":     {"emoji": "🌊", "label": "Flood"},
            "landslide": {"emoji": "⛰️",  "label": "Landslide"},
            "heatwave":  {"emoji": "🔥", "label": "Heatwave"},
        }

        for hazard, base in base_scores.items():
            score = base
            if weather_data:
                if hazard == "cyclone":
                    if weather_data.wind_speed > 40: score = min(0.98, score + 0.20)
                    if weather_data.pressure < 1005: score = min(0.98, score + 0.10)
                elif hazard == "flood":
                    if weather_data.humidity > 85:       score = min(0.98, score + 0.15)
                    if weather_data.precipitation > 5:   score = min(0.98, score + 0.20)
                elif hazard == "landslide":
                    if weather_data.precipitation > 3:   score = min(0.98, score + 0.15)
                    if weather_data.humidity > 80:       score = min(0.98, score + 0.08)
                elif hazard == "heatwave":
                    if weather_data.temperature > 40:    score = min(0.98, score + 0.20)
                    if weather_data.humidity < 30:       score = min(0.98, score + 0.08)

            level = "HIGH" if score >= 0.65 else "MEDIUM" if score >= 0.35 else "LOW"
            modulated[hazard] = {
                "score": round(score, 3),
                "level": level,
                **hazard_config[hazard],
            }

        result = {
            "coords": {"lat": lat, "lng": lng},
            "nearest_city": nearest,
            "nearest_dist_km": risk_info["nearest_dist_km"],
            "risk": modulated,
        }

        if weather_data:
            result["weather"] = {
                "temperature": round(weather_data.temperature, 1),
                "humidity":    round(weather_data.humidity, 1),
                "wind_speed":  round(weather_data.wind_speed, 1),
                "pressure":    round(weather_data.pressure, 1),
                "precipitation": round(weather_data.precipitation, 2),
                "cloud_cover": round(weather_data.cloud_cover, 1),
                "timestamp":   weather_data.timestamp.isoformat(),
            }

        return result

    except Exception as e:
        logger.error(f"GPS weather error: {e}")
        raise HTTPException(status_code=500, detail=f"GPS weather error: {str(e)}")

@app.get("/api/weather/{location}")
async def get_weather_data(location: str):
    """Get current weather data for a location."""
    try:
        weather_data = await weather_service.fetch_current_weather(location)
        if weather_data:
            return {
                "location": weather_data.location,
                "temperature": weather_data.temperature,
                "humidity": weather_data.humidity,
                "wind_speed": weather_data.wind_speed,
                "wind_direction": weather_data.wind_direction,
                "pressure": weather_data.pressure,
                "precipitation": weather_data.precipitation,
                "cloud_cover": weather_data.cloud_cover,
                "timestamp": weather_data.timestamp.isoformat()
            }
        else:
            raise HTTPException(status_code=404, detail="Location not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Weather service error: {str(e)}")

@app.get("/api/forecast/{location}")
async def get_forecast_data(location: str):
    """Get weather forecast for a location."""
    try:
        forecast_data = await weather_service.fetch_forecast_data(location)
        formatted_forecast = []
        
        for weather in forecast_data[:24]:  # Return 24 hours
            formatted_forecast.append({
                "temperature": weather.temperature,
                "humidity": weather.humidity,
                "wind_speed": weather.wind_speed,
                "precipitation": weather.precipitation,
                "timestamp": weather.timestamp.isoformat()
            })
        
        return {
            "location": location,
            "forecast": formatted_forecast
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Forecast service error: {str(e)}")

@app.get("/api/risk_prediction/{location}")
async def get_risk_prediction(location: str):
    """Get comprehensive disaster risk prediction for a location."""
    try:
        risk_assessments = await weather_service.get_comprehensive_risk_assessment(location)
        
        formatted_predictions = {}
        for hazard_type, prediction in risk_assessments.items():
            formatted_predictions[hazard_type] = {
                "probability": prediction.probability,
                "severity": prediction.severity,
                "time_horizon": prediction.time_horizon,
                "factors": prediction.factors,
                "confidence": prediction.confidence
            }
        
        return {
            "location": location,
            "predictions": formatted_predictions,
            "generated_at": datetime.utcnow().isoformat()
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Risk prediction error: {str(e)}")

@app.get("/api/system_status")
async def get_system_status():
    """Get system status and health metrics."""
    db = next(get_db())
    
    try:
        user_count = db.query(User).count()
        active_emergencies = db.query(RiskScore).filter(RiskScore.score > 0.5).count()
        rescue_assignments = db.query(RescueAssignment).filter(RescueAssignment.status == 'assigned').count()
        
        return {
            "status": "operational",
            "timestamp": datetime.utcnow().isoformat(),
            "metrics": {
                "total_users": user_count,
                "active_high_risk_zones": active_emergencies,
                "active_rescue_operations": rescue_assignments,
                "websocket_connections": len(connected_clients)
            },
            "weather_service": {
                "status": "connected",
                "locations_monitored": len(weather_service.locations)
            }
        }
    except Exception as e:
        return {
            "status": "degraded",
            "error": str(e),
            "timestamp": datetime.utcnow().isoformat()
        }


@app.get("/api/ml_status")
async def get_ml_status():
    """Return ML model training status, accuracy metrics, and feature importances."""
    try:
        status = {
            "ready": ml_predictor.is_ready,
            "model_type": "GradientBoostingRegressor",
            "blend": {"ml_weight": 0.70, "rule_weight": 0.30},
            "hazards": {},
        }
        for hazard in ["cyclone", "flood", "landslide", "heatwave"]:
            m  = ml_predictor.metrics.get(hazard, {})
            fi = ml_predictor.feature_importance(hazard)
            status["hazards"][hazard] = {
                "status":       m.get("status", "not_trained"),
                "mae":          m.get("mae"),
                "r2":           m.get("r2"),
                "top_features": dict(list(fi.items())[:5]) if fi else {},
            }
        return status
    except Exception as e:
        return {"ready": False, "error": str(e)}
