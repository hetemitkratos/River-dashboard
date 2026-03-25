'use client';
import { useMemo } from 'react';

export default function WqiPanel({ latestReadings }) {
  // Compute fleet average WQI or just display the worst one
  const { averageScore, status, trend, worstSensor } = useMemo(() => {
    const readings = Object.values(latestReadings);
    if (!readings || readings.length === 0) return { averageScore: 0, status: 'UNKNOWN', trend: 'STABLE', worstSensor: null };

    let total = 0;
    let worst = null;
    let degradingCount = 0;

    readings.forEach(r => {
      if (r.wqi) {
        total += r.wqi.score;
        if (!worst || r.wqi.score < worst.wqi.score) worst = r;
        if (r.wqi.trend === 'DEGRADING') degradingCount++;
      }
    });

    const avg = Math.round(total / readings.length);
    let st = 'POOR';
    let color = 'var(--critical)';
    if (avg > 80) { st = 'GOOD'; color = 'var(--success)'; }
    else if (avg >= 50) { st = 'MODERATE'; color = 'var(--warning)'; }

    const overallTrend = degradingCount > readings.length / 2 ? 'DEGRADING' : (worst?.wqi?.trend || 'STABLE');

    return { averageScore: avg, status: st, trend: overallTrend, worstSensor: worst?.sensor_id, color };
  }, [latestReadings]);

  if (!averageScore) return null;

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="card-header">
        <span className="card-title">Water Quality Index</span>
        <span className="card-badge" style={{ background: 'var(--info-bg)', color: 'var(--info)', border: '1px solid var(--info-border)' }}>
          System Avg
        </span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <div style={{ fontSize: '36px', fontWeight: 700, color: '#F9FAFB', lineHeight: 1 }}>
            {averageScore} <span style={{ fontSize: '14px', color: '#6B7280', fontWeight: 500 }}>/ 100</span>
          </div>
          <div style={{ fontSize: '13px', fontWeight: 600, color: status === 'GOOD' ? 'var(--success)' : status === 'MODERATE' ? 'var(--warning)' : 'var(--critical)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {status}
          </div>
        </div>

        <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <div style={{ fontSize: '13px', color: '#9CA3AF', fontWeight: 500 }}>
            Last 10 mins:
          </div>
          <div style={{ fontSize: '14px', fontWeight: 600, color: trend === 'DEGRADING' ? 'var(--critical)' : trend === 'IMPROVING' ? 'var(--success)' : '#9CA3AF' }}>
            {trend === 'DEGRADING' ? '↓ ' : trend === 'IMPROVING' ? '↑ ' : '→ '}{trend}
          </div>
        </div>
      </div>

      {worstSensor && (
        <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #1F2937', fontSize: '12px', color: '#9CA3AF' }}>
          Worst affected node: <span style={{ color: '#E5E7EB', fontWeight: 600 }}>{worstSensor.replace(/_/g, ' ')}</span>
        </div>
      )}
    </div>
  );
}
