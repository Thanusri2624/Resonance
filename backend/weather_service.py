import asyncio
import aiohttp
import os
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Tuple
import numpy as np
from dataclasses import dataclass
import json

@dataclass
class WeatherData:
    temperature: float
    humidity: float
    wind_speed: float
    wind_direction: float
    pressure: float
    visibility: float
    precipitation: float
    cloud_cover: float
    timestamp: datetime
    location: str

@dataclass
class DisasterPrediction:
    hazard_type: str
    probability: float
    severity: float
    time_horizon: str
    factors: List[str]
    confidence: float

class WeatherService:
    def __init__(self):
        self.api_key = os.getenv("OPENWEATHER_API_KEY", "demo_key")
        self.base_url = "http://api.openweathermap.org/data/2.5"
        
        # AP major cities coordinates
        self.locations = {
            "vizag": (17.6868, 83.2185),
            "vijayawada": (16.5062, 80.6480),
            "tirupati": (13.6288, 79.4192),
            "guntur": (16.3067, 80.4365),
            "kakinada": (16.9891, 82.2475),
            "ongole": (15.5057, 80.0499),
            "nellore": (14.4426, 79.9865)
        }
        
        # Disaster thresholds (calibrated for Andhra Pradesh)
        self.cyclone_thresholds = {
            "wind_speed": 62,  # km/h (tropical storm threshold)
            "pressure_drop": 10,  # hPa in 24h
            "humidity": 85,  # %
        }
        
        self.flood_thresholds = {
            "rainfall_24h": 50,  # mm in 24h
            "rainfall_intensity": 10,  # mm/h
            "humidity": 90,  # %
        }

    async def fetch_current_weather(self, location: str) -> Optional[WeatherData]:
        """Fetch current weather data for a location."""
        if self.api_key == "demo_key":
            return self._generate_mock_weather_data(location)
        
        if location not in self.locations:
            return None
            
        lat, lon = self.locations[location]
        
        try:
            async with aiohttp.ClientSession() as session:
                url = f"{self.base_url}/weather"
                params = {
                    "lat": lat,
                    "lon": lon,
                    "appid": self.api_key,
                    "units": "metric"
                }
                
                async with session.get(url, params=params) as response:
                    if response.status == 200:
                        data = await response.json()
                        return self._parse_weather_data(data, location)
                    else:
                        print(f"Weather API error: {response.status}")
                        return self._generate_mock_weather_data(location)
        except Exception as e:
            print(f"Weather fetch error: {e}")
            return self._generate_mock_weather_data(location)

    async def fetch_forecast_data(self, location: str) -> List[WeatherData]:
        """Fetch 5-day weather forecast."""
        if self.api_key == "demo_key":
            return self._generate_mock_forecast_data(location)
        
        if location not in self.locations:
            return []
            
        lat, lon = self.locations[location]
        
        try:
            async with aiohttp.ClientSession() as session:
                url = f"{self.base_url}/forecast"
                params = {
                    "lat": lat,
                    "lon": lon,
                    "appid": self.api_key,
                    "units": "metric"
                }
                
                async with session.get(url, params=params) as response:
                    if response.status == 200:
                        data = await response.json()
                        return self._parse_forecast_data(data, location)
                    else:
                        return self._generate_mock_forecast_data(location)
        except Exception as e:
            print(f"Forecast fetch error: {e}")
            return self._generate_mock_forecast_data(location)

    def _parse_weather_data(self, data: dict, location: str) -> WeatherData:
        """Parse OpenWeatherMap API response."""
        main = data.get("main", {})
        wind = data.get("wind", {})
        weather = data.get("weather", [{}])[0]
        
        return WeatherData(
            temperature=main.get("temp", 25),
            humidity=main.get("humidity", 60),
            wind_speed=wind.get("speed", 0) * 3.6,  # Convert m/s to km/h
            wind_direction=wind.get("deg", 0),
            pressure=main.get("pressure", 1013),
            visibility=data.get("visibility", 10000) / 1000,  # Convert to km
            precipitation=data.get("rain", {}).get("1h", 0),
            cloud_cover=data.get("clouds", {}).get("all", 0),
            timestamp=datetime.utcnow(),
            location=location
        )

    def _parse_forecast_data(self, data: dict, location: str) -> List[WeatherData]:
        """Parse forecast API response."""
        forecast_list = []
        
        for item in data.get("list", [])[:24]:  # Get 24 hours of data
            main = item.get("main", {})
            wind = item.get("wind", {})
            
            weather_data = WeatherData(
                temperature=main.get("temp", 25),
                humidity=main.get("humidity", 60),
                wind_speed=wind.get("speed", 0) * 3.6,
                wind_direction=wind.get("deg", 0),
                pressure=main.get("pressure", 1013),
                visibility=10,  # Default visibility
                precipitation=item.get("rain", {}).get("3h", 0) / 3,  # Convert 3h to 1h
                cloud_cover=item.get("clouds", {}).get("all", 0),
                timestamp=datetime.fromtimestamp(item.get("dt", 0)),
                location=location
            )
            forecast_list.append(weather_data)
        
        return forecast_list

    def _generate_mock_weather_data(self, location: str) -> WeatherData:
        """Generate realistic mock weather data for demo purposes."""
        # Base values for different cities
        base_temps = {
            "vizag": 28, "vijayawada": 32, "tirupati": 30,
            "guntur": 31, "kakinada": 29, "ongole": 30, "nellore": 29
        }
        
        # Add some randomness for realism
        temp_variation = np.random.normal(0, 3)
        humidity_base = 70 + np.random.normal(0, 15)
        wind_speed = max(0, np.random.exponential(15))  # Exponential distribution for wind
        
        # Simulate seasonal patterns
        current_hour = datetime.now().hour
        if 6 <= current_hour <= 18:  # Daytime
            temp_adjustment = 2
            humidity_adjustment = -10
        else:  # Nighttime
            temp_adjustment = -3
            humidity_adjustment = 5

        return WeatherData(
            temperature=base_temps.get(location, 30) + temp_variation + temp_adjustment,
            humidity=max(20, min(100, humidity_base + humidity_adjustment)),
            wind_speed=wind_speed,
            wind_direction=np.random.uniform(0, 360),
            pressure=1013 + np.random.normal(0, 10),
            visibility=max(1, np.random.normal(8, 2)),
            precipitation=max(0, np.random.exponential(2) if np.random.random() < 0.1 else 0),
            cloud_cover=np.random.uniform(0, 100),
            timestamp=datetime.utcnow(),
            location=location
        )

    def _generate_mock_forecast_data(self, location: str) -> List[WeatherData]:
        """Generate mock forecast data."""
        forecast = []
        base_time = datetime.utcnow()
        
        for i in range(24):
            future_time = base_time + timedelta(hours=i)
            weather = self._generate_mock_weather_data(location)
            weather.timestamp = future_time
            forecast.append(weather)
        
        return forecast

    def predict_cyclone_risk(self, current_weather: WeatherData, forecast: List[WeatherData]) -> DisasterPrediction:
        """Predict cyclone risk based on weather patterns."""
        risk_factors = []
        risk_score = 0.0
        
        # Check current conditions
        if current_weather.wind_speed > self.cyclone_thresholds["wind_speed"]:
            risk_score += 0.4
            risk_factors.append("High wind speeds detected")
        
        if current_weather.pressure < 1000:
            risk_score += 0.3
            risk_factors.append("Low atmospheric pressure")
        
        if current_weather.humidity > self.cyclone_thresholds["humidity"]:
            risk_score += 0.2
            risk_factors.append("High humidity levels")
        
        # Check forecast trends
        if len(forecast) >= 12:
            pressure_trend = [w.pressure for w in forecast[:12]]
            if len(pressure_trend) > 1:
                pressure_drop = pressure_trend[0] - pressure_trend[-1]
                if pressure_drop > self.cyclone_thresholds["pressure_drop"]:
                    risk_score += 0.3
                    risk_factors.append("Rapidly falling pressure trend")
        
        # Coastal areas have higher cyclone risk
        coastal_cities = ["vizag", "kakinada", "ongole", "nellore"]
        if current_weather.location in coastal_cities:
            risk_score += 0.1
            risk_factors.append("Coastal location vulnerability")
        
        risk_score = min(1.0, risk_score)
        
        return DisasterPrediction(
            hazard_type="cyclone",
            probability=risk_score,
            severity=min(1.0, risk_score * 1.2),
            time_horizon="24hr",
            factors=risk_factors,
            confidence=0.8 if len(risk_factors) >= 2 else 0.6
        )

    def predict_flood_risk(self, current_weather: WeatherData, forecast: List[WeatherData]) -> DisasterPrediction:
        """Predict flood risk based on rainfall patterns."""
        risk_factors = []
        risk_score = 0.0
        
        # Current precipitation intensity
        if current_weather.precipitation > self.flood_thresholds["rainfall_intensity"]:
            risk_score += 0.5
            risk_factors.append("Heavy rainfall detected")
        
        # 24-hour rainfall accumulation forecast
        if len(forecast) >= 24:
            total_rainfall = sum(w.precipitation for w in forecast[:24])
            if total_rainfall > self.flood_thresholds["rainfall_24h"]:
                risk_score += 0.4
                risk_factors.append("High 24-hour rainfall forecast")
        
        # Saturated ground conditions (high humidity)
        if current_weather.humidity > self.flood_thresholds["humidity"]:
            risk_score += 0.2
            risk_factors.append("Saturated atmospheric conditions")
        
        # River basin areas have higher flood risk
        river_cities = ["vijayawada", "kakinada", "nellore"]
        if current_weather.location in river_cities:
            risk_score += 0.15
            risk_factors.append("River basin location")
        
        risk_score = min(1.0, risk_score)
        
        return DisasterPrediction(
            hazard_type="flood",
            probability=risk_score,
            severity=min(1.0, risk_score * 1.1),
            time_horizon="24hr",
            factors=risk_factors,
            confidence=0.75 if len(risk_factors) >= 2 else 0.5
        )

    def predict_heatwave_risk(self, current_weather: WeatherData, forecast: List[WeatherData]) -> DisasterPrediction:
        """Predict heatwave risk."""
        risk_factors = []
        risk_score = 0.0
        
        # High temperature threshold (varies by region)
        temp_threshold = 42 if current_weather.location in ["vijayawada", "guntur"] else 40
        
        if current_weather.temperature > temp_threshold:
            risk_score += 0.6
            risk_factors.append("Extreme temperature conditions")
        
        # Check for sustained high temperatures
        if len(forecast) >= 72:  # 3 days
            high_temp_hours = sum(1 for w in forecast[:72] if w.temperature > temp_threshold - 2)
            if high_temp_hours > 36:  # More than half the time
                risk_score += 0.3
                risk_factors.append("Sustained high temperature forecast")
        
        # Low humidity can worsen heat stress
        if current_weather.humidity < 30:
            risk_score += 0.1
            risk_factors.append("Low humidity levels")
        
        risk_score = min(1.0, risk_score)
        
        return DisasterPrediction(
            hazard_type="heatwave",
            probability=risk_score,
            severity=risk_score,
            time_horizon="72hr",
            factors=risk_factors,
            confidence=0.7
        )

    async def get_comprehensive_risk_assessment(self, location: str) -> Dict[str, DisasterPrediction]:
        """Get comprehensive disaster risk assessment for a location."""
        current_weather = await self.fetch_current_weather(location)
        forecast = await self.fetch_forecast_data(location)
        
        if not current_weather:
            return {}
        
        assessments = {}
        
        # Cyclone risk
        cyclone_risk = self.predict_cyclone_risk(current_weather, forecast)
        if cyclone_risk.probability > 0.1:
            assessments["cyclone"] = cyclone_risk
        
        # Flood risk
        flood_risk = self.predict_flood_risk(current_weather, forecast)
        if flood_risk.probability > 0.1:
            assessments["flood"] = flood_risk
        
        # Heatwave risk
        heatwave_risk = self.predict_heatwave_risk(current_weather, forecast)
        if heatwave_risk.probability > 0.1:
            assessments["heatwave"] = heatwave_risk
        
        return assessments

# Global weather service instance
weather_service = WeatherService()