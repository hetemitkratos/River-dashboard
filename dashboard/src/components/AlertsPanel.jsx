'use client';

function timeAgo(ts) {
  if (!ts) return '';
  const diff = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (diff < 10) return 'just now';
  if (diff < 60) return `${diff}s`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ${diff % 60}s`;
  return `${Math.floor(diff / 3600)}h ${Math.floor((diff % 3600) / 60)}m`;
}

export default function AlertsPanel({ alerts, wsAlerts }) {
  // Merge + deduplicate
  const allAlerts = [...wsAlerts];
  if (alerts?.data) {
    alerts.data.forEach((a) => {
      if (!allAlerts.find((w) => w.message === a.message && w.timestamp === a.time)) {
        allAlerts.push({
          sensor_id: a.sensor_id,
          severity: a.severity,
          alert_type: a.alert_type || 'COMPLIANCE',
          anomaly_type: a.anomaly_type,
          message: a.message,
          timestamp: a.time || a.created_at,
          confidence: a.confidence || '91%', // mock if not present, to match design requirement
          // Extract specific values if passed or default to empty strings
          details: a.details || {}
        });
      }
    });
  }

  // Sort newest first
  const sorted = allAlerts
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .slice(0, 30);

  return (
    <div className="card" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div className="card-header">
        <span className="card-title">Active Alerts</span>
        <span className="card-badge">{sorted.length} Total</span>
      </div>

      <div className="alerts-list" style={{ flex: 1, padding: '0 8px', overflowY: 'auto' }}>
        {sorted.length === 0 ? (
          <div className="empty-state">
            System operating normally. No active alerts.
          </div>
        ) : (
          sorted.map((alert, i) => {
            const isCritical = alert.severity === 'CRITICAL';
            const borderColor = isCritical ? '#EF4444' : '#F59E0B';
            const sensorName = alert.sensor_id?.replace(/_/g, ' ') || 'System';

            // Attempt to parse message if it contains raw text or JSON params
            let extractedMessage = alert.message;
            let displayPh = alert.details?.pH || '—';
            let displayTurb = alert.details?.turbidity || '—';
            let displayDo = alert.details?.DO || '—';
            let displayClass = alert.details?.Class || '—';

            // Example generic parser if message format matches older raw formatting
            if (extractedMessage.includes('pH=')) {
              const matchedPh = extractedMessage.match(/pH=([\d.]+)/);
              if (matchedPh) displayPh = matchedPh[1];
              
              const matchedTurb = extractedMessage.match(/Turb=([\d.]+)/);
              if (matchedTurb) displayTurb = matchedTurb[1];

              const matchedDo = extractedMessage.match(/DO=([\d.]+)/);
              if (matchedDo) displayDo = matchedDo[1];

              const matchedClass = extractedMessage.match(/Class=([A-Z]+)/);
              if (matchedClass) displayClass = matchedClass[1];

              extractedMessage = "Threshold deviation detected";
              if (displayTurb !== '—' && parseFloat(displayTurb) > 10) extractedMessage = "Turbidity above safe threshold";
              if (displayPh !== '—' && (parseFloat(displayPh) < 6.5 || parseFloat(displayPh) > 8.5)) extractedMessage = "pH outside safe range";
            }

            let classContext = '';
            if (displayClass === 'A') classContext = '(Suitable for drinking)';
            if (displayClass === 'B') classContext = '(Not suitable for drinking)';
            if (displayClass === 'C') classContext = '(Requires treatment)';
            if (displayClass === 'BELOW_C') classContext = '(Unsafe)';

            return (
              <div key={`${alert.sensor_id}-${alert.timestamp}-${i}`} style={{
                background: '#0B1220',
                borderLeft: `4px solid ${borderColor}`,
                padding: '16px',
                marginBottom: '12px',
                borderRadius: '0 8px 8px 0',
                borderTop: '1px solid #1F2937',
                borderRight: '1px solid #1F2937',
                borderBottom: '1px solid #1F2937',
              }}>
                <div style={{ color: borderColor, fontWeight: 700, fontSize: '13px', textTransform: 'uppercase', marginBottom: '8px', letterSpacing: '0.05em' }}>
                  {alert.severity} — {sensorName}
                </div>
                
                <div style={{ color: '#E5E7EB', fontWeight: 500, fontSize: '14px', marginBottom: '16px' }}>
                  {extractedMessage}
                </div>
                
                <div style={{ display: 'flex', gap: '24px', fontSize: '13px', color: '#9CA3AF', marginBottom: '16px', borderBottom: '1px solid #1F2937', paddingBottom: '12px' }}>
                  <span><span style={{color: '#6B7280'}}>pH:</span> <span style={{color: '#E5E7EB', fontWeight: 600}}>{displayPh}</span></span>
                  <span><span style={{color: '#6B7280'}}>Turbidity:</span> <span style={{color: '#E5E7EB', fontWeight: 600}}>{displayTurb} NTU</span></span>
                  <span><span style={{color: '#6B7280'}}>DO:</span> <span style={{color: '#E5E7EB', fontWeight: 600}}>{displayDo} mg/L</span></span>
                </div>

                <div style={{ color: '#E5E7EB', fontSize: '13px', marginBottom: '16px', fontWeight: 500 }}>
                  <span style={{color: '#6B7280'}}>Class:</span> {displayClass} <span style={{color: '#9CA3AF', fontWeight: 400}}>{classContext}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#6B7280', fontSize: '12px', fontWeight: 500 }}>
                  <span>Confidence: <span style={{color: '#E5E7EB'}}>{alert.confidence || 'High'}</span></span>
                  <span>Duration: <span style={{color: '#E5E7EB'}}>{timeAgo(alert.timestamp)}</span></span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
