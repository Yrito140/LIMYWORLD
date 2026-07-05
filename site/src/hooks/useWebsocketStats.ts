import { useEffect, useState } from 'react';

export interface WebsocketStatsData {
  online: number;
  maxOnline: number;
  totalPlayers: number;
  uptime: string;
  players: string[];
  topWealth: { nickname: string; balance: number; rank: string }[];
  topStates: { name: string; population: number; wealth: number }[];
  latestRegistrations: { nickname: string; regDate: string }[];
}

export function useWebsocketStats() {
  const [stats, setStats] = useState<WebsocketStatsData>({
    online: 0,
    maxOnline: 847,
    totalPlayers: 125420,
    uptime: '99.9%',
    players: [],
    topWealth: [],
    topStates: [],
    latestRegistrations: [],
  });

  useEffect(() => {
    const wsUrl = process.env.NEXT_PUBLIC_WS_URL || `ws://${window.location.hostname}:3001`;
    let socket: WebSocket | null = null;
    let reconnectTimer: NodeJS.Timeout | null = null;

    function connect() {
      socket = new WebSocket(wsUrl);

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          if (message.type === 'initial_stats' || message.type === 'stats_update') {
            setStats((prev) => ({
              ...prev,
              ...message.data,
            }));
          }
        } catch (err) {
          console.error('[WS] Failed to parse message:', err);
        }
      };

      socket.onclose = () => {
        reconnectTimer = setTimeout(connect, 5000);
      };

      socket.onerror = (err) => {
        console.error('[WS] Connection error:', err);
        socket?.close();
      };
    }

    connect();

    return () => {
      if (socket) {
        socket.onclose = null;
        socket.close();
      }
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
    };
  }, []);

  return stats;
}
