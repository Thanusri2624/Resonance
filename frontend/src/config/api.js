// API Configuration
const isDevelopment = import.meta.env.MODE === 'development';

// Base URL configuration
const getBaseURL = () => {
  // Check for environment variable first
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL;
  }
  
  // Development defaults
  if (isDevelopment) {
    return 'http://localhost:8000';
  }
  
  // Production - use same origin or configured production URL
  return window.location.origin.replace(/:\d+$/, ':8000');
};

// WebSocket URL configuration
const getWebSocketURL = () => {
  const baseURL = getBaseURL();
  return baseURL.replace(/^http/, 'ws') + '/ws';
};

export const API_CONFIG = {
  BASE_URL: getBaseURL(),
  WS_URL: getWebSocketURL(),
  TIMEOUT: 10000, // 10 seconds
  RETRY_ATTEMPTS: 3,
  RETRY_DELAY: 1000 // 1 second
};

// API endpoints
export const ENDPOINTS = {
  // Authentication
  LOGIN: '/api/login',
  SIGNUP: '/api/signup',
  LOGOUT: '/api/logout',
  ME: '/api/me',
  
  // Data
  INITIAL_DATA: '/api/initial_data',
  LIVE_DATA: '/api/live_data',
  
  // Weather
  WEATHER: (location) => `/api/weather/${location}`,
  FORECAST: (location) => `/api/forecast/${location}`,
  RISK_PREDICTION: (location) => `/api/risk_prediction/${location}`,
  
  // Admin
  ADMIN_SCENARIO: '/api/admin/scenario',
  ADMIN_DISPATCH: '/api/admin/dispatch',
  ADMIN_SHELTERS: '/api/admin/shelters',
  
  // Citizen
  CITIZEN_RESCUE: '/api/citizen/rescue',
  
  // System
  SYSTEM_STATUS: '/api/system_status',
  HEALTH: '/health'
};

// HTTP client configuration
export const HTTP_CONFIG = {
  withCredentials: true,
  timeout: API_CONFIG.TIMEOUT,
  headers: {
    'Content-Type': 'application/json'
  }
};

console.log('API Configuration:', {
  baseURL: API_CONFIG.BASE_URL,
  wsURL: API_CONFIG.WS_URL,
  environment: isDevelopment ? 'development' : 'production'
});