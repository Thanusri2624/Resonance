import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { API_CONFIG, ENDPOINTS } from '../config/api';

export function useDisasterData() {
  const [initialData, setInitialData] = useState({ hospitals: [], shelters: [], nodes: [], edges: [] });
  const [liveData, setLiveData] = useState({ users: [], risk_scores: [], rescue_assignments: [], emergency_active: false });
  const [weatherData, setWeatherData] = useState({});
  const [systemStatus, setSystemStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [wsConnection, setWsConnection] = useState(null);
  
  const handleError = useCallback((error, context) => {
    console.error(`${context} error:`, error);
    setError(`${context}: ${error.message || 'Unknown error'}`);
  }, []);

  const fetchInitial = useCallback(async () => {
    try {
      const res = await axios.get(ENDPOINTS.INITIAL_DATA);
      setInitialData(res.data);
    } catch (e) {
      handleError(e, 'Initial data fetch');
    }
  }, [handleError]);

  const fetchLive = useCallback(async () => {
    try {
      const res = await axios.get(ENDPOINTS.LIVE_DATA);
      setLiveData(res.data);
    } catch (e) {
      handleError(e, 'Live data fetch');
    }
  }, [handleError]);

  const fetchWeather = useCallback(async () => {
    try {
      const locations = ['vizag', 'vijayawada', 'tirupati', 'guntur', 'kakinada', 'ongole', 'nellore'];
      
      const weatherPromises = locations.map(async (location) => {
        try {
          const [weather, forecast, risk] = await Promise.allSettled([
            axios.get(ENDPOINTS.WEATHER(location)),
            axios.get(ENDPOINTS.FORECAST(location)),
            axios.get(ENDPOINTS.RISK_PREDICTION(location))
          ]);
          
          return {
            location,
            current: weather.status === 'fulfilled' ? weather.value.data : null,
            forecast: forecast.status === 'fulfilled' ? forecast.value.data.forecast : [],
            risk_prediction: risk.status === 'fulfilled' ? risk.value.data.predictions : {}
          };
        } catch (e) {
          console.error(`Weather error for ${location}:`, e);
          return { 
            location, 
            current: null, 
            forecast: [], 
            risk_prediction: {} 
          };
        }
      });

      const weatherResults = await Promise.all(weatherPromises);
      const weatherMap = {};
      weatherResults.forEach(result => {
        weatherMap[result.location] = result;
      });
      setWeatherData(weatherMap);
    } catch (e) {
      handleError(e, 'Weather data fetch');
    }
  }, [handleError]);

  const fetchSystemStatus = useCallback(async () => {
    try {
      const res = await axios.get(ENDPOINTS.SYSTEM_STATUS);
      setSystemStatus(res.data);
    } catch (e) {
      // System status is not critical, just log the error
      console.warn('System status fetch error:', e);
    }
  }, []);

  const setupWebSocket = useCallback(() => {
    let ws;
    let reconnectAttempts = 0;
    const maxReconnectAttempts = 5;
    let reconnectTimeout;

    const connectWebSocket = () => {
      try {
        ws = new WebSocket(API_CONFIG.WS_URL);
        
        ws.onopen = () => {
          console.log('WebSocket connected');
          reconnectAttempts = 0;
          setWsConnection('connected');
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === 'tick') {
              fetchLive();
              // Refresh weather data occasionally (every ~5 minutes)
              if (Math.random() < 0.01) { 
                fetchWeather();
              }
            } else if (data.type === 'ping') {
              // Respond to ping with pong
              ws.send(JSON.stringify({ type: 'pong' }));
            }
          } catch (e) {
            console.error('WebSocket message error:', e);
          }
        };

        ws.onerror = (error) => {
          console.error('WebSocket error:', error);
          setWsConnection('error');
        };

        ws.onclose = (event) => {
          console.log('WebSocket disconnected:', event.code, event.reason);
          setWsConnection('disconnected');
          
          // Attempt to reconnect after a delay
          if (reconnectAttempts < maxReconnectAttempts) {
            const delay = Math.min(1000 * Math.pow(2, reconnectAttempts), 30000); // Exponential backoff, max 30s
            reconnectTimeout = setTimeout(() => {
              reconnectAttempts++;
              console.log(`WebSocket reconnect attempt ${reconnectAttempts}/${maxReconnectAttempts}`);
              connectWebSocket();
            }, delay);
          } else {
            console.error('WebSocket max reconnection attempts reached');
            setWsConnection('failed');
          }
        };
      } catch (e) {
        console.error('WebSocket connection error:', e);
        setWsConnection('error');
      }
    };

    connectWebSocket();

    return () => {
      if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
      }
      if (ws) {
        ws.close();
      }
    };
  }, [fetchLive, fetchWeather]);

  useEffect(() => {
    const initializeData = async () => {
      setLoading(true);
      setError(null);
      
      try {
        // Load initial data first
        await fetchInitial();
        await fetchLive();
        await fetchWeather();
        await fetchSystemStatus();
      } catch (e) {
        handleError(e, 'Data initialization');
      } finally {
        setLoading(false);
      }
    };

    initializeData();

    // Setup WebSocket connection
    const cleanupWs = setupWebSocket();

    return cleanupWs;
  }, [fetchInitial, fetchLive, fetchWeather, fetchSystemStatus, setupWebSocket]);

  const refreshLive = useCallback(async () => {
    try {
      await fetchLive();
    } catch (e) {
      handleError(e, 'Live data refresh');
    }
  }, [fetchLive, handleError]);

  const refreshWeather = useCallback(async () => {
    try {
      await fetchWeather();
    } catch (e) {
      handleError(e, 'Weather data refresh');
    }
  }, [fetchWeather, handleError]);

  const retryConnection = useCallback(async () => {
    setError(null);
    setLoading(true);
    
    try {
      await fetchInitial();
      await fetchLive();
      await fetchWeather();
      await fetchSystemStatus();
    } catch (e) {
      handleError(e, 'Connection retry');
    } finally {
      setLoading(false);
    }
  }, [fetchInitial, fetchLive, fetchWeather, fetchSystemStatus, handleError]);

  return { 
    ...initialData, 
    ...liveData, 
    weatherData,
    systemStatus,
    loading,
    error,
    wsConnection,
    refreshLive, 
    refreshWeather,
    retryConnection
  };
}
