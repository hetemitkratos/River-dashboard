'use client';
import { useMemo } from 'react';

export default function RootCausePanel({ latestReadings }) {
  // Find highest severity event that has a matching root cause
  const { activeCause, lastUpdated } = useMemo(() => {
    if (!latestReadings) return { activeCause: null, lastUpdated: null };
    const readings = Object.values(latestReadings);
    let topEvent = null;
    let causeData = null;
    let maxSeverity = 0;
    let maxTime = 0;

    const severityMap = { LOW: 1, MODERATE: 2, HIGH: 3, CRITICAL: 4 };

    for (const r of readings) {
      if (r.timestamp) {
         const t = new Date(r.timestamp).getTime();
         if (t > maxTime) maxTime = t;
      }
      if (r.event && r.rootCause) {
        const sev = severityMap[r.event.severity] || 0;
        if (sev > maxSeverity) {
          maxSeverity = sev;
          topEvent = r.event;
          causeData = r.rootCause;
        }
      }
    }
    
    if (!topEvent || !causeData) return { activeCause: null, lastUpdated: maxTime };
    return { activeCause: { event: topEvent, cause: causeData }, lastUpdated: maxTime };
  }, [latestReadings]);

  if (!activeCause) {
    return (
      <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column', opacity: 0.6 }}>
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="card-title">Root Cause Analysis</span>
          {lastUpdated && <span style={{ fontSize: '11px', color: '#6B7280', fontWeight: 'normal' }}>Updated {new Date(lastUpdated).toLocaleTimeString()}</span>}
        </div>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6B7280', fontSize: '13px', textAlign: 'center', padding: '0 16px' }}>
          {lastUpdated ? "No anomaly detected. System functioning within normal bounds." : "Awaiting Telemetry..."}
        </div>
      </div>
    );
  }

  const { event, cause } = activeCause;
  const color = event.severity === 'HIGH' || event.severity === 'CRITICAL' ? 'var(--critical)' : 'var(--warning)';

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', borderLeft: `3px solid ${color}` }}>
      <div className="card-header" style={{ marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <span className="card-title">Root Cause Analysis</span>
        {lastUpdated && <span style={{ fontSize: '11px', color: '#6B7280', fontWeight: 'normal' }}>Updated {new Date(lastUpdated).toLocaleTimeString()}</span>}
      </div>

      <div style={{ color: '#E5E7EB', fontWeight: 500, fontSize: '14px', marginBottom: '12px', lineHeight: 1.4 }}>
        {cause.cause}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', borderTop: '1px solid #1F2937', paddingTop: '12px' }}>
        <span style={{ color: '#9CA3AF', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Confidence</span>
        <span style={{ color: '#E5E7EB', fontWeight: 600, fontSize: '14px' }}>{cause.confidence}%</span>
      </div>

      <div style={{ color: '#9CA3AF', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
        Factors:
      </div>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {cause.factors && cause.factors.map((factor, idx) => (
          <li key={idx} style={{ color: '#D1D5DB', fontSize: '13px', display: 'flex', gap: '8px' }}>
            <span style={{ color }}>•</span> {factor}
          </li>
        ))}
      </ul>
    </div>
  );
}
