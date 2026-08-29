import React, { useEffect, useRef } from "react";
import { MapContainer, TileLayer, Circle, Marker, Popup, Polyline, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import ErrorBoundary from "./ErrorBoundary";

/* ── Fix Leaflet default icons ──────────────────────────────────────── */
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
  iconUrl:       "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
  shadowUrl:     "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
});

const makeIcon = (color) => new L.Icon({
  iconUrl:   "https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-" + color + ".png",
  shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
  iconSize: [25, 41], iconAnchor: [12, 41], popupAnchor: [1, -34], shadowSize: [41, 41],
});

const ICONS = {
  shelter: makeIcon("green"),
  rescue:  makeIcon("gold"),
  user:    makeIcon("blue"),
};

/* ── Hazard colours & labels ────────────────────────────────────────── */
const HAZARD = {
  cyclone:   { color: "#ef4444", emoji: "🌀", label: "Cyclone"   },
  flood:     { color: "#3b82f6", emoji: "🌊", label: "Flood"     },
  landslide: { color: "#f97316", emoji: "⛰️",  label: "Landslide" },
  heatwave:  { color: "#f59e0b", emoji: "🔥", label: "Heatwave"  },
};

/* ── RULE-BASED ZONE DEFINITIONS ────────────────────────────────────────
   - `hazard`  : colour/type fixed by geography (never changes)
   - `baseRisk`: fallback score (0-1) if backend has no data for this zone
   Zone scores are OVERRIDDEN at runtime by backend riskScores per horizon.
   ───────────────────────────────────────────────────────────────────── */
const ZONE_RULES = [
  // Coastal — Cyclone
  { id: "vizag",        lat: 17.6868, lng: 83.2185, hazard: "cyclone",   baseRisk: 0.65, name: "Visakhapatnam",  reason: "Coastal city on Bay of Bengal — direct cyclone track" },
  { id: "kakinada",     lat: 16.9891, lng: 82.2475, hazard: "cyclone",   baseRisk: 0.70, name: "Kakinada",       reason: "Coastal port city — frequent cyclone landfall zone" },
  { id: "srikakulam",   lat: 18.2949, lng: 83.8938, hazard: "cyclone",   baseRisk: 0.75, name: "Srikakulam",     reason: "Northernmost coastal district — high cyclone exposure" },
  { id: "ongole",       lat: 15.5057, lng: 80.0499, hazard: "cyclone",   baseRisk: 0.60, name: "Ongole",         reason: "Coastal exposure — moderate cyclone risk" },
  { id: "nellore",      lat: 14.4426, lng: 79.9865, hazard: "cyclone",   baseRisk: 0.55, name: "Nellore",        reason: "Coastal & river-delta — cyclone + flood dual risk" },
  // River Basin / Delta — Flood
  { id: "vijayawada",   lat: 16.5062, lng: 80.6480, hazard: "flood",     baseRisk: 0.70, name: "Vijayawada",     reason: "Krishna river delta — major flood plain" },
  { id: "rajahmundry",  lat: 17.0005, lng: 81.8040, hazard: "flood",     baseRisk: 0.75, name: "Rajahmundry",    reason: "Godavari river delta — historically flood-prone" },
  { id: "eluru",        lat: 16.7107, lng: 81.1031, hazard: "flood",     baseRisk: 0.65, name: "Eluru",          reason: "Between Krishna & Godavari deltaic zones" },
  { id: "guntur",       lat: 16.3067, lng: 80.4365, hazard: "flood",     baseRisk: 0.60, name: "Guntur",         reason: "Krishna basin — moderate flood risk" },
  // Eastern Ghats / Hills — Landslide
  { id: "tirupati",     lat: 13.6288, lng: 79.4192, hazard: "landslide", baseRisk: 0.70, name: "Tirupati",       reason: "Tirumala Hills — steep slopes, monsoon-triggered slides" },
  { id: "vizianagaram", lat: 18.1067, lng: 83.3956, hazard: "landslide", baseRisk: 0.60, name: "Vizianagaram",   reason: "Eastern Ghats foothills — seasonal landslide risk" },
  { id: "chittoor",     lat: 13.2172, lng: 79.1003, hazard: "landslide", baseRisk: 0.65, name: "Chittoor",       reason: "Nagari Hills — hilly Rayalaseema terrain" },
  // Semi-arid Inland (Rayalaseema) — Heatwave
  { id: "kurnool",      lat: 15.8281, lng: 78.0373, hazard: "heatwave",  baseRisk: 0.75, name: "Kurnool",        reason: "Semi-arid Rayalaseema — summer temps exceed 45°C" },
  { id: "anantapur",    lat: 14.6819, lng: 77.6006, hazard: "heatwave",  baseRisk: 0.80, name: "Anantapur",      reason: "Driest district in AP — extreme heat events" },
  { id: "kadapa",       lat: 14.4673, lng: 78.8242, hazard: "heatwave",  baseRisk: 0.70, name: "Kadapa",         reason: "Inland Rayalaseema — hills trap heat, very high temps" },
];

/* ── Score → visual radius + opacity ───────────────────────────────── */
function scoreToVisuals(score) {
  const s = Math.max(0.05, Math.min(1, score));
  return {
    radius:      10000 + 22000 * s,           // 10 km – 32 km
    fillOpacity: 0.12 + 0.40 * s,             // 0.12 – 0.52
  };
}

/* ── Score → risk level label ───────────────────────────────────────── */
function riskLevel(score) {
  if (score >= 0.65) return "HIGH ⚠️";
  if (score >= 0.35) return "MEDIUM";
  return "LOW";
}

/* ── Build score lookup from backend riskScores ─────────────────────── */
// Returns { zoneId: { hazard: score } } for a given horizon
function buildScoreLookup(riskScores, horizon) {
  const lookup = {};  // { "vizag": { "cyclone": 0.78, "flood": 0.45, ... } }
  riskScores.forEach((r) => {
    if (!r || r.horizon !== horizon) return;
    if (!lookup[r.zone_id]) lookup[r.zone_id] = {};
    const existing = lookup[r.zone_id][r.hazard];
    // Keep the highest score if multiple records exist
    if (existing == null || r.score > existing) {
      lookup[r.zone_id][r.hazard] = r.score;
    }
  });
  return lookup;
}

/* ── Set initial map view ───────────────────────────────────────────── */
function FitRegion() {
  const map = useMap();
  useEffect(() => { map.setView([15.9, 80.5], 7); }, [map]);
  return null;
}

/* ── Main MapComponent ──────────────────────────────────────────────── */
export default function MapComponent({
  users      = [],
  shelters   = [],
  edges      = [],
  nodes      = [],
  riskScores = [],
  currentUser,
  routePath  = [],
  loading    = false,
  onMapReady,
  horizon    = "1hr",
}) {
  const mapRef = useRef(null);
  useEffect(() => { if (onMapReady && mapRef.current) onMapReady(mapRef.current); });

  /* Node dict for edges / route */
  const nodeById = {};
  nodes.forEach((n) => { if (n && n.id) nodeById[n.id] = n; });

  /* Build score lookup for current horizon */
  const scoreLookup = buildScoreLookup(riskScores, horizon);

  /* Route positions */
  const routePositions = routePath
    .map((id) => nodeById[id])
    .filter((n) => n && typeof n.lat === "number")
    .map((n) => [n.lat, n.lng]);

  return (
    <ErrorBoundary fallbackMessage="Map error – please refresh.">
      <div style={{ position: "relative", height: "100%", width: "100%", minHeight: 400 }}>

        {loading && (
          <div style={{
            position: "absolute", inset: 0, zIndex: 1000,
            background: "rgba(0,0,0,0.38)", display: "flex",
            alignItems: "center", justifyContent: "center", borderRadius: 12,
          }}>
            <span style={{ color: "#fff", fontSize: 14 }}>Loading…</span>
          </div>
        )}

        <MapContainer
          ref={mapRef}
          center={[15.9, 80.5]}
          zoom={7}
          style={{ height: "100%", width: "100%", borderRadius: 12 }}
          scrollWheelZoom
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            maxZoom={19}
          />
          <FitRegion />

          {/* ── Risk circles — rule-based type, score-driven size ─── */}
          {ZONE_RULES.map((zone) => {
            const hazardCfg = HAZARD[zone.hazard];

            // Score: use backend data for this zone's rule-based hazard type.
            // Fall back to geographic base risk if backend has no data yet.
            const zoneScores  = scoreLookup[zone.id] || {};
            const backendScore = zoneScores[zone.hazard];
            const score = backendScore != null ? backendScore : zone.baseRisk;

            const visuals = scoreToVisuals(score);
            const level   = riskLevel(score);

            // Also gather all hazard scores for popup detail table
            const allScores = {
              [zone.hazard]: score,
              ...Object.fromEntries(
                Object.entries(zoneScores).filter(([h]) => h !== zone.hazard)
              ),
            };

            return (
              <Circle
                key={"zone-" + zone.id + "-" + horizon}
                center={[zone.lat, zone.lng]}
                radius={visuals.radius}
                pathOptions={{
                  color:       hazardCfg.color,
                  fillColor:   hazardCfg.color,
                  fillOpacity: visuals.fillOpacity,
                  weight:      2,
                  opacity:     0.85,
                }}
              >
                <Popup maxWidth={240}>
                  <div style={{ fontFamily: "sans-serif", fontSize: 13 }}>
                    {/* Zone name */}
                    <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 5 }}>
                      {zone.name}
                    </div>

                    {/* Primary hazard badge */}
                    <div style={{
                      display: "inline-flex", alignItems: "center", gap: 5,
                      background: hazardCfg.color + "18",
                      border: "1px solid " + hazardCfg.color + "60",
                      borderRadius: 5, padding: "3px 9px", marginBottom: 8,
                      fontSize: 12, color: hazardCfg.color, fontWeight: 700,
                    }}>
                      {hazardCfg.emoji} {hazardCfg.label} — {level}
                    </div>

                    {/* Score bar */}
                    <div style={{ marginBottom: 8 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#888", marginBottom: 3 }}>
                        <span>Risk score ({horizon})</span>
                        <span style={{ fontWeight: 700, color: hazardCfg.color }}>
                          {(score * 100).toFixed(1)}%
                        </span>
                      </div>
                      <div style={{ height: 6, background: "rgba(255,255,255,0.1)", borderRadius: 3, overflow: "hidden" }}>
                        <div style={{
                          width: (score * 100).toFixed(1) + "%",
                          height: "100%",
                          background: hazardCfg.color,
                          borderRadius: 3,
                          transition: "width 0.5s ease",
                        }} />
                      </div>
                    </div>

                    {/* All hazard scores from backend */}
                    {Object.keys(allScores).length > 1 && (
                      <div style={{ marginBottom: 8 }}>
                        <div style={{ fontSize: 11, color: "#888", marginBottom: 4 }}>All hazards at {horizon}:</div>
                        {Object.entries(allScores)
                          .sort(([, a], [, b]) => b - a)
                          .map(([h, s]) => {
                            const hc = HAZARD[h];
                            if (!hc) return null;
                            return (
                              <div key={h} style={{
                                display: "flex", alignItems: "center",
                                justifyContent: "space-between", fontSize: 12,
                                padding: "2px 0",
                              }}>
                                <span>{hc.emoji} {hc.label}</span>
                                <span style={{ color: hc.color, fontWeight: 600 }}>
                                  {(s * 100).toFixed(0)}%
                                </span>
                              </div>
                            );
                          })}
                      </div>
                    )}

                    {/* Geographic reason */}
                    <div style={{
                      fontSize: 11, color: "#777",
                      borderTop: "1px solid #eee", paddingTop: 6, lineHeight: 1.5,
                    }}>
                      {zone.reason}
                    </div>
                  </div>
                </Popup>
              </Circle>
            );
          })}

          {/* ── Road network ───────────────────────────────────────── */}
          {edges.map((edge, i) => {
            const n1 = nodeById[edge && edge.from_node_id];
            const n2 = nodeById[edge && edge.to_node_id];
            if (!n1 || !n2) return null;
            return (
              <Polyline
                key={"e-" + i}
                positions={[[n1.lat, n1.lng], [n2.lat, n2.lng]]}
                pathOptions={{ color: "#64748b", weight: 1.5, opacity: 0.35 }}
              />
            );
          })}

          {/* ── Evacuation route ───────────────────────────────────── */}
          {routePositions.length >= 2 && (
            <Polyline
              positions={routePositions}
              pathOptions={{ color: "#22c55e", weight: 5, opacity: 0.9, dashArray: "10 6" }}
            />
          )}

          {/* ── Shelters ───────────────────────────────────────────── */}
          {shelters.map((s) =>
            typeof s.lat === "number" && typeof s.lng === "number" ? (
              <Marker key={"s-" + s.id} position={[s.lat, s.lng]} icon={ICONS.shelter}>
                <Popup>⛺ <b>{s.name || "Shelter"}</b><br />{s.type || "general"}</Popup>
              </Marker>
            ) : null
          )}

          {/* ── Live users ─────────────────────────────────────────── */}
          {users.map((u) => {
            if (typeof u.location_lat !== "number" || typeof u.location_lng !== "number") return null;
            const isMe = currentUser && u.id === currentUser.id;
            const icon = u.role === "rescue" ? ICONS.rescue : ICONS.user;
            return (
              <Marker key={"u-" + u.id} position={[u.location_lat, u.location_lng]} icon={icon}>
                <Popup>
                  <b>{isMe ? "📍 You" : (u.name || "User")}</b><br />
                  Role: {u.role}<br />
                  {u.needs_rescue ? "⚠️ Rescue needed" : "✓ Safe"}
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>

        {/* ── Legend ─────────────────────────────────────────────── */}
        <div style={{
          position: "absolute", bottom: 32, left: 10, zIndex: 1000,
          background: "rgba(15,23,42,0.93)", borderRadius: 10,
          padding: "10px 14px", fontSize: 11, color: "white",
          border: "1px solid rgba(255,255,255,0.12)",
          backdropFilter: "blur(8px)", pointerEvents: "none",
        }}>
          <div style={{ fontWeight: 700, marginBottom: 6, color: "#94a3b8", fontSize: 10, letterSpacing: "0.5px" }}>
            RISK ZONES — {horizon.toUpperCase()}
          </div>
          {Object.values(HAZARD).map((h) => (
            <div key={h.label} style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 5 }}>
              <div style={{
                width: 13, height: 13, borderRadius: "50%",
                background: h.color, border: "2px solid " + h.color,
                opacity: 0.85, flexShrink: 0,
              }} />
              <span style={{ color: "#cbd5e1" }}>{h.emoji} {h.label}</span>
            </div>
          ))}
          <div style={{ marginTop: 7, paddingTop: 6, borderTop: "1px solid rgba(255,255,255,0.1)", color: "#64748b", fontSize: 10 }}>
            Size + opacity = calculated risk<br />
            Type = geographic rule<br />
            Click for score detail
          </div>
        </div>

        {/* ── Horizon indicator top-right ─────────────────────────── */}
        <div style={{
          position: "absolute", top: 10, right: 10, zIndex: 1000,
          background: "rgba(15,23,42,0.88)", borderRadius: 6,
          padding: "4px 10px", fontSize: 11, color: "#94a3b8",
          border: "1px solid rgba(255,255,255,0.1)",
          backdropFilter: "blur(6px)", pointerEvents: "none",
        }}>
          Forecast horizon: <b style={{ color: "#f0f0f0" }}>{horizon}</b>
        </div>
      </div>
    </ErrorBoundary>
  );
}
