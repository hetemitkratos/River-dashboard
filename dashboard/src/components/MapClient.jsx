'use client';
import { useMemo, useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, Pane, GeoJSON } from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix typical Leaflet icon routing issues in Next.js
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const STATUS_COLORS = {
  SAFE: '#22C55E',
  WARNING: '#F59E0B',
  CRITICAL: '#EF4444',
};

// Math engine replacing arbitrary coordinates with strict Haversine distances
function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // metres
  const phi1 = lat1 * Math.PI/180;
  const phi2 = lat2 * Math.PI/180;
  const dPhi = (lat2-lat1) * Math.PI/180;
  const dLat = (lon2-lon1) * Math.PI/180;

  const a = Math.sin(dPhi/2) * Math.sin(dPhi/2) +
            Math.cos(phi1) * Math.cos(phi2) *
            Math.sin(dLat/2) * Math.sin(dLat/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

// O(n) Snap function mapping sensors iteratively
function findNearestPoint(sensor, coords) {
  let minDist = Infinity;
  let nearestPoint = null;
  let nearestIndex = 0;

  for (let i = 0; i < coords.length; i++) {
    const p = coords[i]; // GeoJSON is [lon, lat]
    const dist = haversine(sensor.latitude, sensor.longitude, p[1], p[0]);

    if (dist < minDist) {
      minDist = dist;
      nearestPoint = p;
      nearestIndex = i;
    }
  }
  return { point: nearestPoint, index: nearestIndex };
}

// Custom Cluster Icon Generator
const createClusterCustomIcon = function (cluster) {
  const markers = cluster.getAllChildMarkers();
  let hasCritical = false;
  let hasWarning = false;

  markers.forEach(marker => {
    const status = marker.options.status || 'SAFE';
    if (status === 'CRITICAL') hasCritical = true;
    if (status === 'WARNING') hasWarning = true;
  });

  let bgColor = STATUS_COLORS.SAFE;
  let shadow = 'rgba(34, 197, 94, 0.4)';
  if (hasCritical) { bgColor = STATUS_COLORS.CRITICAL; shadow = 'rgba(239, 68, 68, 0.6)'; }
  else if (hasWarning) { bgColor = STATUS_COLORS.WARNING; shadow = 'rgba(245, 158, 11, 0.6)'; }

  return L.divIcon({
    html: `<div style="
      background-color: ${bgColor}; 
      color: white; 
      border-radius: 50%; 
      width: 36px; 
      height: 36px; 
      display: flex; 
      align-items: center; 
      justify-content: center; 
      font-weight: bold; 
      box-shadow: 0 4px 12px rgba(0,0,0,0.3), 0 0 16px ${shadow};
      border: 3px solid rgba(255,255,255,0.95);
      font-family: Inter;
    ">${markers.length}</div>`,
    className: 'custom-marker-cluster',
    iconSize: L.point(36, 36, true),
  });
};

export default function MapClient({ sensors, selectedNode, onNodeSelect }) {
  const [riverData, setRiverData] = useState(null);

  useEffect(() => {
    fetch('/data/rivers.geojson')
      .then(res => res.json())
      .then(data => setRiverData(data))
      .catch(err => console.error("Failed loading GeoJSON topology...", err));
  }, []);

  const markersData = useMemo(() => {
    return sensors.filter(s => s.latitude && s.longitude).map(sensor => {
      const status = sensor.latest_status || 'SAFE';
      const color = STATUS_COLORS[status] || STATUS_COLORS.SAFE;
      const isOnline = sensor.is_online;
      const isSelected = selectedNode === sensor.sensor_id;
      const basin = (sensor.river_basin || '').toLowerCase();

      return {
        ...sensor,
        status,
        color,
        isOnline,
        isSelected,
        basin
      };
    });
  }, [sensors, selectedNode]);

  // Compute snap points exactly once per topological update
  const snapFeatures = useMemo(() => {
    if (!riverData || !markersData) return [];

    return markersData.map(sensor => {
      // Find matching river feature exactly matching the sensors topological array slice
      const riverFeature = riverData.features.find(f => f.properties.name === sensor.basin);
      if (!riverFeature) return { ...sensor, nearestIndex: -1, coords: null };

      const coords = riverFeature.geometry.coordinates;
      const snap = findNearestPoint(sensor, coords);

      return {
        ...sensor,
        nearestIndex: snap.index,
        coords: coords // Save the full coordinate context
      };
    });
  }, [markersData, riverData]);

  if (!sensors || sensors.length === 0) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9CA3AF', minHeight: '350px' }}>
        Loading sensor locations...
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <style>{`
        .animated-flowline {
          stroke-dasharray: 6;
          animation: map-dash 2s linear infinite;
        }
        @keyframes map-dash {
          to { stroke-dashoffset: -12; }
        }
      `}</style>
      
      <MapContainer 
        center={[23.5, 79.0]} 
        zoom={5} 
        maxZoom={13}
        style={{ width: '100%', height: '100%', background: '#E5E7EB' }}
        zoomControl={true}
        attributionControl={false}
        zoomAnimation={true}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png"
          subdomains="abc"
          attribution=""
          reuseTiles={true}
          updateWhenIdle={true}
        />

        {/* River GeoJSON Backgrounds natively loaded in Layer Stack */}
        <Pane name="baseRivers" style={{ zIndex: 300 }}>
           {riverData && (
             <GeoJSON 
                data={riverData} 
                style={{ color: "#2563EB", weight: 3, opacity: 0.5 }} 
             />
           )}
        </Pane>

        <Pane name="riskZones" style={{ zIndex: 400 }}>
          {/* Buffer Polylines replicating River Contours instead of static Circles */}
          {snapFeatures.filter(s => s.coords && s.nearestIndex !== -1).map(sensor => {
             // Slice roughly 20 segments outwards tracing real topological geography
             const startIdx = Math.max(0, sensor.nearestIndex - 10);
             const endIdx = Math.min(sensor.coords.length, sensor.nearestIndex + 10);
             const segment = sensor.coords.slice(startIdx, endIdx).map(p => [p[1], p[0]]); // format: lat, lon

             return (
               <Polyline 
                 key={`zone-${sensor.sensor_id}`}
                 positions={segment}
                 pathOptions={{ 
                   color: sensor.color, 
                   weight: 12, 
                   opacity: 0.15, 
                   lineCap: 'round', 
                   lineJoin: 'round' 
                 }}
                 interactive={false}
               />
             );
          })}
        </Pane>

        <Pane name="flowLines" style={{ zIndex: 450 }}>
          {/* Active Flow Engines slicing downstream logic natively tracking exact rivers! */}
          {snapFeatures.filter(s => (s.status === 'CRITICAL' || s.status === 'WARNING') && s.coords && s.nearestIndex !== -1).map(sensor => {
             // 10 nodes for WARNING, 15 nodes for CRITICAL simulating semantic Flow Speed
             const length = sensor.status === 'CRITICAL' ? 15 : 10;
             const endIdx = Math.min(sensor.coords.length, sensor.nearestIndex + length);
             const segment = sensor.coords.slice(sensor.nearestIndex, endIdx).map(p => [p[1], p[0]]);

             return (
               <Polyline 
                 key={`flow-${sensor.sensor_id}`}
                 positions={segment}
                 className="animated-flowline"
                 pathOptions={{ color: '#2563EB', weight: 4, opacity: 0.9 }} 
                 interactive={false}
               />
             );
          })}
        </Pane>

        <Pane name="markersTop" style={{ zIndex: 500 }}>
          <MarkerClusterGroup iconCreateFunction={createClusterCustomIcon} maxClusterRadius={60}>
            {markersData.map(sensor => {
               const scale = sensor.isSelected ? 1.3 : 1;
               const border = sensor.isSelected ? '#111827' : '#FFFFFF';
               const glowShadow = sensor.isSelected 
                 ? `0 0 0 4px rgba(17,24,39,0.2), 0 0 24px ${sensor.color}` 
                 : `0 4px 6px -1px rgba(0,0,0,0.3), 0 0 8px ${sensor.status === 'CRITICAL' ? 'rgba(239,68,68,0.6)' : sensor.color}`;
               
               const icon = L.divIcon({
                 className: 'custom-marker',
                 html: `
                   <div style="
                     width: 18px; height: 18px; border-radius: 50%;
                     background: ${sensor.color};
                     border: 3px solid ${border};
                     box-shadow: ${glowShadow};
                     opacity: ${sensor.isOnline ? 1 : 0.4};
                     transform: scale(${scale});
                     transition: all 0.3s ease-in-out;
                   "></div>
                 `,
                 iconSize: [18, 18],
                 iconAnchor: [9, 9]
               });

               return (
                 <Marker 
                   key={sensor.sensor_id} 
                   position={[sensor.latitude, sensor.longitude]} 
                   icon={icon}
                   status={sensor.status} 
                   eventHandlers={{
                     click: () => onNodeSelect && onNodeSelect(sensor.sensor_id)
                   }}
                 >
                   <Popup className="custom-popup-minimal" closeButton={false} autoPan={true}>
                      <div style={{ fontFamily: 'Inter', background: '#111827', color: '#E5E7EB', padding: '16px', borderRadius: '8px', minWidth: '220px', border: '1px solid #1F2937', boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.4)' }}>
                        <div style={{ fontWeight: 600, fontSize: '14px', marginBottom: '8px', color: '#F9FAFB', textTransform: 'uppercase' }}>
                          {sensor.sensor_id.replace(/_/g, ' ')}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #374151', paddingBottom: '8px', marginBottom: '8px' }}>
                          <span style={{ color: '#9CA3AF' }}>Status:</span>
                          <span style={{ fontWeight: 600, color: sensor.color }}>{sensor.status}</span>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                          <div>pH: <span style={{ fontWeight: 600, color: '#3B82F6' }}>{sensor.latest_ph?.toFixed(2) ?? '—'}</span></div>
                          <div>Turb: <span style={{ fontWeight: 600, color: '#F59E0B' }}>{sensor.latest_turbidity?.toFixed(1) ?? '—'}</span></div>
                        </div>
                      </div>
                   </Popup>
                 </Marker>
               );
            })}
          </MarkerClusterGroup>
        </Pane>

      </MapContainer>

      {/* Mandatory Legend Overlay (Adjusted for Realistic Buffered Engine) */}
      <div style={{
        position: 'absolute', bottom: '16px', right: '16px', zIndex: 1000,
        background: 'rgba(255, 255, 255, 0.95)', border: '1px solid #E5E7EB', borderRadius: '8px',
        padding: '12px', fontSize: '12px', color: '#374151',
        boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)', fontFamily: 'Inter',
        backdropFilter: 'blur(4px)'
      }}>
        <div style={{ fontWeight: 600, marginBottom: '8px', color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: '10px' }}>River Intelligence</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><div style={{ width: '8px', height: '8px', borderRadius: '50%', background: STATUS_COLORS.SAFE }}></div> Safe Node</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><div style={{ width: '8px', height: '8px', borderRadius: '50%', background: STATUS_COLORS.WARNING }}></div> Warning</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><div style={{ width: '8px', height: '8px', borderRadius: '50%', background: STATUS_COLORS.CRITICAL }}></div> Critical</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
            <div style={{ width: '12px', height: '0', borderBottom: '2px dashed #2563EB' }}></div> Downstream Impact
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '12px', height: '6px', borderRadius: '2px', background: 'rgba(239,68,68,0.3)' }}></div> Buffered Segment
          </div>
        </div>
      </div>
    </div>
  );
}
