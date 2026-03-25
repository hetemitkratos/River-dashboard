export default function KeyMetricsGrid({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="metrics-grid">
        <MetricCard label="System pH Average" value="--" status="offline" />
        <MetricCard label="System Turbidity (NTU)" value="--" status="offline" />
        <MetricCard label="System Dissolved O2" value="--" status="offline" />
      </div>
    );
  }

  // Calculate aggregates
  const avgPh = data.reduce((sum, d) => sum + d.latest_ph, 0) / data.length;
  const avgTurbidity = data.reduce((sum, d) => sum + d.latest_turbidity, 0) / data.length;
  const avgDO = data.reduce((sum, d) => sum + d.latest_do, 0) / data.length;

  let phStatus = 'good';
  let phText = 'Within normal range';
  if (avgPh < 6.5 || avgPh > 8.5) {
    phStatus = 'critical';
    phText = 'Outside acceptable range';
  }

  let turbStatus = 'good';
  let turbText = 'Normal clarity';
  if (avgTurbidity > 50) {
    turbStatus = 'critical';
    turbText = 'High particulate matter';
  } else if (avgTurbidity > 5) {
    turbStatus = 'warning';
    turbText = 'Moderate turbidity';
  }

  let doStatus = 'good';
  let doText = 'Healthy oxygenation';
  if (avgDO < 4) {
    doStatus = 'critical';
    doText = 'Hypoxic conditions detected';
  } else if (avgDO < 6) {
    doStatus = 'warning';
    doText = 'Sub-optimal oxygenation';
  }

  return (
    <div className="metrics-grid">
      <MetricCard label="System pH Average" value={avgPh.toFixed(2)} status={phStatus} subtext={phText} />
      <MetricCard label="System Turbidity (NTU)" value={avgTurbidity.toFixed(1)} status={turbStatus} subtext={turbText} />
      <MetricCard label="System Dissolved O2 (mg/L)" value={avgDO.toFixed(2)} status={doStatus} subtext={doText} />
    </div>
  );
}

function MetricCard({ label, value, status, subtext = 'No data available' }) {
  // SaaS styling mapping without glows or emojis
  const statusColorMap = {
    critical: 'var(--critical)',
    warning: 'var(--warning)',
    good: 'var(--success)',
    offline: 'var(--text-muted)'
  };
  const color = statusColorMap[status] || 'var(--text-muted)';

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div className="text-small" style={{ fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        {label}
      </div>
      <div className="text-h1" style={{ color: 'var(--text-primary)', fontSize: '32px' }}>
        {value}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
        <div style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: color }} />
        <div className="text-small" style={{ color: 'var(--text-secondary)' }}>
          {subtext}
        </div>
      </div>
    </div>
  );
}
