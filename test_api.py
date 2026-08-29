#!/usr/bin/env python3

import requests
import json
import time
import sys

def test_backend():
    """Test the backend API endpoints."""
    base_url = "http://localhost:8000"
    
    print("🚀 Testing Resonance Backend API...")
    print(f"Base URL: {base_url}")
    print("-" * 50)
    
    # Test health endpoint
    try:
        print("1. Testing health endpoint...")
        response = requests.get(f"{base_url}/health", timeout=5)
        if response.status_code == 200:
            health_data = response.json()
            print(f"   ✅ Health check passed: {health_data['status']}")
        else:
            print(f"   ❌ Health check failed: {response.status_code}")
    except Exception as e:
        print(f"   ❌ Health check error: {e}")
    
    # Test initial data endpoint
    try:
        print("2. Testing initial data endpoint...")
        response = requests.get(f"{base_url}/api/initial_data", timeout=10)
        if response.status_code == 200:
            data = response.json()
            print(f"   ✅ Initial data: {len(data.get('hospitals', []))} hospitals, {len(data.get('nodes', []))} nodes")
        else:
            print(f"   ❌ Initial data failed: {response.status_code}")
    except Exception as e:
        print(f"   ❌ Initial data error: {e}")
    
    # Test live data endpoint
    try:
        print("3. Testing live data endpoint...")
        response = requests.get(f"{base_url}/api/live_data", timeout=10)
        if response.status_code == 200:
            data = response.json()
            print(f"   ✅ Live data: {len(data.get('users', []))} users, {len(data.get('risk_scores', []))} risk scores")
        else:
            print(f"   ❌ Live data failed: {response.status_code}")
    except Exception as e:
        print(f"   ❌ Live data error: {e}")
    
    # Test weather endpoint
    try:
        print("4. Testing weather endpoint...")
        response = requests.get(f"{base_url}/api/weather/vizag", timeout=10)
        if response.status_code == 200:
            data = response.json()
            print(f"   ✅ Weather data: {data.get('temperature', 'N/A')}°C, {data.get('humidity', 'N/A')}% humidity")
        else:
            print(f"   ❌ Weather data failed: {response.status_code}")
    except Exception as e:
        print(f"   ❌ Weather data error: {e}")
    
    # Test system status endpoint
    try:
        print("5. Testing system status endpoint...")
        response = requests.get(f"{base_url}/api/system_status", timeout=10)
        if response.status_code == 200:
            data = response.json()
            print(f"   ✅ System status: {data.get('status', 'N/A')}")
        else:
            print(f"   ❌ System status failed: {response.status_code}")
    except Exception as e:
        print(f"   ❌ System status error: {e}")
    
    print("-" * 50)
    print("✨ Backend API testing completed!")

if __name__ == "__main__":
    test_backend()