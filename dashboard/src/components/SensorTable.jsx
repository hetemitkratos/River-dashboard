'use client';

function timeAgo(ts) {
  if (!ts) return { text: 'Unknown', isStale: true, isOffline: true };
  const diff = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (diff < 10) return { text: 'just now', isStale: false, isOffline: false };
  if (diff < 60) return { text: `${diff}s ago`, isStale: false, isOffline: false };
  if (diff < 300) return { text: `${Math.floor(diff / 60)}m ago`, isStale: true, isOffline: false };
  return { text: `${Math.floor(diff / 3600)}h ago`, isStale: true, isOffline: true };
}

export default function SensorTable({ sensors }) {
  if (!sensors || sensors.length === 0) {
    return (
      <div className="card">
        <div className="card-header">
          <span className="card-title">Sensor Fleet Status</span>
        </div>
        <div className="empty-state">No sensors configured in the system.</div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="card-header">
        <span className="card-title">Sensor Fleet Status</span>
        <span className="card-badge">Total: {sensors.length}</span>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table className="sensor-table">
          <thead>
            <tr>
              <th>Sensor</th>
              <th>Status</th>
              <th>pH</th>
              <th>Turbidity</th>
              <th>DO</th>
              <th>Last Updated</th>
            </tr>
          </thead>
          <tbody>
            {sensors.map((s) => {
              const ageData = timeAgo(s.latest_reading_time);
              
              let statusLabel = 'LIVE';
              let statusClass = 'live';
              if (ageData.isOffline) {
                statusLabel = 'OFFLINE';
                statusClass = 'offline';
              } else if (ageData.isStale) {
                statusLabel = 'STALE';
                statusClass = 'stale';
              }

              const rowStyle = ageData.isOffline ? { opacity: 0.5 } : {};

              return (
                <tr key={s.sensor_id} style={rowStyle}>
                  <td style={{ fontWeight: 500, color: 'var(--text-primary)' }}>
                    {s.sensor_id.replace(/_/g, ' ')}
                  </td>
                  <td>
                    <span className="status-indicator">
                      <span className={`status-indicator ${statusClass}`} />
                      <span style={{ fontSize: '12px', fontWeight: 600 }}>{statusLabel}</span>
                    </span>
                  </td>
                  <td>{s.latest_ph?.toFixed(2) ?? '—'}</td>
                  <td>{s.latest_turbidity?.toFixed(1) ?? '—'}</td>
                  <td>{s.latest_do?.toFixed(2) ?? '—'}</td>
                  <td style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                    {ageData.text}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
