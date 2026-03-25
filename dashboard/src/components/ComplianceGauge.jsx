'use client';

export default function CompliancePanel({ sensors }) {
  if (!sensors || sensors.length === 0) {
    return (
      <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div className="card-header">
          <span className="card-title">Water Classification</span>
        </div>
        <div className="empty-state">No sensor data available</div>
      </div>
    );
  }

  // Count sensors in each class
  const classCounts = { A: 0, B: 0, C: 0, BELOW_C: 0 };
  let worstClass = 'A';

  sensors.forEach((s) => {
    // Determine class for this individual sensor
    let sClass = 'A';
    // Simplified logic: pH 6.5-8.5, DO >= 6, Turb < 5 -> A
    // pH 6.5-8.5, DO >= 5, Turb < 10 -> B
    // pH 6-9, DO >= 4, Turb < 50 -> C
    // Else -> BELOW_C

    if (s.latest_ph < 6.0 || s.latest_ph > 9.0 || s.latest_do < 4 || s.latest_turbidity > 50) {
      sClass = 'BELOW_C';
    } else if (s.latest_ph < 6.5 || s.latest_ph > 8.5 || s.latest_do < 5 || s.latest_turbidity > 10) {
      sClass = 'C';
    } else if (s.latest_do < 6 || s.latest_turbidity > 5) {
      sClass = 'B';
    } else {
      sClass = 'A';
    }

    classCounts[sClass]++;
    
    // Track worst overall class for interpretation
    if (sClass === 'BELOW_C') worstClass = 'BELOW_C';
    else if (sClass === 'C' && worstClass !== 'BELOW_C') worstClass = 'C';
    else if (sClass === 'B' && worstClass === 'A') worstClass = 'B';
  });

  const interpretations = {
    A: { details: ['Water is safe for drinking', 'Minimal to no treatment required'], color: 'var(--success)' },
    B: { details: ['Water is NOT safe for drinking', 'Suitable for outdoor bathing'], color: 'var(--success)' },
    C: { details: ['Water is NOT safe for drinking', 'Most regions require treatment before use'], color: 'var(--warning)' },
    BELOW_C: { details: ['Water is unsafe for direct contact or drinking', 'Immediate remediation required'], color: 'var(--critical)' },
  };

  const currentInterpretation = interpretations[worstClass];

  return (
    <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <div className="card-header">
        <span className="card-title">Water Classification</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1, paddingTop: '8px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <span className="text-body" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>Class A</span>
          <div style={{ textAlign: 'right' }}>
            <div className="text-body" style={{ fontWeight: 600, color: '#E5E7EB' }}>{classCounts.A} sensors</div>
            <div style={{ color: '#6B7280', fontSize: '12px' }}>(Drinking quality)</div>
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <span className="text-body" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>Class B</span>
          <div style={{ textAlign: 'right' }}>
            <div className="text-body" style={{ fontWeight: 600, color: '#E5E7EB' }}>{classCounts.B} sensors</div>
            <div style={{ color: '#6B7280', fontSize: '12px' }}>(Bathing quality)</div>
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <span className="text-body" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>Class C</span>
          <div style={{ textAlign: 'right' }}>
            <div className="text-body" style={{ fontWeight: 600, color: '#E5E7EB' }}>{classCounts.C} sensors</div>
            <div style={{ color: '#6B7280', fontSize: '12px' }}>(Requires treatment)</div>
          </div>
        </div>
        
        {classCounts.BELOW_C > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <span className="text-body" style={{ color: 'var(--critical)', fontWeight: 600 }}>Below C</span>
            <div style={{ textAlign: 'right' }}>
              <div className="text-body" style={{ fontWeight: 600, color: 'var(--critical)' }}>{classCounts.BELOW_C} sensors</div>
              <div style={{ color: '#EF4444', fontSize: '12px' }}>(Toxic / Unsafe)</div>
            </div>
          </div>
        )}
      </div>

      <div style={{ marginTop: '24px', paddingTop: '16px', borderTop: '1px solid var(--border-subtle)' }}>
        <div className="text-small" style={{ marginBottom: '8px', textTransform: 'uppercase', color: '#9CA3AF' }}>Interpretation:</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {currentInterpretation.details.map((line, idx) => (
             <div key={idx} className="text-body" style={{ color: currentInterpretation.color, fontWeight: 500 }}>
               {line}
             </div>
          ))}
        </div>
      </div>
    </div>
  );
}
