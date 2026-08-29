import React, { useState, useContext } from 'react';
import axios from 'axios';
import { AppContext } from '../App';
import MapComponent from '../components/Map';
import WeatherPanel from '../components/WeatherPanel';
import ErrorBoundary from '../components/ErrorBoundary';
import { LoadingButton } from '../components/Loading';
import { useDisasterData } from '../lib/useDisasterData';
import { ENDPOINTS } from '../config/api';
import { AlertTriangle, Wifi, WifiOff, Navigation, MapPin, Clock, CheckCircle } from 'lucide-react';

/* Haversine distance in km */
function distKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.asin(Math.sqrt(a));
}

/* Live Rescue Tracker Card */
function RescueTracker({ rescuer, citizen }) {
  if (!rescuer || !citizen) return null;

  const hasRescuerLoc = typeof rescuer.location_lat === 'number' && typeof rescuer.location_lng === 'number';
  const hasCitizenLoc = typeof citizen.location_lat === 'number' && typeof citizen.location_lng === 'number';

  const dist = (hasRescuerLoc && hasCitizenLoc)
    ? distKm(rescuer.location_lat, rescuer.location_lng, citizen.location_lat, citizen.location_lng)
    : null;

  // ETA: assume ~60 km/h travel speed in simulation
  const etaMin = dist != null ? Math.max(1, Math.round((dist / 60) * 60)) : null;

  const statusColor = dist != null && dist < 1 ? '#22c55e' : '#f59e0b';
  const arrived = dist != null && dist < 1;

  return (
    <div style={{
      background: 'rgba(34,197,94,0.06)',
      border: '1px solid rgba(34,197,94,0.3)',
      borderRadius: 12,
      padding: '1rem',
      marginBottom: '1rem',
    }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <div style={{
          width: 10, height: 10, borderRadius: '50%',
          background: arrived ? '#22c55e' : '#f59e0b',
          boxShadow: `0 0 8px ${arrived ? '#22c55e' : '#f59e0b'}`,
          animation: arrived ? 'none' : 'pulse 1.5s infinite',
          flexShrink: 0,
        }} />
        <span style={{ fontWeight: 700, fontSize: 13, color: '#86efac' }}>
          {arrived ? '✅ Rescue Team Arrived!' : '🚁 Rescue Team En Route'}
        </span>
      </div>

      {/* Rescue team details */}
      <div style={{
        background: 'rgba(0,0,0,0.2)', borderRadius: 8,
        padding: '0.65rem 0.85rem', marginBottom: 10,
      }}>
        <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 4 }}>Assigned Team</div>
        <div style={{ fontWeight: 700, fontSize: 14, color: '#e2e8f0', marginBottom: 2 }}>
          {rescuer.name}
        </div>
        {hasRescuerLoc && (
          <div style={{ fontSize: 11, color: '#475569', display: 'flex', alignItems: 'center', gap: 4 }}>
            <MapPin size={10} />
            Live GPS: {rescuer.location_lat.toFixed(4)}°N, {rescuer.location_lng.toFixed(4)}°E
          </div>
        )}
      </div>

      {/* Distance + ETA */}
      {dist != null && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
          <div style={{
            background: 'rgba(255,255,255,0.04)', borderRadius: 8,
            padding: '8px 10px', textAlign: 'center',
          }}>
            <div style={{ fontSize: 10, color: '#475569', marginBottom: 2 }}>
              <Navigation size={10} style={{ verticalAlign: 'middle', marginRight: 3 }} />
              Distance
            </div>
            <div style={{ fontSize: 18, fontWeight: 800, color: statusColor }}>
              {arrived ? '< 1' : dist.toFixed(1)}
            </div>
            <div style={{ fontSize: 10, color: '#475569' }}>km away</div>
          </div>
          <div style={{
            background: 'rgba(255,255,255,0.04)', borderRadius: 8,
            padding: '8px 10px', textAlign: 'center',
          }}>
            <div style={{ fontSize: 10, color: '#475569', marginBottom: 2 }}>
              <Clock size={10} style={{ verticalAlign: 'middle', marginRight: 3 }} />
              ETA
            </div>
            <div style={{ fontSize: 18, fontWeight: 800, color: arrived ? '#22c55e' : '#f59e0b' }}>
              {arrived ? '✓' : etaMin}
            </div>
            <div style={{ fontSize: 10, color: '#475569' }}>{arrived ? 'Arrived' : 'minutes'}</div>
          </div>
        </div>
      )}

      {/* Progress bar */}
      {dist != null && !arrived && (
        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 10, color: '#475569', marginBottom: 4 }}>Team approaching…</div>
          <div style={{ height: 5, background: 'rgba(255,255,255,0.08)', borderRadius: 3, overflow: 'hidden' }}>
            <div style={{
              width: `${Math.min(100, Math.max(5, 100 - (dist / 70) * 100))}%`,
              height: '100%', background: '#22c55e', borderRadius: 3,
              transition: 'width 1s ease',
            }} />
          </div>
        </div>
      )}

      {/* Your location */}
      {hasCitizenLoc && (
        <div style={{ fontSize: 11, color: '#334155', display: 'flex', alignItems: 'center', gap: 4 }}>
          <MapPin size={10} color="#3b82f6" />
          Your location: {citizen.location_lat.toFixed(4)}°N, {citizen.location_lng.toFixed(4)}°E
        </div>
      )}

      <div style={{ fontSize: 10, color: '#1e3a5f', marginTop: 6 }}>
        Updates every 10 seconds via live GPS
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50%       { opacity: 0.6; transform: scale(1.3); }
        }
      `}</style>
    </div>
  );
}

function CitizenView() {
  const { user, fetchUser } = useContext(AppContext);
  const data = useDisasterData();
  const [horizon, setHorizon] = useState('1hr');
  const [showWeather, setShowWeather] = useState(true);
  const [rescueLoading, setRescueLoading] = useState(false);

  const handleRescueToggle = async () => {
    setRescueLoading(true);
    try {
      await axios.post(ENDPOINTS.CITIZEN_RESCUE);
      await fetchUser();
      await data.refreshLive();
    } catch (e) {
      console.error('Rescue toggle error:', e);
      alert(`Error: ${e.response?.data?.detail || e.message || 'Failed to toggle rescue status'}`);
    } finally {
      setRescueLoading(false);
    }
  };

  const handleLogout = async () => {
    try { await axios.post(ENDPOINTS.LOGOUT); } catch {}
    fetchUser();
  };

  /* Find my rescue assignment + the assigned rescuer */
  const myAssignment = data.rescue_assignments.find(
    a => a.citizen_user_id === user.id && (a.status === 'assigned' || a.status === 'collected')
  );
  const rescuer = myAssignment
    ? data.users.find(u => u.id === myAssignment.rescue_user_id)
    : null;

  /* Find ME in the live users list for up-to-date GPS */
  const myLiveData = data.users.find(u => u.id === user.id) || user;

  return (
    <ErrorBoundary fallbackMessage="The citizen portal encountered an error. Please refresh the page.">
      <div style={{ display: 'flex', height: '100vh', flexDirection: 'column' }}>

        {/* Header */}
        <header className="glass" style={{
          margin: '1rem', padding: '1rem',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          zIndex: 1000, position: 'relative',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <h2 style={{ margin: 0 }}>Citizen Portal</h2>
            {data.wsConnection && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: '0.25rem',
                fontSize: '0.8rem',
                color: data.wsConnection === 'connected' ? 'var(--accent-green)' : 'var(--accent-red)',
              }}>
                {data.wsConnection === 'connected' ? <Wifi size={16} /> : <WifiOff size={16} />}
                {data.wsConnection}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.9rem' }}>Welcome, {user.name}</span>
            <select className="input-field" style={{ margin: 0, width: 'auto' }}
              value={horizon} onChange={e => setHorizon(e.target.value)}>
              <option value="1hr">1 Hour Forecast</option>
              <option value="12hr">12 Hour Forecast</option>
              <option value="24hr">24 Hour Forecast</option>
            </select>
            <button className="btn" style={{ border: '1px solid var(--border-color)' }}
              onClick={() => setShowWeather(!showWeather)}>
              {showWeather ? 'Hide Panel' : 'Show Panel'}
            </button>
            <LoadingButton
              className={user.needs_rescue ? 'btn-danger' : 'btn-warning'}
              onClick={handleRescueToggle}
              loading={rescueLoading}
              disabled={rescueLoading}
            >
              {user.needs_rescue ? '✕ Cancel Rescue' : '🆘 Need Rescue?'}
            </LoadingButton>
            <button className="btn" style={{ border: '1px solid var(--border-color)' }} onClick={handleLogout}>
              Logout
            </button>
          </div>
        </header>

        {/* Error banner */}
        {data.error && (
          <div className="glass" style={{
            margin: '0 1rem 1rem 1rem', padding: '1rem',
            background: 'rgba(239, 68, 68, 0.1)', border: '1px solid var(--accent-red)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
              <AlertTriangle size={16} color="var(--accent-red)" />
              <strong>Connection Issue</strong>
            </div>
            <div style={{ fontSize: '0.9rem', marginBottom: '1rem', color: 'var(--text-muted)' }}>
              {data.error}
            </div>
            <button className="btn btn-primary" onClick={data.retryConnection} disabled={data.loading}>
              Retry Connection
            </button>
          </div>
        )}

        {/* Main layout */}
        <div style={{
          display: 'flex', flex: 1, gap: '1rem',
          margin: '0 1rem 1rem 1rem', minHeight: 0,
        }}>

          {/* Map */}
          <div style={{
            flex: showWeather ? 2 : 1,
            position: 'relative', borderRadius: '16px',
            overflow: 'hidden', minHeight: 0,
          }}>
            <MapComponent
              users={data.users}
              shelters={data.shelters}
              riskScores={data.risk_scores}
              edges={data.edges}
              nodes={data.nodes}
              currentUser={user}
              loading={data.loading}
              horizon={horizon}
              emergencyActive={data.emergency_active || false}
            />
          </div>

          {/* Right panel */}
          {showWeather && (
            <div style={{
              flex: 1, minWidth: '300px', maxWidth: '400px',
              display: 'flex', flexDirection: 'column',
              gap: '0', overflowY: 'auto',
            }}>

              {/* Live rescue tracker — shown when rescue is active */}
              {myAssignment && (
                <RescueTracker rescuer={rescuer} citizen={myLiveData} />
              )}

              {/* Rescue pending notice — SOS sent but not yet dispatched */}
              {user.needs_rescue && !myAssignment && (
                <div style={{
                  background: 'rgba(239,68,68,0.1)',
                  border: '1px solid rgba(239,68,68,0.35)',
                  borderRadius: 12, padding: '1rem', marginBottom: '1rem',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <div style={{
                      width: 9, height: 9, borderRadius: '50%',
                      background: '#ef4444',
                      boxShadow: '0 0 8px #ef4444',
                      animation: 'pulse 1.5s infinite',
                    }} />
                    <span style={{ fontWeight: 700, color: '#f87171', fontSize: 13 }}>
                      SOS Sent — Awaiting Dispatch
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>
                    Your rescue request is active. An admin will assign a team shortly.
                    This panel will update automatically when a team is dispatched.
                  </div>
                </div>
              )}

              {/* Weather + Risk panel */}
              <ErrorBoundary fallbackMessage="Weather panel encountered an error.">
                <WeatherPanel
                  riskScores={data.risk_scores}
                  nodes={data.nodes}
                  horizon={horizon}
                  onHorizonChange={setHorizon}
                />
              </ErrorBoundary>
            </div>
          )}
        </div>
      </div>
    </ErrorBoundary>
  );
}

export default CitizenView;
