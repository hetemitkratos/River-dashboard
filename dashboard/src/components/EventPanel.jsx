'use client';
import { useMemo } from 'react';

function timeAgoMs(ms) {
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return 'just now';
  return `${mins}m ago`;
}

export default function EventPanel({ latestReadings }) {
  // Find highest severity event
  const activeEvent = useMemo(() => {
    const readings = Object.values(latestReadings);
    let topEvent = null;
    let maxSeverity = 0;

    const severityMap = { LOW: 1, MODERATE: 2, HIGH: 3, CRITICAL: 4 };

    for (const r of readings) {
      if (r.event) {
        const sev = severityMap[r.event.severity] || 0;
        if (sev > maxSeverity) {
          maxSeverity = sev;
          topEvent = { ...r.event, sensor_id: r.sensor_id };
        }
      }
    }
    return topEvent;
  }, [latestReadings]);

  if (!activeEvent) {
    return (
      <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column', opacity: 0.6 }}>
        <div className="card-header">
          <span className="card-title">Event Timeline</span>
        </div>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6B7280', fontSize: '13px' }}>
          No active environmental events
        </div>
      </div>
    );
  }

  const color = activeEvent.severity === 'HIGH' || activeEvent.severity === 'CRITICAL' 
    ? 'var(--critical)' 
    : 'var(--warning)';

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', borderLeft: `3px solid ${color}` }}>
      <div className="card-header" style={{ marginBottom: '12px' }}>
        <span className="card-title" style={{ color: '#E5E7EB' }}>Event Detected: <span style={{ color }}>{activeEvent.type.replace(/_/g, ' ')}</span></span>
        <span className="card-badge" style={{ background: 'var(--critical-bg)', color: 'var(--critical)', border: '1px solid var(--critical-border)' }}>
          {activeEvent.sensor_id.replace(/_/g, ' ')}
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #1F2937', paddingBottom: '8px' }}>
          <span style={{ color: '#9CA3AF' }}>Started:</span>
          <span style={{ color: '#E5E7EB', fontWeight: 500 }}>{timeAgoMs(Date.now() - activeEvent.startedAt)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #1F2937', paddingBottom: '8px' }}>
          <span style={{ color: '#9CA3AF' }}>Peak:</span>
          <span style={{ color: '#E5E7EB', fontWeight: 500 }}>{timeAgoMs(activeEvent.durationMs / 2)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ color: '#9CA3AF' }}>Severity:</span>
          <span style={{ color, fontWeight: 600 }}>{activeEvent.severity}</span>
        </div>
      </div>
    </div>
  );
}
