'use client';
import React, { useState, useEffect, useCallback } from 'react';
import Header from '../components/Header';
import KeyMetricsGrid from '../components/KeyMetricsGrid';
import AlertsPanel from '../components/AlertsPanel';
import WaterQualityChart from '../components/WaterQualityChart';
import ComplianceGauge from '../components/ComplianceGauge';
import SensorTable from '../components/SensorTable';
import RiverMap from '../components/RiverMap';
import ExplainabilityPanel from '../components/ExplainabilityPanel';
import BaselinePanel from '../components/BaselinePanel';
import WeatherPanel from '../components/WeatherPanel';
import WqiPanel from '../components/WqiPanel';
import EventPanel from '../components/EventPanel';
import RootCausePanel from '../components/RootCausePanel';

import { getSensors, getWaterQuality, getAlerts } from '../lib/api';
import { useWebSocket } from '../lib/ws';

export default function Dashboard() {
  const [sensors, setSensors] = useState([]);
  const [waterQuality, setWaterQuality] = useState([]);
  const [alertsData, setAlertsData] = useState({ data: [], total: 0 });
  const [timerange, setTimerange] = useState('24h');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [latestReadings, setLatestReadings] = useState({});
  const [selectedNode, setSelectedNode] = useState('all');
  
  const { connected, lastReading, alerts: wsAlerts } = useWebSocket();

  const fetchData = useCallback(async () => {
    try {
      const [sensorsRes, wqRes, alertsRes] = await Promise.all([
        getSensors().catch(() => ({ data: [] })),
        getWaterQuality({ timerange }).catch(() => ({ data: [] })),
        getAlerts({ timerange }).catch(() => ({ data: [], total: 0 })),
      ]);
      setSensors(sensorsRes.data || []);
      setWaterQuality(wqRes.data || []);
      setAlertsData(alertsRes);
      setError(null);
    } catch (err) {
      setError('Unable to connect to the API. Make sure the ingestion server is running.');
    } finally {
      setLoading(false);
    }
  }, [timerange]);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 10000);
    return () => clearInterval(interval);
  }, [fetchData]);

  // Real-time sensor updates via WebSocket
  useEffect(() => {
    if (!lastReading) return;
    setSensors((prev) =>
      prev.map((s) =>
        s.sensor_id === lastReading.sensor_id
          ? {
              ...s,
              latest_ph: lastReading.pH,
              latest_turbidity: lastReading.turbidity,
              latest_do: lastReading.DO,
              latest_status: lastReading.compliance,
              latest_reading_time: lastReading.timestamp,
              is_online: true,
            }
          : s
      )
    );
    setLatestReadings((prev) => ({
      ...prev,
      [lastReading.sensor_id]: lastReading,
    }));
  }, [lastReading]);

  if (loading) {
    return (
      <div className="app-container">
        <div className="status-bar"><div className="skeleton" style={{width: 200, height: 24}}/></div>
        <div className="metrics-grid">
          {[1, 2, 3].map((i) => (
            <div key={i} className="card">
              <div className="skeleton" style={{ width: '40%', height: 14, marginBottom: 8 }} />
              <div className="skeleton" style={{ width: '60%', height: 32 }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const activeSensors = sensors.filter(s => {
    if(!s.latest_reading_time) return false;
    return (Date.now() - new Date(s.latest_reading_time).getTime()) < 120000;
  }).length;

  return (
    <div className="app-container">
      {/* 🔴 ROW 1 — SYSTEM STATUS BAR */}
      <Header 
        connected={connected} 
        lastReading={lastReading} 
        alertsCount={wsAlerts.length}
        activeSensors={activeSensors}
        totalSensors={sensors.length}
      />

      {error && (
        <div className="card" style={{ borderColor: 'var(--warning)', background: 'var(--warning-bg)' }}>
          <p className="text-body text-warning">System Communication Error: {error}</p>
        </div>
      )}

      {/* ADDITIONAL METRICS ROW (Not formally defined as a row, but requested to stay as Key Metrics) */}
      <KeyMetricsGrid data={sensors} />

      {/* 🔵 ROW 2 — MAIN GRID (2fr 1fr) */}
      <div className="main-content-grid">
        {/* LEFT (70%) — CORE ANALYTICS (Trend + Map) */}
        <div className="stacked-panel">
          <WaterQualityChart 
            data={waterQuality} 
            timerange={timerange} 
            onTimerangeChange={setTimerange} 
            sensors={sensors}
            selectedNode={selectedNode}
            onNodeSelect={setSelectedNode}
          />
          
          {/* Map wrapper to bound its height similarly to Chart or nicely fit */}
          <div className="card" style={{ flex: 1, minHeight: '380px', display: 'flex', flexDirection: 'column' }}>
            <div className="card-header">
              <span className="card-title">Sensor Topology</span>
            </div>
            <div style={{ flex: 1, borderRadius: '6px', overflow: 'hidden' }}>
              <RiverMap 
                sensors={sensors} 
                selectedNode={selectedNode}
                onNodeSelect={setSelectedNode}
              />
            </div>
          </div>
        </div>
        
        {/* RIGHT (30%) — DECISION PANELS (Alerts + Explainability) */}
        <div className="stacked-panel">
          <WqiPanel latestReadings={latestReadings} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <EventPanel latestReadings={latestReadings} />
            <RootCausePanel latestReadings={latestReadings} />
          </div>
          <AlertsPanel alerts={alertsData} wsAlerts={wsAlerts} />
          <ExplainabilityPanel latestReadings={latestReadings} />
        </div>
      </div>

      {/* 🟢 ROW 3 — SUPPORTING DATA (2fr 1fr) */}
      <div className="supporting-grid">
        {/* LEFT: Sensor Fleet Table + Weather */}
        <div className="stacked-panel">
          <SensorTable sensors={sensors} />
          <div className="card" style={{ padding: 0, overflow: 'hidden', background: 'transparent', border: 'none' }}>
            <WeatherPanel sensors={sensors} />
          </div>
        </div>
        
        {/* RIGHT: Compliance + Baseline */}
        <div className="stacked-panel">
          <ComplianceGauge sensors={sensors} />
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
             <BaselinePanel latestReadings={latestReadings} />
          </div>
        </div>
      </div>
      
    </div>
  );
}
