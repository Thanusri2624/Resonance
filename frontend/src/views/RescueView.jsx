import React, { useState, useContext } from 'react';
import axios from 'axios';
import { AppContext } from '../App';
import MapComponent from '../components/Map';
import { useDisasterData } from '../lib/useDisasterData';

function RescueView() {
  const { user, fetchUser } = useContext(AppContext);
  const data = useDisasterData();
  const [horizon, setHorizon] = useState('1hr');

  const filteredRisks = data.risk_scores.filter(r => r.horizon === horizon);

  const handleLogout = async () => {
    await axios.post('http://localhost:8000/api/logout');
    fetchUser();
  };

  const myAssignments = data.rescue_assignments.filter(a => a.rescue_user_id === user.id && a.status === 'assigned');
  
  return (
    <div style={{ display: 'flex', height: '100vh', flexDirection: 'column' }}>
      <header className="glass" style={{ margin: '1rem', padding: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 1000, position: 'relative' }}>
        <h2 style={{margin: 0}}>Rescue Team Portal</h2>
        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
          <span>Welcome, {user.name}</span>
          <select className="input-field" style={{ margin: 0, width: 'auto' }} value={horizon} onChange={e => setHorizon(e.target.value)}>
            <option value="1hr">1 Hour Forecast</option>
            <option value="12hr">12 Hour Forecast</option>
            <option value="24hr">24 Hour Forecast</option>
          </select>
          <button className="btn" style={{ border: '1px solid var(--border-color)' }} onClick={handleLogout}>Logout</button>
        </div>
      </header>
      
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden', margin: '0 1rem 1rem 1rem', gap: '1rem' }}>
        {/* Left Sidebar */}
        <div className="glass" style={{ width: '350px', padding: '1.5rem', display: 'flex', flexDirection: 'column', overflowY: 'auto', zIndex: 1000 }}>
          <h3 style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem', marginBottom: '1rem' }}>Active Assignments</h3>
          
          {myAssignments.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>No active assignments currently. Standby for dispatch.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {myAssignments.map(a => {
                const c = data.users.find(u => u.id === a.citizen_user_id);
                if (!c) return null;
                return (
                  <div key={a.id} style={{ background: 'rgba(255,255,255,0.05)', padding: '1rem', borderRadius: '8px' }}>
                    <strong>{c.name}</strong><br/>
                    <small>Phone: {c.phone}</small><br/>
                    <small>Status: En Route to Citizen</small>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Map */}
        <div style={{ flex: 1, borderRadius: '16px', overflow: 'hidden', position: 'relative' }}>
          <MapComponent 
            users={data.users} 
            hospitals={data.hospitals} 
            shelters={data.shelters}
            riskScores={filteredRisks}
            edges={data.edges}
            nodes={data.nodes}
            currentUser={user}
          />
        </div>
      </div>
    </div>
  );
}

export default RescueView;
