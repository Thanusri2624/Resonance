import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import axios from 'axios';
import Login from './views/Login';
import CitizenView from './views/CitizenView';
import RescueView from './views/RescueView';
import AdminView from './views/AdminView';
import ErrorBoundary from './components/ErrorBoundary';
import Loading from './components/Loading';
import { API_CONFIG, ENDPOINTS, HTTP_CONFIG } from './config/api';

export const AppContext = React.createContext();

// Configure axios defaults
axios.defaults.withCredentials = HTTP_CONFIG.withCredentials;
axios.defaults.timeout = HTTP_CONFIG.timeout;
axios.defaults.baseURL = API_CONFIG.BASE_URL;

// Add request interceptor for better error handling
axios.interceptors.request.use(
  (config) => {
    // Add any common headers or authentication here
    return config;
  },
  (error) => {
    console.error('Request interceptor error:', error);
    return Promise.reject(error);
  }
);

axios.interceptors.response.use(
  (response) => response,
  (error) => {
    console.error('Response interceptor error:', error);
    
    if (error.response?.status === 401) {
      // Session expired or invalid, redirect to login
      const currentPath = window.location.pathname;
      if (currentPath !== '/login') {
        window.location.href = '/login';
      }
    } else if (error.code === 'ECONNABORTED') {
      // Timeout error
      console.error('Request timeout');
    } else if (!error.response) {
      // Network error
      console.error('Network error - backend may be offline');
    }
    
    return Promise.reject(error);
  }
);

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState('checking');

  const fetchUser = async () => {
    try {
      setError(null);
      setConnectionStatus('connected');
      const res = await axios.get(ENDPOINTS.ME);
      setUser(res.data);
    } catch (err) {
      console.error('Failed to fetch user:', err);
      setUser(null);
      
      if (err.response?.status === 401) {
        // Not authenticated - this is normal
        setConnectionStatus('connected');
      } else if (err.code === 'ECONNABORTED') {
        setError('Request timeout. The server may be slow to respond.');
        setConnectionStatus('timeout');
      } else if (!err.response) {
        setError('Cannot connect to server. Please check if the backend is running.');
        setConnectionStatus('disconnected');
      } else {
        setError(`Server error: ${err.response?.status} ${err.response?.statusText}`);
        setConnectionStatus('error');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUser();
    
    // Check connection status periodically
    const checkConnection = async () => {
      try {
        await axios.get(ENDPOINTS.HEALTH, { timeout: 5000 });
        if (connectionStatus !== 'connected') {
          setConnectionStatus('connected');
          setError(null);
        }
      } catch (err) {
        if (connectionStatus === 'connected') {
          setConnectionStatus('disconnected');
          setError('Lost connection to server');
        }
      }
    };

    const interval = setInterval(checkConnection, 30000); // Check every 30 seconds
    return () => clearInterval(interval);
  }, [connectionStatus]);

  if (loading) {
    return <Loading fullScreen message="Initializing application..." />;
  }

  if (error && connectionStatus === 'disconnected') {
    return (
      <div style={{ 
        display: 'flex', 
        height: '100vh', 
        justifyContent: 'center', 
        alignItems: 'center',
        flexDirection: 'column',
        gap: '1rem',
        padding: '2rem'
      }}>
        <div className="glass" style={{ padding: '2rem', textAlign: 'center', maxWidth: '400px' }}>
          <h3 style={{ color: 'var(--accent-red)', marginBottom: '1rem' }}>Connection Error</h3>
          <p style={{ marginBottom: '1rem', color: 'var(--text-muted)' }}>{error}</p>
          <div style={{ marginBottom: '1rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            Trying to connect to: {API_CONFIG.BASE_URL}
          </div>
          <button 
            className="btn btn-primary" 
            onClick={fetchUser}
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <AppContext.Provider value={{ 
        user, 
        fetchUser, 
        connectionStatus,
        apiConfig: API_CONFIG 
      }}>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={!user ? <Login /> : <Navigate to="/" />} />
            <Route path="/" element={
              !user ? <Navigate to="/login" /> :
              user.role === 'admin' ? <AdminView /> :
              user.role === 'rescue' ? <RescueView /> :
              <CitizenView />
            } />
          </Routes>
        </BrowserRouter>
      </AppContext.Provider>
    </ErrorBoundary>
  );
}

export default App;
