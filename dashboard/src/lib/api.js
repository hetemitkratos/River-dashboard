/**
 * REST API Client for the Ingestion API
 */
const API_BASE = typeof window !== 'undefined'
  ? (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001')
  : 'http://ingestion-api:3001';

async function fetchAPI(endpoint, params = {}) {
  const url = new URL(`${API_BASE}${endpoint}`);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null) url.searchParams.set(k, v);
  });

  const res = await fetch(url.toString(), {
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
  });

  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

export async function getSensors() {
  return fetchAPI('/api/sensors');
}

export async function getWaterQuality(params = {}) {
  return fetchAPI('/api/water-quality', params);
}

export async function getAlerts(params = {}) {
  return fetchAPI('/api/alerts', params);
}

export async function getSensorHealth() {
  return fetchAPI('/api/sensor-health');
}

export async function getComplianceTimeline(params = {}) {
  return fetchAPI('/api/compliance-timeline', params);
}
