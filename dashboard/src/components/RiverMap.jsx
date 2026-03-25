'use client';
import { useEffect, useRef, useState } from 'react';

const STATUS_COLORS = {
  SAFE: '#00c853',
  WARNING: '#ffc107',
  CRITICAL: '#ff1744',
};

export default function RiverMap({ sensors }) {
  const mapRef = useRef(null);
  const mapInstance = useRef(null);
  const markersRef = useRef([]);
  const [mapError, setMapError] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    import('leaflet').then((L) => {
      if (!mapRef.current || mapInstance.current) return;
      if (mapRef.current._leaflet_id) return;

      const map = L.map(mapRef.current, {
        center: [25.0, 80.0],
        zoom: 5,
        zoomControl: true,
        attributionControl: false,
      });

      L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
        { maxZoom: 18, subdomains: 'abcd' }
      ).addTo(map);

      mapInstance.current = map;
      if (sensors?.length > 0) updateMarkers(L, map, sensors);
    }).catch((err) => {
      console.error("Map load error:", err);
      setMapError(true);
    });

    return () => {
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!mapInstance.current || typeof window === 'undefined' || !sensors) return;
    import('leaflet').then((L) => {
      updateMarkers(L, mapInstance.current, sensors);
    }).catch(() => setMapError(true));
  }, [sensors]);

  function updateMarkers(L, map, sensors) {
    markersRef.current.forEach((m) => map.removeLayer(m));
    markersRef.current = [];

    sensors.forEach((sensor) => {
      if (!sensor.latitude || !sensor.longitude) return;

      const status = sensor.latest_status || 'SAFE';
      const color = STATUS_COLORS[status] || STATUS_COLORS.SAFE;
      const isOnline = sensor.is_online;

      const icon = L.divIcon({
        className: 'custom-marker',
        html: `
          <div style="
            width: 20px;
            height: 20px;
            border-radius: 50%;
            background: ${color};
            border: 3px solid rgba(255,255,255,0.9);
            box-shadow: 0 0 12px ${color}, 0 0 24px ${color}44;
            opacity: ${isOnline ? 1 : 0.4};
            transition: all 0.3s;
          "></div>
        `,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });

      const marker = L.marker([sensor.latitude, sensor.longitude], { icon })
        .addTo(map)
        .bindPopup(`
          <div style="
            font-family: Inter, sans-serif;
            background: #111827;
            color: #E5E7EB;
            padding: 16px;
            border-radius: 8px;
            min-width: 220px;
            font-size: 13px;
            border: 1px solid #1F2937;
          ">
            <div style="font-weight:600; font-size:14px; margin-bottom:12px; color:#F9FAFB; text-transform: uppercase;">
              ${sensor.sensor_id.replace(/_/g, ' ')}
            </div>
            <div style="color:#9CA3AF; margin-bottom:4px; font-weight: 500;">
              Location: ${sensor.location_name || sensor.river_basin}
            </div>
            <div style="color:#9CA3AF; margin-bottom:12px; font-weight: 500;">
              Basin: ${sensor.river_basin}
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; border-top: 1px solid #374151; padding-top: 12px;">
              <div>pH: <span style="font-weight:600; color:#3B82F6">${sensor.latest_ph?.toFixed(2) ?? '—'}</span></div>
              <div>Turb: <span style="font-weight:600; color:#F59E0B">${sensor.latest_turbidity?.toFixed(1) ?? '—'}</span></div>
              <div>DO: <span style="font-weight:600; color:#22C55E">${sensor.latest_do?.toFixed(2) ?? '—'}</span></div>
              <div>State: <span style="font-weight:600; color:${color}">${status}</span></div>
            </div>
            <div style="margin-top:12px; font-size:11px; font-weight: 500; color:#6B7280; text-transform: uppercase;">
              ${isOnline ? 'LIVE' : 'OFFLINE'}
            </div>
          </div>
        `, {
          className: 'custom-popup-minimal',
          closeButton: false,
        });

      markersRef.current.push(marker);
    });
  }

  if (mapError) {
    return (
      <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div className="card-header"><span className="card-title">Sensor Topology</span></div>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#EF4444', minHeight: '350px' }}>
          Unable to load map data
        </div>
      </div>
    );
  }

  if (!sensors || sensors.length === 0) {
    return (
      <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div className="card-header"><span className="card-title">Sensor Topology</span></div>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9CA3AF', minHeight: '350px' }}>
          Loading sensor locations...
        </div>
      </div>
    );
  }

  return (
    <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <div className="card-header">
        <span className="card-title">Sensor Topology</span>
        <span className="card-badge" style={{ background: 'var(--info-bg)', color: 'var(--info)', border: '1px solid var(--info-border)' }}>
          {sensors.length} Active Nodes
        </span>
      </div>
      <div ref={mapRef} style={{ flex: 1, minHeight: '350px', background: '#0B1220' }} />
    </div>
  );
}
