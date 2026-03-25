'use client';
import { useState, useEffect } from 'react';

export default function AnalyticsPanel() {
  const [analytics, setAnalytics] = useState(null);
  const [timerange, setTimerange] = useState('24h');

  useEffect(() => {
    const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    fetch(`${API}/api/analytics?timerange=${timerange}`)
      .then((r) => r.json())
      .then((data) => setAnalytics(data))
      .catch(() => {});

    const interval = setInterval(() => {
      fetch(`${API}/api/analytics?timerange=${timerange}`)
        .then((r) => r.json())
        .then((data) => setAnalytics(data))
        .catch(() => {});
    }, 15000);
    return () => clearInterval(interval);
  }, [timerange]);

  if (!analytics || analytics.error) {
    return (
      <div className="card">
        <div className="card-header"><span className="card-title">📊 Analytics</span></div>
        <div className="empty-state">
          <div className="empty-state-icon">⏳</div>
          <div className="empty-state-text">Collecting data...</div>
        </div>
      </div>
    );
  }

  const compRate = analytics.compliance?.compliance_rate || 0;

  return (
    <div className="card">
      <div className="card-header">
        <span className="card-title">📊 Analytics Engine</span>
        <div className="timerange-selector" style={{ gap: 4 }}>
          {['1h', '6h', '24h', '7d'].map((r) => (
            <button key={r} className={`timerange-btn ${timerange === r ? 'active' : ''}`}
              onClick={() => setTimerange(r)}>{r}</button>
          ))}
        </div>
      </div>

      {/* Summary Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 16 }}>
        <MiniStat label="Readings" value={analytics.total_readings} color="#00d4ff" />
        <MiniStat label="Compliance" value={`${(compRate * 100).toFixed(0)}%`}
          color={compRate >= 0.8 ? '#00c853' : '#ff1744'} />
        <MiniStat label="Anomalies" value={analytics.anomaly?.count || 0}
          color={analytics.anomaly?.count > 0 ? '#ffc107' : '#00c853'} />
        <MiniStat label="Anomaly Rate" value={`${((analytics.anomaly?.rate || 0) * 100).toFixed(1)}%`}
          color={analytics.anomaly?.rate > 0.1 ? '#ff1744' : '#00c853'} />
      </div>

      {/* Ranges */}
      <div style={{ fontSize: 12, color: '#9fa8da', marginBottom: 8 }}>Parameter Ranges</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 16 }}>
        {analytics.ranges && Object.entries(analytics.ranges).map(([param, range]) => {
          const label = param === 'ph' ? 'pH' : param === 'turbidity' ? 'Turbidity' : 'DO';
          const color = param === 'ph' ? '#00d4ff' : param === 'turbidity' ? '#ffc107' : '#00c853';
          return (
            <div key={param} style={{
              background: 'rgba(255,255,255,0.03)', borderRadius: 8, padding: '8px 10px',
              border: '1px solid rgba(255,255,255,0.05)',
            }}>
              <div style={{ fontSize: 10, color: '#5c6bc0', marginBottom: 4 }}>{label}</div>
              <div style={{ fontSize: 13, color, fontWeight: 600 }}>
                {range.min?.toFixed(2)} — {range.max?.toFixed(2)}
              </div>
              <div style={{ fontSize: 10, color: '#5c6bc0' }}>
                avg: {analytics.averages?.[param]?.toFixed(2)}
              </div>
            </div>
          );
        })}
      </div>

      {/* Sensor Breakdown */}
      {analytics.sensor_breakdown && (
        <>
          <div style={{ fontSize: 12, color: '#9fa8da', marginBottom: 8 }}>Per-Sensor Breakdown</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {analytics.sensor_breakdown.map((s) => (
              <div key={s.sensor_id} style={{
                display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: '#e8eaf6',
                padding: '6px 8px', background: 'rgba(255,255,255,0.02)', borderRadius: 6,
              }}>
                <span style={{ flex: 1, fontWeight: 500 }}>{s.sensor_id}</span>
                <span style={{ color: '#00d4ff' }}>pH {s.avg_ph}</span>
                <span style={{ color: '#ffc107' }}>T {s.avg_turbidity}</span>
                <span style={{ color: '#00c853' }}>DO {s.avg_do}</span>
                <span style={{
                  color: s.anomaly_count > 0 ? '#ff1744' : '#5c6bc0',
                  fontSize: 10,
                }}>
                  {s.anomaly_count} anom
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function MiniStat({ label, value, color }) {
  return (
    <div style={{
      textAlign: 'center', padding: '8px 4px',
      background: 'rgba(255,255,255,0.03)', borderRadius: 8,
      border: '1px solid rgba(255,255,255,0.05)',
    }}>
      <div style={{ fontSize: 18, fontWeight: 700, color }}>{value}</div>
      <div style={{ fontSize: 10, color: '#5c6bc0', marginTop: 2 }}>{label}</div>
    </div>
  );
}
