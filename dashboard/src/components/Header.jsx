'use client';
import { useState, useEffect } from 'react';

export default function Header({ connected, lastReading, alertsCount, activeSensors, totalSensors }) {
  const [, setTick] = useState(0);

  // Tick every 5s for freshness update
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 5000);
    return () => clearInterval(t);
  }, []);

  const lastTs = lastReading?.timestamp;
  const age = lastTs ? Math.floor((Date.now() - new Date(lastTs).getTime()) / 1000) : null;
  const ageText = age !== null
    ? age < 10 ? 'just now' : age < 60 ? `${age}s ago` : `${Math.floor(age / 60)}m ago`
    : 'Unknown';

  // Determine system status
  let statusMode = 'good';
  let statusText = 'System Normal';
  if (!connected) {
    statusMode = 'critical';
    statusText = 'System Offline - Reconnecting';
  } else if (alertsCount > 0) {
    statusMode = 'critical';
    statusText = `Critical Status: ${alertsCount} Active Alerts`;
  } else if (activeSensors < totalSensors) {
    statusMode = 'warning';
    statusText = `Degraded: ${totalSensors - activeSensors} Sensors Offline`;
  }

  return (
    <div className={`status-bar ${statusMode}`}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        <h1 className="text-h2">Water Quality Monitoring</h1>
        <div style={{ width: '1px', height: '24px', background: 'var(--border-subtle)' }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className={`status-indicator ${connected ? 'live' : 'offline'}`} />
          <span className="text-body" style={{ fontWeight: 500, color: `var(--${statusMode})` }}>
            {statusText}
          </span>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
        <div className="text-small">
          <span style={{ color: 'var(--text-secondary)' }}>Sensors: </span>
          <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{activeSensors} / {totalSensors}</span>
        </div>
        <div className="text-small">
          <span style={{ color: 'var(--text-secondary)' }}>Last updated: </span>
          <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{ageText}</span>
        </div>
      </div>
    </div>
  );
}
