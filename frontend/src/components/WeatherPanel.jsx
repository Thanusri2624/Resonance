import React, { useState, useEffect, useCallback } from 'react';
import { Activity, MapPin, Navigation, RefreshCw, Thermometer, Droplets, Wind, Gauge } from 'lucide-react';
import axios from 'axios';
import { API_CONFIG } from '../config/api';

/* ── Same zone rules as Map.jsx ─────────────────────────────────────── */
const ZONE_RULES = [
  { id: 'vizag',        lat: 17.6868, lng: 83.2185, hazard: 'cyclone',   name: 'Visakhapatnam'  },
  { id: 'kakinada',     lat: 16.9891, lng: 82.2475, hazard: 'cyclone',   name: 'Kakinada'       },
  { id: 'srikakulam',   lat: 18.2949, lng: 83.8938, hazard: 'cyclone',   name: 'Srikakulam'     },
  { id: 'ongole',       lat: 15.5057, lng: 80.0499, hazard: 'cyclone',   name: 'Ongole'         },
  { id: 'nellore',      lat: 14.4426, lng: 79.9865, hazard: 'cyclone',   name: 'Nellore'        },
  { id: 'vijayawada',   lat: 16.5062, lng: 80.6480, hazard: 'flood',     name: 'Vijayawada'     },
  { id: 'rajahmundry',  lat: 17.0005, lng: 81.8040, hazard: 'flood',     name: 'Rajahmundry'    },
  { id: 'eluru',        lat: 16.7107, lng: 81.1031, hazard: 'flood',     name: 'Eluru'          },
  { id: 'guntur',       lat: 16.3067, lng: 80.4365, hazard: 'flood',     name: 'Guntur'         },
  { id: 'tirupati',     lat: 13.6288, lng: 79.4192, hazard: 'landslide', name: 'Tirupati'       },
  { id: 'vizianagaram', lat: 18.1067, lng: 83.3956, hazard: 'landslide', name: 'Vizianagaram'   },
  { id: 'chittoor',     lat: 13.2172, lng: 79.1003, hazard: 'landslide', name: 'Chittoor'       },
  { id: 'kurnool',      lat: 15.8281, lng: 78.0373, hazard: 'heatwave',  name: 'Kurnool'        },
  { id: 'anantapur',    lat: 14.6819, lng: 77.6006, hazard: 'heatwave',  name: 'Anantapur'      },
  { id: 'kadapa',       lat: 14.4673, lng: 78.8242, hazard: 'heatwave',  name: 'Kadapa'         },
];

const HAZARD_CFG = {
  cyclone:   { color: '#ef4444', emoji: '🌀', label: 'Cyclone'   },
  flood:     { color: '#3b82f6', emoji: '🌊', label: 'Flood'     },
  landslide: { color: '#f97316', emoji: '⛰️',  label: 'Landslide' },
  heatwave:  { color: '#f59e0b', emoji: '🔥', label: 'Heatwave'  },
};

function distKm(lat1, lng1, lat2, lng2) {
  const R = 6371, dLat = (lat2 - lat1) * Math.PI / 180, dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.asin(Math.sqrt(a));
}

function nearestZone(lat, lng) {
  let best = null, bestDist = Infinity;
  ZONE_RULES.forEach((z) => {
    const d = distKm(lat, lng, z.lat, z.lng);
    if (d < bestDist) { bestDist = d; best = z; }
  });
  return { zone: best, distKm: Math.round(bestDist) };
}

function levelLabel(s) { return s >= 0.65 ? 'HIGH' : s >= 0.35 ? 'MEDIUM' : 'LOW'; }
function levelColor(l) { return l === 'HIGH' ? '#ef4444' : l === 'MEDIUM' ? '#f59e0b' : '#22c55e'; }

/* ── Component ───────────────────────────────────────────────────────── */
export default function WeatherPanel({ riskScores = [], horizon = '1hr', onHorizonChange }) {
  const [gpsState, setGpsState] = useState('idle');
  const [coords,   setCoords]   = useState(null);
  const [weather,  setWeather]  = useState(null);
  const [gpsError, setGpsError] = useState(null);

  const nearest    = coords ? nearestZone(coords.lat, coords.lng) : null;
  const zone       = nearest?.zone;
  const primaryCfg = zone ? HAZARD_CFG[zone.hazard] : null;

  /* Primary hazard score from shared riskScores */
  const primaryScore = (() => {
    if (!zone) return null;
    const records = riskScores.filter(r => r.zone_id === zone.id && r.hazard === zone.hazard && r.horizon === horizon);
    if (!records.length) return null;
    return Math.max(...records.map(r => r.score));
  })();

  /* Fetch current weather for nearest city */
  const fetchWeather = useCallback(async (zoneId) => {
    try {
      const res = await axios.get(`${API_CONFIG.BASE_URL}/api/weather/${zoneId}`, { withCredentials: true });
      setWeather(res.data);
    } catch { setWeather(null); }
  }, []);

  /* GPS request */
  const requestGPS = useCallback(() => {
    if (!navigator.geolocation) { setGpsState('denied'); setGpsError('Geolocation not supported.'); return; }
    setGpsState('requesting'); setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setGpsState('ok'); },
      ()    => { setGpsState('denied'); setGpsError('Location denied. Tap "My GPS" to try again.'); },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  useEffect(() => { requestGPS(); }, []);
  useEffect(() => { if (zone?.id) fetchWeather(zone.id); }, [zone?.id, fetchWeather]);

  const pct   = primaryScore != null ? Math.round(primaryScore * 100) : null;
  const level = primaryScore != null ? levelLabel(primaryScore) : null;
  const col   = level ? levelColor(level) : '#334155';

  return (
    <div className="glass" style={{ padding: '1.1rem' }}>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem' }}>
        <h3 style={{ margin: 0, fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <Activity size={16} /> Weather &amp; Risk
        </h3>
        <div style={{ display: 'flex', gap: 6 }}>
          {zone && (
            <button onClick={() => fetchWeather(zone.id)} title="Refresh"
              style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 6, padding: '4px 7px', cursor: 'pointer', color: 'inherit' }}>
              <RefreshCw size={12} />
            </button>
          )}
          <button onClick={requestGPS} disabled={gpsState === 'requesting'}
            style={{ background: 'rgba(59,130,246,0.15)', border: '1px solid rgba(59,130,246,0.35)', borderRadius: 6, padding: '4px 9px', cursor: 'pointer', color: '#93c5fd', display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600 }}>
            <Navigation size={11} />
            {gpsState === 'requesting' ? 'Locating…' : 'My GPS'}
          </button>
        </div>
      </div>

      {/* Horizon tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: '0.85rem' }}>
        {['1hr', '12hr', '24hr'].map(h => (
          <button key={h} onClick={() => onHorizonChange?.(h)}
            style={{
              flex: 1, padding: '5px 0', borderRadius: 6, fontSize: 11, fontWeight: 600,
              cursor: 'pointer', border: 'none',
              background: horizon === h ? 'rgba(59,130,246,0.35)' : 'rgba(255,255,255,0.05)',
              color: horizon === h ? '#93c5fd' : '#475569', transition: 'all 0.2s',
            }}>
            {h}
          </button>
        ))}
      </div>

      {/* GPS error */}
      {gpsError && (
        <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 7, padding: '0.6rem 0.75rem', fontSize: 12, color: '#f87171', marginBottom: '0.75rem' }}>
          {gpsError}
        </div>
      )}

      {/* Requesting state */}
      {gpsState === 'requesting' && (
        <div style={{ color: '#475569', fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, padding: '0.5rem 0' }}>
          <Navigation size={12} /> Getting your location…
        </div>
      )}

      {/* Location tag */}
      {coords && zone && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, background: 'rgba(34,197,94,0.07)', border: '1px solid rgba(34,197,94,0.18)', borderRadius: 6, padding: '5px 9px', marginBottom: '0.85rem', fontSize: 11 }}>
          <MapPin size={11} color="#86efac" />
          <span style={{ color: '#86efac', fontVariantNumeric: 'tabular-nums' }}>
            {coords.lat.toFixed(4)}°N, {coords.lng.toFixed(4)}°E
          </span>
          <span style={{ color: '#334155', marginLeft: 3 }}>
            · <b style={{ color: '#64748b' }}>{zone.name}</b> ({nearest.distKm} km)
          </span>
        </div>
      )}

      {/* ── Weather conditions ──────────────────────────────────────── */}
      {weather && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.85rem' }}>
          {[
            { icon: <Thermometer size={14} color="#ef4444" />, label: 'Temperature', val: `${weather.temperature}°C`    },
            { icon: <Wind        size={14} color="#22c55e" />, label: 'Wind Speed',  val: `${weather.wind_speed} km/h`  },
            { icon: <Droplets   size={14} color="#3b82f6" />, label: 'Humidity',    val: `${weather.humidity}%`        },
            { icon: <Gauge      size={14} color="#94a3b8" />, label: 'Pressure',    val: `${weather.pressure} hPa`     },
          ].map(({ icon, label, val }) => (
            <div key={label} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 8, padding: '8px 10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 3 }}>
                {icon}
                <span style={{ fontSize: 10, color: '#475569' }}>{label}</span>
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#e2e8f0' }}>{val}</div>
            </div>
          ))}
        </div>
      )}

      {/* ── Primary risk ────────────────────────────────────────────── */}
      {zone && primaryCfg && (
        <div>
          <div style={{ fontSize: 10, color: '#475569', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Primary Hazard Risk · {horizon}
          </div>
          <div style={{
            background: primaryCfg.color + '12',
            border: `1px solid ${primaryCfg.color}40`,
            borderRadius: 10, padding: '12px 14px',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 15, fontWeight: 700, color: primaryCfg.color }}>
                <span>{primaryCfg.emoji}</span>
                <span>{primaryCfg.label}</span>
              </div>
              {pct != null && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 20, fontWeight: 800, color: col }}>{pct}%</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: col, background: col + '20', border: `1px solid ${col}40`, borderRadius: 5, padding: '2px 7px' }}>
                    {level}
                  </span>
                </div>
              )}
            </div>

            {/* Score bar */}
            {pct != null && (
              <div style={{ height: 7, background: 'rgba(255,255,255,0.08)', borderRadius: 4, overflow: 'hidden' }}>
                <div style={{ width: pct + '%', height: '100%', background: col, borderRadius: 4, transition: 'width 0.6s ease' }} />
              </div>
            )}
            {pct == null && (
              <div style={{ fontSize: 12, color: '#334155' }}>No data for {horizon}</div>
            )}
          </div>
        </div>
      )}

      {/* Idle state */}
      {gpsState === 'idle' && (
        <div style={{ textAlign: 'center', color: '#334155', fontSize: 12, padding: '1rem 0' }}>
          Tap <b style={{ color: '#93c5fd' }}>My GPS</b> to load your location risk
        </div>
      )}
    </div>
  );
}