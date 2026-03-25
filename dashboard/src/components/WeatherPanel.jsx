'use client';
import { useState, useEffect } from 'react';

export default function WeatherPanel({ sensors }) {
  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    fetch(`${API}/api/weather`)
      .then((r) => r.json())
      .then((data) => { setWeather(data.data); setLoading(false); })
      .catch(() => setLoading(false));

    const interval = setInterval(() => {
      fetch(`${API}/api/weather`)
        .then((r) => r.json())
        .then((data) => setWeather(data.data))
        .catch(() => {});
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  if (loading || !weather) {
    return (
      <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div className="card-header">
          <span className="card-title">Weather Conditions</span>
        </div>
        <div className="empty-state" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          Loading weather data...
        </div>
      </div>
    );
  }

  const sensorWeather = Object.entries(weather).map(([id, w]) => ({
    sensor_id: id, ...w,
  }));

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="card-header">
        <span className="card-title">Weather Conditions</span>
        <span className="card-badge" style={{ background: 'var(--info-bg)', color: 'var(--info)', border: '1px solid var(--info-border)' }}>
          Live API
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
        {sensorWeather.map((w) => {
          const hasRain = w.rain_mm > 0 || w.rainfall_last_24h > 0;
          return (
            <div key={w.sensor_id} style={{
              background: '#0B1220',
              borderRadius: '8px',
              padding: '16px',
              border: '1px solid #1F2937',
            }}>
              <div style={{ fontSize: '13px', color: '#E5E7EB', fontWeight: 600, marginBottom: '12px', textTransform: 'uppercase' }}>
                {w.location || w.sensor_id.replace(/_/g, ' ')}
              </div>
              
              <div style={{ display: 'flex', gap: '16px', fontSize: '12px', color: '#9CA3AF', marginBottom: '16px', paddingBottom: '12px', borderBottom: '1px solid #1F2937' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <span style={{ fontSize: '10px', textTransform: 'uppercase', color: '#6B7280', fontWeight: 600 }}>Temp</span>
                  <span style={{ color: '#E5E7EB', fontWeight: 500 }}>{w.temperature != null ? `${w.temperature}°C` : '—'}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <span style={{ fontSize: '10px', textTransform: 'uppercase', color: '#6B7280', fontWeight: 600 }}>Rainfall</span>
                  <span style={{ color: '#E5E7EB', fontWeight: 500 }}>{w.rain_mm != null ? `${w.rain_mm} mm` : '—'}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <span style={{ fontSize: '10px', textTransform: 'uppercase', color: '#6B7280', fontWeight: 600 }}>Humidity</span>
                  <span style={{ color: '#E5E7EB', fontWeight: 500 }}>{w.humidity != null ? `${w.humidity}%` : '—'}</span>
                </div>
              </div>

              <div style={{ fontSize: '12px', color: '#9CA3AF' }}>
                <span style={{ color: '#E5E7EB', fontWeight: 500 }}>Impact: </span>
                {hasRain 
                  ? 'Rainfall may contribute to turbidity increase and dilution of pH.' 
                  : 'Stable conditions. Natural runoff impact is currently minimal.'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
