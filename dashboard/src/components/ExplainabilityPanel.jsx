'use client';
import { useEffect, useState } from 'react';

const SEVERITY_STYLES = {
  CRITICAL: { bg: 'rgba(255,23,68,0.06)', border: '#ff1744', color: '#ff1744' },
  WARNING:  { bg: 'rgba(255,193,7,0.05)', border: '#ffc107', color: '#ffc107' },
  INFO:     { bg: 'rgba(0,212,255,0.04)', border: '#00d4ff', color: '#00d4ff' },
  SAFE:     { bg: 'rgba(0,200,83,0.04)', border: '#00c853', color: '#00c853' },
};

export default function ExplainabilityPanel({ latestReadings }) {
  const [explanations, setExplanations] = useState([]);
  const [filter, setFilter] = useState('ALL');

  // Fetch explanations from API
  useEffect(() => {
    const fetchExplanations = async () => {
      try {
        const res = await fetch('http://localhost:3001/api/explanations?limit=30');
        const data = await res.json();
        if (data.success) setExplanations(data.data);
      } catch (err) { /* silent */ }
    };
    fetchExplanations();
    const interval = setInterval(fetchExplanations, 15000);
    return () => clearInterval(interval);
  }, []);

  // Also update from WebSocket readings
  useEffect(() => {
    if (!latestReadings) return;
    Object.values(latestReadings).forEach((r) => {
      if (r?.explanation && r.explanation.severity !== 'SAFE') {
        setExplanations((prev) => {
          const entry = {
            time: r.timestamp,
            sensor_id: r.sensor_id,
            ...r.explanation,
            deviation_summary: r.deviation || null,
            baseline_river: r.baseline?.river || null,
          };
          const next = [entry, ...prev.filter((e) => !(e.sensor_id === r.sensor_id && e.time === r.timestamp))];
          return next.slice(0, 30);
        });
      }
    });
  }, [latestReadings]);

  const filtered = filter === 'ALL'
    ? explanations
    : explanations.filter((e) => e.severity === filter);

  return (
    <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <div className="card-header">
        <span className="card-title">Explainability Engine</span>
        <div className="timerange-selector">
          {['ALL', 'CRITICAL', 'WARNING'].map((f) => (
            <button
              key={f}
              className={`timerange-btn ${filter === f ? 'active' : ''}`}
              onClick={() => setFilter(f)}
              style={{ fontSize: 11 }}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div style={{ flex: 1, maxHeight: 420, overflowY: 'auto', padding: '0 8px 16px' }}>
        {filtered.length === 0 && (
          <div className="empty-state" style={{ marginTop: '32px' }}>
            Awaiting inference data from ML pipeline.
          </div>
        )}

        {filtered.map((exp, i) => {
          const s = SEVERITY_STYLES[exp.severity] || SEVERITY_STYLES.INFO;
          return (
            <div key={`${exp.sensor_id}-${exp.time}-${i}`} style={{
              background: '#0B1220',
              borderLeft: `3px solid ${s.border}`,
              borderTop: '1px solid #1F2937',
              borderRight: '1px solid #1F2937',
              borderBottom: '1px solid #1F2937',
              borderRadius: '0 8px 8px 0',
              padding: '12px 16px',
              marginBottom: 12,
            }}>
              {/* Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{
                    fontSize: 10, fontWeight: 700, color: s.color, letterSpacing: '0.05em',
                    background: s.bg, padding: '2px 8px', borderRadius: 4, border: `1px solid ${s.border}40`
                  }}>
                    {exp.severity}
                  </span>
                  <span style={{ color: '#E5E7EB', fontSize: 12, fontWeight: 600, textTransform: 'uppercase' }}>
                    {exp.sensor_id.replace(/_/g, ' ')}
                  </span>
                </div>
                <span style={{ color: '#6B7280', fontSize: 11 }}>
                  {new Date(exp.time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              </div>

              {/* Reason */}
              <div style={{ color: '#9CA3AF', fontSize: 13, lineHeight: 1.5, marginBottom: 16 }}>
                <span style={{ color: '#E5E7EB', fontWeight: 500 }}>Reason: </span>
                {exp.reason}
              </div>

              {/* Confidence bar */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                <span style={{ color: '#6B7280', fontSize: 11, fontWeight: 500, minWidth: 75 }}>CONFIDENCE :</span>
                <div style={{
                  flex: 1, height: 4, background: '#1F2937', borderRadius: 2, overflow: 'hidden',
                }}>
                  <div style={{
                    width: `${(exp.confidence || 0) * 100}%`, height: '100%', borderRadius: 2,
                    background: s.color,
                    transition: 'width 0.3s ease',
                  }} />
                </div>
                <span style={{ color: s.color, fontSize: 11, fontWeight: 700, minWidth: 35 }}>
                  {((exp.confidence || 0) * 100).toFixed(0)}%
                </span>
              </div>

              {/* Factors */}
              {exp.factors && exp.factors.length > 0 && (
                <div style={{ marginBottom: 16 }}>
                   <div style={{ color: '#6B7280', fontSize: 10, fontWeight: 600, letterSpacing: '0.05em', marginBottom: 6, textTransform: 'uppercase' }}>Key Factors</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {exp.factors.map((f, fi) => (
                      <span key={fi} style={{
                        fontSize: 11, color: '#D1D5DB', background: '#1F2937',
                        padding: '4px 10px', borderRadius: 4, border: '1px solid #374151',
                      }}>
                        {f}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Deviation summary */}
              {exp.deviation_summary && (
                <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
                  <DeviationBadge label="TURB" value={`${exp.deviation_summary.turbidity_pct > 0 ? '+' : ''}${exp.deviation_summary.turbidity_pct?.toFixed(0) || 0}%`}
                    isHigh={Math.abs(exp.deviation_summary.turbidity_pct || 0) > 50} />
                  <DeviationBadge label="DO" value={`${exp.deviation_summary.DO_diff > 0 ? '+' : ''}${exp.deviation_summary.DO_diff?.toFixed(1) || 0}`}
                    isHigh={Math.abs(exp.deviation_summary.DO_diff || 0) > 1.5} />
                  <DeviationBadge label="pH" value={`${exp.deviation_summary.pH_diff > 0 ? '+' : ''}${exp.deviation_summary.pH_diff?.toFixed(2) || 0}`}
                    isHigh={Math.abs(exp.deviation_summary.pH_diff || 0) > 0.5} />
                </div>
              )}

              {/* Recommendation */}
              {exp.recommendation && exp.severity !== 'SAFE' && (
                <p style={{
                  color: '#9CA3AF', fontSize: 12, margin: 0,
                  paddingTop: 12, borderTop: '1px solid #1F2937',
                }}>
                  <span style={{ color: '#E5E7EB', fontWeight: 500 }}>Recommendation:</span> {exp.recommendation}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DeviationBadge({ label, value, isHigh }) {
  return (
    <span style={{
      fontSize: 10, fontWeight: 700, letterSpacing: '0.05em',
      color: isHigh ? '#EF4444' : '#10B981',
      background: isHigh ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)',
      padding: '4px 8px', borderRadius: 4,
      border: `1px solid ${isHigh ? 'rgba(239, 68, 68, 0.2)' : 'rgba(16, 185, 129, 0.2)'}`,
    }}>
      {label}: {value}
    </span>
  );
}
