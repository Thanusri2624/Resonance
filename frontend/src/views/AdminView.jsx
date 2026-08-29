import React, { useState, useContext } from 'react';
import axios from 'axios';
import { AppContext } from '../App';
import MapComponent from '../components/Map';
import { useDisasterData } from '../lib/useDisasterData';
import { AlertTriangle, Users, Shield, Activity, Wifi, WifiOff, CheckCircle, XCircle, MapPin } from 'lucide-react';

const API = 'http://localhost:8000/api';

const SCENARIOS = [
  { hazard: 'cyclone',   label: '🌀 Cyclone',   color: '#ef4444' },
  { hazard: 'flood',     label: '🌊 Flood',     color: '#3b82f6' },
  { hazard: 'landslide', label: '⛰️ Landslide', color: '#f97316' },
  { hazard: 'heatwave',  label: '🔥 Heatwave',  color: '#f59e0b' },
];

// All 15 AP zones — matches Map.jsx ZONE_RULES
const ALL_ZONES = [
  { id: 'vizag',        name: 'Visakhapatnam', region: 'Coastal'    },
  { id: 'kakinada',     name: 'Kakinada',       region: 'Coastal'    },
  { id: 'srikakulam',   name: 'Srikakulam',     region: 'Coastal'    },
  { id: 'ongole',       name: 'Ongole',         region: 'Coastal'    },
  { id: 'nellore',      name: 'Nellore',        region: 'Coastal'    },
  { id: 'vijayawada',   name: 'Vijayawada',     region: 'River Basin'},
  { id: 'rajahmundry',  name: 'Rajahmundry',    region: 'River Basin'},
  { id: 'eluru',        name: 'Eluru',          region: 'River Basin'},
  { id: 'guntur',       name: 'Guntur',         region: 'River Basin'},
  { id: 'tirupati',     name: 'Tirupati',       region: 'Eastern Ghats'},
  { id: 'vizianagaram', name: 'Vizianagaram',   region: 'Eastern Ghats'},
  { id: 'chittoor',     name: 'Chittoor',       region: 'Eastern Ghats'},
  { id: 'kurnool',      name: 'Kurnool',        region: 'Rayalaseema'},
  { id: 'anantapur',    name: 'Anantapur',      region: 'Rayalaseema'},
  { id: 'kadapa',       name: 'Kadapa',         region: 'Rayalaseema'},
];

const REGIONS = [...new Set(ALL_ZONES.map(z => z.region))];

function Toast({ msg, type }) {
  if (!msg) return null;
  return (
    <div style={{
      display: 'flex', alignItems: 'flex-start', gap: 8,
      background: type === 'error' ? 'rgba(239,68,68,0.12)' : 'rgba(34,197,94,0.10)',
      border: `1px solid ${type === 'error' ? '#ef4444' : '#22c55e'}`,
      borderRadius: 8, padding: '0.6rem 0.85rem', marginBottom: '0.75rem',
      color: type === 'error' ? '#f87171' : '#86efac', fontSize: 12, lineHeight: 1.5,
    }}>
      {type === 'error' ? <XCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} /> : <CheckCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />}
      <span>{msg}</span>
    </div>
  );
}

function StatCard({ icon, label, value, color }) {
  return (
    <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 9, padding: '0.75rem', display: 'flex', alignItems: 'center', gap: 10 }}>
      <div style={{ color: color || '#94a3b8', flexShrink: 0 }}>{icon}</div>
      <div>
        <div style={{ fontSize: 10, color: '#475569', marginBottom: 1 }}>{label}</div>
        <div style={{ fontSize: 18, fontWeight: 800, color: color || '#e2e8f0' }}>{value}</div>
      </div>
    </div>
  );
}

export default function AdminView() {
  const { user, fetchUser } = useContext(AppContext);
  const data = useDisasterData();
  const [horizon,       setHorizon]       = useState('1hr');
  const [selectedHazard, setSelectedHazard] = useState(null);
  const [selectedZones,  setSelectedZones]  = useState([]);   // [] = all
  const [scenLoading,   setScenLoading]   = useState(false);
  const [dispLoading,   setDispLoading]   = useState(false);
  const [toast,         setToast]         = useState({ msg: '', type: 'ok' });
  const [activeScenario, setActiveScenario] = useState(null);
  const [dispatchResult, setDispatchResult] = useState(null);
  const [regionFilter,  setRegionFilter]  = useState('All');

  const showToast = (msg, type = 'ok') => {
    setToast({ msg, type });
    setTimeout(() => setToast({ msg: '', type: 'ok' }), 6000);
  };

  const needsRescueUsers = data.users.filter(u => u.needs_rescue);
  const rescueTeams      = data.users.filter(u => u.role === 'rescue');
  const assignments      = data.rescue_assignments || [];
  const highRiskCount    = (data.risk_scores || []).filter(r => r.horizon === '1hr' && r.score >= 0.65).length;

  /* Zone toggle */
  const toggleZone = (id) => {
    setSelectedZones(prev =>
      prev.includes(id) ? prev.filter(z => z !== id) : [...prev, id]
    );
  };

  const selectRegion = (region) => {
    const regionZones = ALL_ZONES.filter(z => z.region === region).map(z => z.id);
    const allSelected = regionZones.every(id => selectedZones.includes(id));
    if (allSelected) {
      setSelectedZones(prev => prev.filter(id => !regionZones.includes(id)));
    } else {
      setSelectedZones(prev => [...new Set([...prev, ...regionZones])]);
    }
  };

  /* Trigger scenario */
  const triggerScenario = async () => {
    if (!selectedHazard) { showToast('Select a hazard type first', 'error'); return; }
    setScenLoading(true);
    try {
      const zones = selectedZones.length > 0 ? selectedZones : [];
      const res = await axios.post(`${API}/admin/scenario`, { hazard: selectedHazard, zones }, { withCredentials: true });
      setActiveScenario({ hazard: selectedHazard, zones });
      showToast(res.data.message, 'ok');
      setTimeout(() => data.refreshLive?.(), 2000);
    } catch (e) {
      showToast(e.response?.data?.detail || 'Failed to start scenario', 'error');
    } finally {
      setScenLoading(false);
    }
  };

  const stopScenario = () => {
    setActiveScenario(null);
    setSelectedZones([]);
    setSelectedHazard(null);
    data.refreshLive?.();
  };

  /* Dispatch */
  const dispatchRescue = async () => {
    setDispLoading(true); setDispatchResult(null);
    try {
      const res = await axios.post(`${API}/admin/dispatch`, {}, { withCredentials: true });
      setDispatchResult(res.data);
      showToast(res.data.message, 'ok');
      data.refreshLive?.();
    } catch (e) {
      showToast(e.response?.data?.detail || 'Dispatch failed', 'error');
    } finally { setDispLoading(false); }
  };

  const handleLogout = async () => {
    await axios.post(`${API}/logout`, {}, { withCredentials: true });
    fetchUser();
  };

  const visibleZones = regionFilter === 'All' ? ALL_ZONES : ALL_ZONES.filter(z => z.region === regionFilter);

  return (
    <div style={{ display: 'flex', height: '100vh', flexDirection: 'column', overflow: 'hidden' }}>

      {/* Header */}
      <header className="glass" style={{ margin: '0.75rem', padding: '0.8rem 1.2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 1000, flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <Shield size={18} color="#3b82f6" />
          <h2 style={{ margin: 0, fontSize: '1rem' }}>Admin Command Center</h2>
          {data.wsConnection && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11,
              color: data.wsConnection === 'connected' ? '#22c55e' : '#ef4444' }}>
              {data.wsConnection === 'connected' ? <Wifi size={12} /> : <WifiOff size={12} />}
              {data.wsConnection}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
          <span style={{ fontSize: 12, color: '#64748b' }}>Admin: <b style={{ color: '#94a3b8' }}>{user.name}</b></span>
          <select className="input-field" style={{ margin: 0, width: 'auto', fontSize: 12 }}
            value={horizon} onChange={e => setHorizon(e.target.value)}>
            <option value="1hr">1 Hour</option>
            <option value="12hr">12 Hours</option>
            <option value="24hr">24 Hours</option>
          </select>
          <button className="btn" style={{ border: '1px solid var(--border-color)', fontSize: 12 }} onClick={handleLogout}>Logout</button>
        </div>
      </header>

      <div style={{ display: 'flex', flex: 1, overflow: 'hidden', margin: '0 0.75rem 0.75rem 0.75rem', gap: '0.75rem' }}>

        {/* Sidebar */}
        <div className="glass" style={{ width: 330, display: 'flex', flexDirection: 'column', padding: '0.9rem', overflowY: 'auto', gap: '0.85rem', flexShrink: 0 }}>

          <Toast msg={toast.msg} type={toast.type} />

          {/* Live stats */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
            <StatCard icon={<AlertTriangle size={15} />} label="Need Rescue"    value={needsRescueUsers.length} color={needsRescueUsers.length > 0 ? '#ef4444' : '#22c55e'} />
            <StatCard icon={<Users size={15} />}         label="Rescue Teams"   value={rescueTeams.length}      color="#3b82f6" />
            <StatCard icon={<Activity size={15} />}      label="High Risk Zones" value={highRiskCount}          color={highRiskCount > 0 ? '#f59e0b' : '#22c55e'} />
            <StatCard icon={<Shield size={15} />}        label="Assignments"    value={assignments.length}      color="#a78bfa" />
          </div>

          {/* ── Scenario Simulator ──────────────────────────────── */}
          <div style={{ border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, padding: '0.85rem' }}>
            <div style={{ fontSize: 10, color: '#475569', fontWeight: 700, letterSpacing: '0.5px', marginBottom: 10, textTransform: 'uppercase' }}>
              🛑 Simulate Disaster Scenario
            </div>

            {/* Step 1: Pick hazard */}
            <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6 }}>① Select Hazard Type</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 12 }}>
              {SCENARIOS.map(({ hazard, label, color }) => (
                <button key={hazard} onClick={() => setSelectedHazard(hazard)}
                  style={{
                    background: selectedHazard === hazard ? color + '28' : 'rgba(255,255,255,0.03)',
                    border: `1px solid ${selectedHazard === hazard ? color : 'rgba(255,255,255,0.1)'}`,
                    borderRadius: 7, padding: '7px 6px', cursor: 'pointer', color: 'inherit',
                    fontSize: 12, fontWeight: selectedHazard === hazard ? 700 : 400,
                    color: selectedHazard === hazard ? color : '#94a3b8', transition: 'all 0.15s',
                  }}>
                  {label}
                </button>
              ))}
            </div>

            {/* Step 2: Pick zones */}
            <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>② Select Zones <span style={{ color: '#334155' }}>(none = all)</span></span>
              {selectedZones.length > 0 && (
                <button onClick={() => setSelectedZones([])}
                  style={{ background: 'none', border: 'none', color: '#475569', cursor: 'pointer', fontSize: 10 }}>
                  Clear all
                </button>
              )}
            </div>

            {/* Region filter tabs */}
            <div style={{ display: 'flex', gap: 4, marginBottom: 7, flexWrap: 'wrap' }}>
              {['All', ...REGIONS].map(r => (
                <button key={r} onClick={() => setRegionFilter(r)}
                  style={{
                    fontSize: 10, padding: '2px 7px', borderRadius: 4, cursor: 'pointer', border: 'none',
                    background: regionFilter === r ? 'rgba(59,130,246,0.3)' : 'rgba(255,255,255,0.05)',
                    color: regionFilter === r ? '#93c5fd' : '#475569',
                  }}>
                  {r}
                </button>
              ))}
            </div>

            {/* Zone checkboxes */}
            <div style={{ maxHeight: 160, overflowY: 'auto', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 7, padding: '4px 0', marginBottom: 10 }}>
              {/* Region select-all row */}
              {regionFilter !== 'All' && (
                <div
                  onClick={() => selectRegion(regionFilter)}
                  style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '4px 10px', cursor: 'pointer', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: 11, color: '#3b82f6' }}>
                  <input type="checkbox" readOnly
                    checked={ALL_ZONES.filter(z => z.region === regionFilter).every(z => selectedZones.includes(z.id))}
                    style={{ accentColor: '#3b82f6' }} />
                  Select all {regionFilter}
                </div>
              )}
              {visibleZones.map(zone => (
                <div key={zone.id} onClick={() => toggleZone(zone.id)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 7, padding: '5px 10px',
                    cursor: 'pointer', fontSize: 12,
                    background: selectedZones.includes(zone.id) ? 'rgba(59,130,246,0.08)' : 'transparent',
                    borderLeft: selectedZones.includes(zone.id) ? '2px solid #3b82f6' : '2px solid transparent',
                    transition: 'all 0.1s',
                  }}>
                  <input type="checkbox" readOnly checked={selectedZones.includes(zone.id)}
                    style={{ accentColor: '#3b82f6', flexShrink: 0 }} />
                  <span style={{ color: selectedZones.includes(zone.id) ? '#93c5fd' : '#94a3b8' }}>{zone.name}</span>
                  <span style={{ fontSize: 9, color: '#334155', marginLeft: 'auto' }}>{zone.region}</span>
                </div>
              ))}
            </div>

            {/* Zone summary */}
            <div style={{ fontSize: 11, color: '#475569', marginBottom: 10 }}>
              <MapPin size={10} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              {selectedZones.length === 0
                ? 'All 15 AP zones will be affected'
                : `${selectedZones.length} zone(s) selected: ${selectedZones.map(id => ALL_ZONES.find(z => z.id === id)?.name || id).join(', ')}`}
            </div>

            {/* Trigger button */}
            {!activeScenario ? (
              <button onClick={triggerScenario} disabled={scenLoading || !selectedHazard}
                style={{
                  width: '100%', padding: '9px', borderRadius: 8, border: 'none',
                  background: selectedHazard ? (SCENARIOS.find(s => s.hazard === selectedHazard)?.color + 'cc') : 'rgba(255,255,255,0.06)',
                  color: selectedHazard ? 'white' : '#334155', fontWeight: 700, fontSize: 13,
                  cursor: selectedHazard ? 'pointer' : 'not-allowed', opacity: scenLoading ? 0.7 : 1,
                  transition: 'all 0.2s',
                }}>
                {scenLoading ? '⏳ Starting…' : `▶ Launch ${selectedHazard ? SCENARIOS.find(s => s.hazard === selectedHazard)?.label : 'Scenario'}`}
              </button>
            ) : (
              <div>
                <div style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: 7, padding: '7px 10px', marginBottom: 8, fontSize: 12 }}>
                  <div style={{ fontWeight: 700, color: '#86efac', marginBottom: 3 }}>
                    ● ACTIVE: {SCENARIOS.find(s => s.hazard === activeScenario.hazard)?.label}
                  </div>
                  <div style={{ color: '#475569', fontSize: 11 }}>
                    {activeScenario.zones.length === 0 ? 'All zones' : activeScenario.zones.map(id => ALL_ZONES.find(z => z.id === id)?.name).join(', ')}
                  </div>
                </div>
                <button onClick={stopScenario}
                  style={{ width: '100%', padding: '7px', borderRadius: 7, border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.1)', color: '#f87171', cursor: 'pointer', fontSize: 12 }}>
                  ✕ Stop Scenario
                </button>
              </div>
            )}
          </div>

          {/* ── Emergency Dispatch ───────────────────────────────── */}
          <div style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 10, padding: '0.85rem' }}>
            <div style={{ fontWeight: 700, color: '#f87171', fontSize: 12, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertTriangle size={13} /> Emergency Dispatch
            </div>
            {needsRescueUsers.length === 0 ? (
              <div style={{ fontSize: 12, color: '#475569', marginBottom: 8 }}>✓ No citizens need rescue</div>
            ) : (
              <div style={{ marginBottom: 8 }}>
                {needsRescueUsers.map(u => (
                  <div key={u.id} style={{ fontSize: 12, padding: '3px 8px', background: 'rgba(239,68,68,0.1)', borderRadius: 5, marginBottom: 4, color: '#fca5a5' }}>
                    ⚠️ {u.name}
                  </div>
                ))}
              </div>
            )}
            <button className="btn btn-primary" style={{ width: '100%', fontSize: 12, opacity: dispLoading ? 0.7 : 1 }}
              onClick={dispatchRescue} disabled={dispLoading}>
              {dispLoading ? 'Dispatching…' : '🚁 Dispatch Rescue Teams'}
            </button>
            {dispatchResult && (
              <div style={{ marginTop: 7, fontSize: 11, color: '#86efac' }}>
                ✓ {dispatchResult.assigned} assigned · {dispatchResult.rescue_teams_available} teams ready
              </div>
            )}
          </div>

          {/* Active assignments */}
          {assignments.length > 0 && (
            <div>
              <div style={{ fontSize: 10, color: '#475569', fontWeight: 700, letterSpacing: '0.5px', marginBottom: 7, textTransform: 'uppercase' }}>Active Assignments</div>
              {assignments.map((a, i) => {
                const rescuer = data.users.find(u => u.id === a.rescue_user_id);
                const citizen = data.users.find(u => u.id === a.citizen_user_id);
                return (
                  <div key={a.id || i} style={{ background: 'rgba(167,139,250,0.07)', border: '1px solid rgba(167,139,250,0.18)', borderRadius: 7, padding: '6px 9px', marginBottom: 5, fontSize: 12 }}>
                    <div style={{ color: '#c4b5fd', fontWeight: 600 }}>🚁 {rescuer?.name || `Team #${a.rescue_user_id}`}</div>
                    <div style={{ color: '#94a3b8' }}>→ {citizen?.name || `Citizen #${a.citizen_user_id}`}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Map */}
        <div style={{ flex: 1, borderRadius: 14, overflow: 'hidden', position: 'relative' }}>
          <MapComponent
            users={data.users}
            shelters={data.shelters}
            riskScores={data.risk_scores}
            edges={data.edges}
            nodes={data.nodes}
            currentUser={user}
            loading={data.loading}
            horizon={horizon}
          />
        </div>
      </div>
    </div>
  );
}
