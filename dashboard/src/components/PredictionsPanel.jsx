'use client';
import { useState, useEffect } from 'react';

const RISK_COLORS = {
  LOW: { bg: 'rgba(0,200,83,0.1)', border: 'rgba(0,200,83,0.3)', text: '#00c853' },
  MEDIUM: { bg: 'rgba(255,193,7,0.1)', border: 'rgba(255,193,7,0.3)', text: '#ffc107' },
  HIGH: { bg: 'rgba(255,23,68,0.1)', border: 'rgba(255,23,68,0.3)', text: '#ff1744' },
};

export default function PredictionsPanel() {
  const [predictions, setPredictions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    function fetchPredictions() {
      fetch(`${API}/api/predictions`)
        .then((r) => r.json())
        .then((data) => { setPredictions(data.data || []); setLoading(false); })
        .catch(() => setLoading(false));
    }
    fetchPredictions();
    const interval = setInterval(fetchPredictions, 10000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="card">
        <div className="card-header"><span className="card-title">🔮 Predictions (24h)</span></div>
        <div className="empty-state"><div className="empty-state-icon">⏳</div></div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="card-header">
        <span className="card-title">🔮 Predictive Analytics (24h)</span>
        <span className="card-badge" style={{ background: 'rgba(156,39,176,0.15)', color: '#ce93d8' }}>
          {predictions.length} sensors
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {predictions.map((p) => {
          const risk = RISK_COLORS[p.risk_level] || RISK_COLORS.LOW;
          return (
            <div key={p.sensor_id} style={{
              background: risk.bg,
              borderRadius: 10,
              padding: '12px 16px',
              border: `1px solid ${risk.border}`,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontWeight: 600, color: '#e8eaf6', fontSize: 13 }}>
                  {p.sensor_id}
                </span>
                <span style={{
                  fontSize: 10, fontWeight: 700, color: risk.text,
                  background: `${risk.text}22`, padding: '2px 8px', borderRadius: 4,
                }}>
                  {p.risk_level} RISK
                </span>
              </div>

              {/* Current vs Predicted */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 6 }}>
                {['pH', 'turbidity', 'DO'].map((param) => {
                  const cur = p.current[param];
                  const pred = p.predicted[param];
                  const delta = p.deltas[param];
                  const isUp = delta > 0;
                  const color = param === 'pH' ? '#00d4ff' : param === 'turbidity' ? '#ffc107' : '#00c853';
                  return (
                    <div key={param} style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: 10, color: '#5c6bc0', marginBottom: 2 }}>{param}</div>
                      <div style={{ fontSize: 14, fontWeight: 700, color }}>
                        {pred?.toFixed(param === 'turbidity' ? 1 : 2)}
                      </div>
                      <div style={{
                        fontSize: 10,
                        color: Math.abs(delta) > 1 ? (param === 'DO' && delta < 0 ? '#ff1744' : isUp && param === 'turbidity' ? '#ff1744' : '#ffc107') : '#5c6bc0',
                      }}>
                        {isUp ? '↑' : '↓'}{Math.abs(delta).toFixed(2)}
                      </div>
                    </div>
                  );
                })}
              </div>

              {p.risk_message && p.risk_level !== 'LOW' && (
                <div style={{ fontSize: 11, color: risk.text, opacity: 0.85 }}>
                  {p.risk_message}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
