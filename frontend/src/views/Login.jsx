import React, { useState, useContext } from 'react';
import axios from 'axios';
import { AppContext } from '../App';
import { LoadingButton } from '../components/Loading';
import ErrorBoundary from '../components/ErrorBoundary';
import { ENDPOINTS } from '../config/api';

function Login() {
  const { fetchUser } = useContext(AppContext);
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const [formData, setFormData] = useState({
    name: '', 
    phone: '', 
    password: '', 
    job: 'Citizen', 
    gender: 'Other', 
    age: 30, 
    disabled: false,
    location_lat: 16.5062, 
    location_lng: 80.6480 // Default to Vijayawada for demo
  });

  const validateForm = () => {
    if (!formData.phone.trim() || !formData.password.trim()) {
      setError('Phone number and password are required');
      return false;
    }

    // Only enforce stricter rules on sign-up, not login
    if (!isLogin) {
      if (formData.password.length < 4) {
        setError('Password must be at least 4 characters long');
        return false;
      }

      const phoneRegex = /^[\d\s\-\+\(\)]+$/;
      if (!phoneRegex.test(formData.phone.trim())) {
        setError('Please enter a valid phone number');
        return false;
      }

      if (!formData.name.trim()) {
        setError('Name is required for registration');
        return false;
      }

      if (formData.name.trim().length < 2) {
        setError('Name must be at least 2 characters long');
        return false;
      }

      if (formData.age < 1 || formData.age > 120) {
        setError('Please enter a valid age (1-120)');
        return false;
      }
    }

    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    
    if (!validateForm()) {
      return;
    }
    
    setLoading(true);
    
    try {
      const endpoint = isLogin ? ENDPOINTS.LOGIN : ENDPOINTS.SIGNUP;
      const payload = isLogin 
        ? { 
            phone: formData.phone.trim(), 
            password: formData.password 
          }
        : {
            ...formData,
            name: formData.name.trim(),
            phone: formData.phone.trim()
          };

      const response = await axios.post(endpoint, payload);
      
      // Clear sensitive data from form
      setFormData(prev => ({
        ...prev,
        password: ''
      }));
      
      await fetchUser();
    } catch (err) {
      console.error('Auth error:', err);
      
      let errorMessage = 'An unexpected error occurred';
      
      if (err.response?.data?.detail) {
        errorMessage = err.response.data.detail;
      } else if (err.code === 'ECONNABORTED') {
        errorMessage = 'Request timeout. Please check your connection and try again.';
      } else if (!err.response) {
        errorMessage = 'Cannot connect to server. Please check if the backend is running.';
      } else if (err.response?.status >= 500) {
        errorMessage = 'Server error. Please try again later.';
      }
      
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    // Clear error when user starts typing
    if (error) setError('');
  };

  return (
    <ErrorBoundary fallbackMessage="The login form encountered an error. Please refresh the page.">
      <div style={{ 
        display: 'flex', 
        minHeight: '100vh', 
        alignItems: 'center', 
        justifyContent: 'center' 
      }} className="animate-fade-in">
        <div className="glass" style={{ width: '400px', padding: '2rem' }}>
          <h2 style={{ 
            textAlign: 'center', 
            marginBottom: '1.5rem', 
            color: 'var(--accent-blue)' 
          }}>
            AP Disaster Management
          </h2>
          <h3 style={{ marginBottom: '1rem' }}>
            {isLogin ? 'Welcome Back' : 'Create Account'}
          </h3>
          
          {error && (
            <div style={{ 
              background: 'rgba(239, 68, 68, 0.2)', 
              border: '1px solid var(--accent-red)', 
              borderRadius: '8px', 
              padding: '0.75rem', 
              marginBottom: '1rem',
              color: 'var(--accent-red)',
              fontSize: '0.9rem'
            }}>
              {error}
            </div>
          )}
          
          <form onSubmit={handleSubmit}>
            {!isLogin && (
              <>
                <input 
                  type="text" 
                  className="input-field" 
                  placeholder="Full Name *" 
                  value={formData.name} 
                  onChange={e => handleInputChange('name', e.target.value)}
                  required 
                  disabled={loading}
                  minLength={2}
                  maxLength={100}
                />
                <select 
                  className="input-field" 
                  value={formData.job} 
                  onChange={e => handleInputChange('job', e.target.value)}
                  disabled={loading}
                >
                  <option value="Citizen">Citizen</option>
                  <option value="Rescue Team">Rescue Team</option>
                </select>
                <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
                  <select 
                    className="input-field" 
                    value={formData.gender} 
                    onChange={e => handleInputChange('gender', e.target.value)}
                    style={{ margin: 0, flex: 1 }}
                    disabled={loading}
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                  <input 
                    type="number" 
                    className="input-field" 
                    placeholder="Age *" 
                    value={formData.age} 
                    onChange={e => handleInputChange('age', parseInt(e.target.value) || 0)}
                    style={{ margin: 0, flex: 1 }}
                    min="1" 
                    max="120"
                    disabled={loading}
                    required
                  />
                </div>
                <label style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '0.5rem', 
                  marginBottom: '1rem',
                  fontSize: '0.9rem',
                  color: 'var(--text-muted)'
                }}>
                  <input
                    type="checkbox"
                    checked={formData.disabled}
                    onChange={e => handleInputChange('disabled', e.target.checked)}
                    disabled={loading}
                  />
                  Person with disability
                </label>
              </>
            )}
            
            <input 
              type="tel" 
              className="input-field" 
              placeholder="Phone Number *" 
              value={formData.phone} 
              onChange={e => handleInputChange('phone', e.target.value)}
              required 
              disabled={loading}
              maxLength={20}
            />
            <input
              type="password"
              className="input-field"
              placeholder={isLogin ? 'Password *' : 'Password (min 4 characters) *'}
              value={formData.password}
              onChange={e => handleInputChange('password', e.target.value)}
              required
              maxLength={100}
              disabled={loading}
            />
            
            <LoadingButton
              type="submit" 
              className="btn-primary" 
              style={{ width: '100%' }}
              loading={loading}
              disabled={loading}
            >
              {isLogin ? 'Login' : 'Sign Up'}
            </LoadingButton>
          </form>
          
          <div style={{ marginTop: '1rem', textAlign: 'center' }}>
            <button 
              className="btn" 
              style={{ background: 'transparent', color: 'var(--text-muted)' }} 
              onClick={() => {
                setIsLogin(!isLogin);
                setError('');
                setFormData(prev => ({ ...prev, password: '' }));
              }}
              disabled={loading}
            >
              {isLogin ? "Don't have an account? Sign up" : "Already have an account? Login"}
            </button>
          </div>
          
          {isLogin && (
            <div style={{
              textAlign: 'center', 
              fontSize: '0.8rem', 
              color: 'var(--text-muted)', 
              marginTop: '1rem',
              padding: '0.5rem',
              border: '1px solid var(--border-color)',
              borderRadius: '4px',
              background: 'rgba(59, 130, 246, 0.1)'
            }}>
              <strong>Demo Accounts:</strong><br/>
              Admin: admin / 1234<br/>
              Or create a new account
            </div>
          )}
        </div>
      </div>
    </ErrorBoundary>
  );
}

export default Login;
