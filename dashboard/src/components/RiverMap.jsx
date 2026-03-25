'use client';
import dynamic from 'next/dynamic';

// Next.js requires Leaflet to be dynamically imported to prevent 'window is not defined' SSR crashes.
const MapClient = dynamic(() => import('./MapClient'), {
  ssr: false,
  loading: () => (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9CA3AF', minHeight: '350px' }}>
      Loading geospatial telemetry...
    </div>
  )
});

export default function RiverMap(props) {
  return (
    <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
      <div className="card-header" style={{ padding: '16px', borderBottom: '1px solid #1F2937' }}>
        <span className="card-title">Geo Intelligence</span>
        <span className="card-badge" style={{ background: 'var(--info-bg)', color: 'var(--info)', border: '1px solid var(--info-border)' }}>
          {props.sensors?.length || 0} Nodes Live
        </span>
      </div>
      <div style={{ width: '100%', height: '380px', position: 'relative' }}>
        <MapClient {...props} />
      </div>
    </div>
  );
}
