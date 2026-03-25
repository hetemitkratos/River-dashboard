'use client';
import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * WebSocket hook for real-time dashboard updates
 */
export function useWebSocket() {
  const ws = useRef(null);
  const [connected, setConnected] = useState(false);
  const [lastReading, setLastReading] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [offlineSensors, setOfflineSensors] = useState([]);
  const reconnectTimer = useRef(null);

  const connect = useCallback(() => {
    const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:3001';
    const wsUrl = `${WS_URL}/ws`;

    try {
      ws.current = new WebSocket(wsUrl);

      ws.current.onopen = () => {
        setConnected(true);
        console.log('[WS] Connected');
      };

      ws.current.onclose = () => {
        setConnected(false);
        console.log('[WS] Disconnected, reconnecting in 3s...');
        reconnectTimer.current = setTimeout(connect, 3000);
      };

      ws.current.onerror = (err) => {
        console.error('[WS] Error:', err);
      };

      ws.current.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          switch (msg.event) {
            case 'reading':
              setLastReading(msg.data);
              break;
            case 'alert':
              setAlerts((prev) => [msg.data, ...prev].slice(0, 50));
              break;
            case 'sensor_offline':
              setOfflineSensors((prev) => {
                const exists = prev.find((s) => s.sensor_id === msg.data.sensor_id);
                if (exists) return prev;
                return [...prev, msg.data];
              });
              break;
          }
        } catch (err) {
          console.error('[WS] Parse error:', err);
        }
      };
    } catch (err) {
      console.error('[WS] Connection failed:', err);
      reconnectTimer.current = setTimeout(connect, 3000);
    }
  }, []);

  useEffect(() => {
    connect();
    return () => {
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      if (ws.current) ws.current.close();
    };
  }, [connect]);

  return { connected, lastReading, alerts, offlineSensors };
}
