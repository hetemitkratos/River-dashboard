'use client';
import { useEffect, useRef } from 'react';

export default function WaterQualityChart({ data, timerange, onTimerangeChange }) {
  const chartRef = useRef(null);
  const echartsRef = useRef(null);
  const chartInstance = useRef(null);

  useEffect(() => {
    import('echarts').then((echarts) => {
      echartsRef.current = echarts;
      if (chartRef.current && !chartInstance.current) {
        chartInstance.current = echarts.init(chartRef.current, null, { renderer: 'canvas' });
        window.addEventListener('resize', () => chartInstance.current?.resize());
      }
      updateChart();
    });

    return () => {
      chartInstance.current?.dispose();
      chartInstance.current = null;
    };
  }, []);

  useEffect(() => {
    updateChart();
  }, [data]);

  function updateChart() {
    if (!chartInstance.current || !data || data.length === 0) return;

    const sorted = data;
    const times = sorted.map((d) =>
      new Date(d.time).toLocaleTimeString('en-IN', {
        hour: '2-digit', minute: '2-digit', second: '2-digit',
      })
    );
    const phData = sorted.map((d) => d.ph);
    const turbData = sorted.map((d) => d.turbidity);
    const doData = sorted.map((d) => d.dissolved_oxygen);

    const option = {
      backgroundColor: 'transparent',
      animation: false, // minimalist SaaS usually has subtle or no animation
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#111827',
        borderColor: '#1F2937',
        borderWidth: 1,
        textStyle: { color: '#E5E7EB', fontFamily: 'Inter', fontSize: 12 },
        axisPointer: { type: 'line', lineStyle: { color: '#374151', type: 'solid' } },
        formatter: (params) => {
          let html = `<div style="margin-bottom: 4px; font-weight: 600; color: #9CA3AF;">${params[0].axisValue}</div>`;
          params.forEach((param) => {
            const val = parseFloat(param.value || 0).toFixed(2);
            let insight = '';
            
            if (param.seriesName === 'pH') {
              insight = (val < 6.5 || val > 8.5) ? ' (Anomaly)' : ' (Normal)';
            } else if (param.seriesName === 'Turbidity') {
              insight = val > 5 ? ' (Above Baseline)' : ' (Normal)';
            } else if (param.seriesName === 'DO') {
              insight = val < 4 ? ' (Hypoxic)' : ' (Healthy)';
            }

            html += `
              <div style="display: flex; justify-content: space-between; gap: 16px; margin-top: 4px;">
                <span style="color: ${param.color}; display: flex; align-items: center; gap: 6px;">
                  <span style="width: 8px; height: 8px; border-radius: 50%; background: ${param.color};"></span>
                  ${param.seriesName}
                </span>
                <span>
                  <span style="font-weight: 600;">${val}</span>
                  <span style="color: #6B7280; font-size: 11px;">${insight}</span>
                </span>
              </div>
            `;
          });
          return html;
        },
      },
      legend: {
        top: 0,
        textStyle: { color: '#9CA3AF', fontFamily: 'Inter', fontSize: 12, fontWeight: 500 },
        itemGap: 24,
        icon: 'circle',
        itemWidth: 8,
        itemHeight: 8,
      },
      grid: {
        left: '2%',
        right: '2%',
        bottom: '8%',
        top: '12%',
        containLabel: true,
      },
      dataZoom: [
        {
          type: 'inside',
          start: 0,
          end: 100,
        },
        {
          start: 0,
          end: 100,
          handleIcon: 'path://M10.7,11.9v-1.3H9.3v1.3c-4.9,0.3-8.8,4.4-8.8,9.4c0,5,3.9,9.1,8.8,9.4v1.3h1.3v-1.3c4.9-0.3,8.8-4.4,8.8-9.4C19.5,16.3,15.6,12.2,10.7,11.9z M13.3,24.4H6.7V23h6.6V24.4z M13.3,19.6H6.7v-1.4h6.6V19.6z',
          handleSize: '80%',
          handleStyle: { color: '#4B5563', shadowBlur: 3, shadowColor: 'rgba(0, 0, 0, 0.6)', shadowOffsetX: 2, shadowOffsetY: 2 },
          textStyle: { color: '#9CA3AF' },
          borderColor: 'transparent',
          backgroundColor: 'rgba(31, 41, 55, 0.1)',
          dataBackground: {
            lineStyle: { opacity: 0.1, color: '#9CA3AF' },
            areaStyle: { opacity: 0.1, color: '#9CA3AF' }
          },
          selectedDataBackground: {
            lineStyle: { opacity: 0.8, color: '#3B82F6' },
            areaStyle: { opacity: 0.2, color: '#3B82F6' }
          },
          fillerColor: 'rgba(59, 130, 246, 0.15)',
          bottom: '1%'
        }
      ],
      xAxis: {
        type: 'category',
        data: times,
        axisLine: { lineStyle: { color: '#1F2937' } },
        axisLabel: { color: '#6B7280', fontSize: 10, rotate: 0, align: 'center', interval: Math.floor(times.length / 6) },
        axisTick: { show: false },
        splitLine: { show: false },
      },
      yAxis: [
        {
          type: 'value',
          name: 'pH / DO',
          nameTextStyle: { color: '#6B7280', align: 'right', padding: [0, 8, 0, 0] },
          min: 0,
          max: 14,
          axisLine: { show: false },
          axisLabel: { color: '#6B7280', fontSize: 10 },
          splitLine: { lineStyle: { color: '#1F2937', type: 'dashed' } },
        },
        {
          type: 'value',
          name: 'Turbidity (NTU)',
          nameTextStyle: { color: '#6B7280', align: 'left', padding: [0, 0, 0, 8] },
          axisLine: { show: false },
          axisLabel: { show: true, color: '#6B7280', fontSize: 10 },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: 'pH',
          type: 'line',
          data: phData,
          yAxisIndex: 0,
          smooth: true,
          showSymbol: false,
          lineStyle: { width: 1.5, color: '#3B82F6' },
          itemStyle: { color: '#3B82F6' },
        },
        {
          name: 'Turbidity',
          type: 'line',
          data: turbData,
          yAxisIndex: 1, // hidden axis
          smooth: true,
          showSymbol: false,
          lineStyle: { width: 1.5, color: '#F59E0B' },
          itemStyle: { color: '#F59E0B' },
        },
        {
          name: 'DO',
          type: 'line',
          data: doData,
          yAxisIndex: 0,
          smooth: true,
          showSymbol: false,
          lineStyle: { width: 1.5, color: '#22C55E' },
          itemStyle: { color: '#22C55E' },
        },
      ],
    };

    chartInstance.current.setOption(option, true);
  }

  const ranges = ['1h', '6h', '24h', '7d'];

  return (
    <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <div className="card-header">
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
      <div style={{ flex: 1, minHeight: '380px' }}>
        <div ref={chartRef} style={{ width: '100%', height: '100%' }} />
      </div>
    </div>
  );
}
