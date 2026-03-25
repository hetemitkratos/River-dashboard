'use client';
import { useEffect, useState } from 'react';

function AnimatedValue({ value, decimals = 1 }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const target = parseFloat(value) || 0;
    const start = display;
    const diff = target - start;
    const steps = 20;
    let step = 0;

    const timer = setInterval(() => {
      step++;
      const progress = step / steps;
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      setDisplay(start + diff * eased);
      if (step >= steps) clearInterval(timer);
    }, 30);

    return () => clearInterval(timer);
  }, [value]);

  return <>{display.toFixed(decimals)}</>;
}

export default function StatsCards({ sensors, alertCount }) {
  // Calculate averages from sensor data
  const avgPH = sensors.length
    ? sensors.reduce((s, d) => s + (d.latest_ph || 0), 0) / sensors.length
    : 0;
  const avgTurbidity = sensors.length
    ? sensors.reduce((s, d) => s + (d.latest_turbidity || 0), 0) / sensors.length
    : 0;
  const avgDO = sensors.length
    ? sensors.reduce((s, d) => s + (d.latest_do || 0), 0) / sensors.length
    : 0;
  const onlineCount = sensors.filter((s) => s.is_online).length;

  const stats = [
    {
      icon: '⚗️',
      label: 'Avg pH Level',
      value: avgPH,
      decimals: 2,
      color: 'cyan',
      trend: avgPH >= 6.5 && avgPH <= 8.5 ? 'Within BIS range' : 'Outside BIS range',
      trendDir: avgPH >= 6.5 && avgPH <= 8.5 ? 'neutral' : 'down',
    },
    {
      icon: '🌊',
      label: 'Avg Turbidity (NTU)',
      value: avgTurbidity,
      decimals: 1,
      color: 'emerald',
      trend: `${onlineCount}/${sensors.length} sensors online`,
      trendDir: 'neutral',
    },
    {
      icon: '💨',
      label: 'Avg Dissolved O₂ (mg/L)',
      value: avgDO,
      decimals: 2,
      color: 'amber',
      trend: avgDO >= 5 ? 'Class B+ compliant' : 'Below Class B',
      trendDir: avgDO >= 5 ? 'up' : 'down',
    },
    {
      icon: '🚨',
      label: 'Active Alerts (24h)',
      value: alertCount,
      decimals: 0,
      color: 'crimson',
      trend: alertCount === 0 ? 'All clear' : 'Needs attention',
      trendDir: alertCount === 0 ? 'up' : 'down',
    },
  ];

  return (
    <div className="stats-row">
      {stats.map((stat) => (
        <div key={stat.label} className={`card stat-card ${stat.color}`}>
          <div className={`stat-icon ${stat.color}`}>{stat.icon}</div>
          <div className="stat-value">
            <AnimatedValue value={stat.value} decimals={stat.decimals} />
          </div>
          <div className="stat-label">{stat.label}</div>
          <div className={`stat-trend ${stat.trendDir}`}>
            {stat.trendDir === 'up' ? '↑' : stat.trendDir === 'down' ? '↓' : '→'} {stat.trend}
          </div>
        </div>
      ))}
    </div>
  );
}
