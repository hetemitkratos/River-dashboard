'use client';
import { useEffect, useState } from 'react';

function timeAgo(ts) {
  if (!ts) return null;
  const diff = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (diff < 10) return 'just now';
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

function freshness(ts) {
  if (!ts) return { label: 'NO DATA', color: '#5c6bc0', dot: '⚪' };
  const age = Date.now() - new Date(ts).getTime();
  if (age < 60_000) return { label: 'LIVE', color: '#00c853', dot: '🟢' };
  if (age < 120_000) return { label: 'RECENT', color: '#ffc107', dot: '🟡' };
  return { label: 'STALE', color: '#ff1744', dot: '🔴' };
}

export default function BaselinePanel({ latestReadings }) {
  const [baselines, setBaselines] = useState(null);
  const [, setTick] = useState(0); // Force re-render for freshness

  useEffect(() => {
    const fetchBaselines = async () => {
      try {
        const res = await fetch('http://localhost:3001/api/baselines');
        const data = await res.json();
        if (data.success) setBaselines(data.data);
      } catch (err) { /* silent */ }
    };
    fetchBaselines();
  }, []);

  // Tick every 5s to update freshness labels
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 5000);
    return () => clearInterval(t);
  }, []);

  if (!baselines) return null;

  const sensors = Object.keys(baselines);

  // Find the single worst deviation to highlight
  let highestDeviation = null;
  sensors.forEach((s) => {
    const b = baselines[s];
    const latest = latestReadings?.[s];
    if (!b || !latest) return;
    
    // Check Turbidity % deviation
    const turbDiff = latest.turbidity - b.values.turbidity;
    const turbPct = b.values.turbidity !== 0 ? (turbDiff / b.values.turbidity) * 100 : 0;
    
    if (!highestDeviation || Math.abs(turbPct) > Math.abs(highestDeviation.pct)) {
      highestDeviation = { sensor: s.replace(/_/g, ' '), type: 'turbidity', pct: turbPct, diff: turbDiff };
    }
  });

  return (
    <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <div className="card-header">
        <span className="card-title">River Baseline Comparison</span>
        <span className="card-badge" style={{ background: 'var(--info-bg)', color: 'var(--info)' }}>
          {sensors.length} sensors
        </span>
      </div>

      <div style={{ padding: '0 8px 16px', flex: 1, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #1F2937' }}>
              <th style={thStyle}>Sensor</th>
              <th style={thStyle}>River</th>
              <th style={{ ...thStyle, textAlign: 'center' }}>pH</th>
              <th style={{ ...thStyle, textAlign: 'center' }}>Turbidity</th>
              <th style={{ ...thStyle, textAlign: 'center' }}>DO</th>
              <th style={{ ...thStyle, textAlign: 'center' }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {sensors.map((sensorId) => {
              const b = baselines[sensorId];
              if (!b) return null;
              const latest = latestReadings?.[sensorId];
              const ts = latest?.timestamp;
              const fresh = freshness(ts);

              return (
                <tr key={sensorId} style={{
                  borderBottom: '1px solid #1F2937',
                  opacity: fresh.label === 'STALE' ? 0.6 : 1,
                  transition: 'opacity 0.3s ease',
                }}>
                  <td style={{ ...tdStyle, color: '#E5E7EB', fontWeight: 600 }}>
                    {sensorId.replace(/_/g, ' ')}
                  </td>
                  <td style={{ ...tdStyle, color: '#9CA3AF' }}>{b.river}</td>

                  {/* pH */}
                  <td style={{ ...tdStyle, textAlign: 'center' }}>
                    <ComparisonCell
                      current={latest?.pH ?? b.values.pH}
                      baseline={b.values.pH}
                      threshold={0.5}
                      precision={2}
                      isStale={!latest}
                    />
                  </td>

                  {/* Turbidity */}
                  <td style={{ ...tdStyle, textAlign: 'center' }}>
                    <ComparisonCell
                      current={latest?.turbidity ?? b.values.turbidity}
                      baseline={b.values.turbidity}
                      threshold={100}
                      showPct
                      precision={1}
                      isStale={!latest}
                    />
                  </td>

                  {/* DO */}
                  <td style={{ ...tdStyle, textAlign: 'center' }}>
                    <ComparisonCell
                      current={latest?.DO ?? b.values.DO}
                      baseline={b.values.DO}
                      threshold={1.5}
                      invert
                      precision={2}
                      isStale={!latest}
                    />
                  </td>

                  {/* Freshness */}
                  <td style={{ ...tdStyle, textAlign: 'center' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                      <span style={{ fontSize: 10, fontWeight: 600, color: fresh.color }}>
                        {fresh.dot} {fresh.label}
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {highestDeviation && Math.abs(highestDeviation.pct) > 10 && (
        <div style={{ marginTop: 'auto', paddingTop: '12px', borderTop: '1px solid #1F2937' }}>
          <div className="text-small" style={{ marginBottom: '8px', textTransform: 'uppercase', color: '#9CA3AF' }}>Key Deviation:</div>
          <div className="text-body" style={{ color: highestDeviation.pct > 0 ? '#EF4444' : '#10B981', fontWeight: 500 }}>
            {highestDeviation.pct > 0 ? '+' : ''}{highestDeviation.pct.toFixed(0)}% {highestDeviation.type} at {highestDeviation.sensor} → {highestDeviation.pct > 50 ? 'significant increase' : 'moderate fluctuation'}
          </div>
        </div>
      )}
    </div>
  );
}

function ComparisonCell({ current, baseline, threshold, showPct, invert, precision = 2, isStale }) {
  const diff = current - baseline;
  const pct = baseline !== 0 ? ((current - baseline) / baseline) * 100 : 0;

  const isDeviated = invert
    ? diff < -threshold
    : Math.abs(diff) > threshold;

  const isGood = invert
    ? diff > 0
    : Math.abs(diff) <= threshold * 0.5;

  const color = isDeviated ? '#ff1744' : isGood ? '#00c853' : '#ffc107';
  const arrow = diff > 0.001 ? '↑' : diff < -0.001 ? '↓' : '→';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
      <span style={{ color: isStale ? '#5c6bc0' : '#e8eaf6', fontWeight: 600 }}>
        {current.toFixed(precision)}
        {isStale && <span style={{ fontSize: 8, color: '#5c6bc0', marginLeft: 3 }}>★</span>}
      </span>
      {!isStale && (
        <span style={{ fontSize: 10, color, fontWeight: 600 }}>
          {arrow} {diff > 0 ? '+' : ''}{showPct ? `${pct.toFixed(0)}%` : diff.toFixed(precision)}
        </span>
      )}
      <span style={{ fontSize: 9, color: '#5c6bc0' }}>
        {isStale ? '(baseline)' : `base: ${baseline}`}
      </span>
    </div>
  );
}

const thStyle = {
  padding: '10px 8px',
  textAlign: 'left',
  color: '#9fa8da',
  fontSize: 11,
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
};

const tdStyle = {
  padding: '10px 8px',
  color: '#9fa8da',
};
