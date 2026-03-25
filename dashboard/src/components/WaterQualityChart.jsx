'use client';
import { useEffect, useRef, useMemo } from 'react';

export default function WaterQualityChart({ data, timerange, onTimerangeChange, sensors = [], selectedNode = 'all', onNodeSelect }) {
  const chartRef = useRef(null);
  const echartsRef = useRef(null);
  const chartInstance = useRef(null);

  const processedData = useMemo(() => {
    if (!data || data.length === 0) return [];
    
    if (selectedNode !== 'all') {
      return data.filter(d => d.sensor_id === selectedNode).sort((a,b) => new Date(a.time) - new Date(b.time));
    }

    // Aggregation for 'all' viewport averaging records into neat time buckets
    const grouped = {};
    data.forEach(d => {
       const ms = new Date(d.time).getTime();
       const bucket = ms - (ms % (60 * 1000)); // 1-minute buckets
       if (!grouped[bucket]) grouped[bucket] = { time: bucket, ph: 0, turbidity: 0, dissolved_oxygen: 0, count: 0 };
       grouped[bucket].ph += d.ph;
       grouped[bucket].turbidity += d.turbidity;
       grouped[bucket].dissolved_oxygen += d.dissolved_oxygen;
       grouped[bucket].count += 1;
    });

    return Object.values(grouped).map(g => ({
       time: new Date(g.time).toISOString(),
       ph: g.ph / g.count,
       turbidity: g.turbidity / g.count,
       dissolved_oxygen: g.dissolved_oxygen / g.count
    })).sort((a,b) => new Date(a.time) - new Date(b.time));
  }, [data, selectedNode]);

  useEffect(() => {
    import('echarts').then((echarts) => {
      echartsRef.current = echarts;
      if (chartRef.current && !chartInstance.current) {
        chartInstance.current = echarts.init(chartRef.current, null, { renderer: 'canvas' });
        window.addEventListener('resize', () => chartInstance.current?.resize());
      }
      updateChart(processedData);
    });

    return () => {
      chartInstance.current?.dispose();
      chartInstance.current = null;
    };
  }, []);

  // Debounced chart updates prevent flickering
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      updateChart(processedData);
    }, 150);
    return () => clearTimeout(timeoutId);
  }, [processedData]);

  function updateChart(chartData) {
    if (!chartInstance.current || !chartData || chartData.length === 0) return;

    const phSeries = chartData.map(d => [new Date(d.time).getTime(), parseFloat(d.ph.toFixed(2))]);
    const doSeries = chartData.map(d => [new Date(d.time).getTime(), parseFloat(d.dissolved_oxygen.toFixed(2))]);
    const turbSeries = chartData.map(d => [new Date(d.time).getTime(), parseFloat(d.turbidity.toFixed(2))]);

    const option = {
      backgroundColor: 'transparent',
      animation: false,
      tooltip: {
        trigger: "axis",
        backgroundColor: "#111827",
        borderColor: "#374151",
        textStyle: { color: "#E5E7EB", fontFamily: 'Inter' }
      },
      legend: {
        data: ["pH", "DO", "Turbidity"],
        textStyle: { color: "#9CA3AF" },
        top: 0
      },
      grid: { left: '3%', right: '3%', bottom: '15%', top: '15%', containLabel: true },
      xAxis: {
        type: "time",
        axisLabel: { color: "#9CA3AF", fontSize: 10 },
        splitLine: { show: false },
        axisLine: { lineStyle: { color: '#1F2937' } }
      },
      yAxis: [
        {
          type: "value",
          name: "pH / DO",
          nameTextStyle: { color: '#6B7280', padding: [0, 8, 0, 0] },
          axisLabel: { color: "#9CA3AF" },
          splitLine: { lineStyle: { color: '#1F2937', type: 'dashed' } }
        },
        {
          type: "value",
          name: "Turbidity",
          nameTextStyle: { color: '#6B7280', padding: [0, 0, 0, 8] },
          axisLabel: { color: "#9CA3AF" },
          splitLine: { show: false }
        }
      ],
      dataZoom: [
        { type: "inside" },
        { 
          type: "slider",
          borderColor: 'transparent',
          backgroundColor: '#1F2937',
          fillerColor: 'rgba(59, 130, 246, 0.2)',
          textStyle: { color: '#9CA3AF' },
          bottom: '2%',
          handleStyle: { color: '#4B5563' }
        }
      ],
      series: [
        {
          name: "pH",
          type: "line",
          smooth: true,
          data: phSeries,
          lineStyle: { width: 2, color: '#3B82F6' },
          itemStyle: { color: '#3B82F6' },
          showSymbol: false
        },
        {
          name: "DO",
          type: "line",
          smooth: true,
          data: doSeries,
          lineStyle: { width: 2, color: '#22C55E' },
          itemStyle: { color: '#22C55E' },
          showSymbol: false
        },
        {
          name: "Turbidity",
          type: "line",
          yAxisIndex: 1,
          smooth: true,
          data: turbSeries,
          lineStyle: { width: 2, color: '#F59E0B' },
          itemStyle: { color: '#F59E0B' },
          showSymbol: false
        }
      ]
    };

    // NOTE: false here is crucial to preserve bounding state + zoom tracking!
    chartInstance.current.setOption(option, { notMerge: false });
  }

  const ranges = ['1h', '6h', '24h', '7d'];

  return (
    <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <div className="card-header" style={{ display: 'flex', flexDirection: 'column', gap: '16px', paddingBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="card-title">Trend Chart</span>
          <div className="timerange-selector">
            {ranges.map((r) => (
              <button
                key={r}
                className={`timerange-btn ${timerange === r ? 'active' : ''}`}
                onClick={() => onTimerangeChange(r)}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
        
        {/* Node Selector Tab Bar */}
        <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px', scrollbarWidth: 'none' }}>
          <button 
            style={{ 
              padding: '6px 14px', borderRadius: '6px', fontSize: '13px', fontWeight: 600, whiteSpace: 'nowrap',
              background: selectedNode === 'all' ? '#1F2937' : 'transparent',
              color: selectedNode === 'all' ? '#FFFFFF' : '#9CA3AF',
              border: '1px solid', borderColor: selectedNode === 'all' ? '#374151' : 'transparent',
              cursor: 'pointer', transition: 'all 0.2s', letterSpacing: '0.02em'
            }}
            onClick={() => onNodeSelect('all')}
          >
            All Nodes
          </button>
          
          {sensors && sensors.map((node) => (
            <button
              key={node.sensor_id}
              style={{
                padding: '6px 14px', borderRadius: '6px', fontSize: '13px', fontWeight: 600, whiteSpace: 'nowrap',
                background: selectedNode === node.sensor_id ? '#1F2937' : 'transparent',
                color: selectedNode === node.sensor_id ? '#FFFFFF' : '#9CA3AF',
                border: '1px solid', borderColor: selectedNode === node.sensor_id ? '#374151' : 'transparent',
                cursor: 'pointer', transition: 'all 0.2s', letterSpacing: '0.02em', textTransform: 'capitalize'
              }}
              onClick={() => onNodeSelect(node.sensor_id)}
            >
              {node.sensor_id.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </div>
      <div style={{ flex: 1, minHeight: '380px' }}>
        <div ref={chartRef} style={{ width: '100%', height: '100%' }} />
      </div>
    </div>
  );
}
