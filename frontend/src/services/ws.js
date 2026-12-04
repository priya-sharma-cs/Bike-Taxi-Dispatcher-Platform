import { Client } from '@stomp/stompjs';

function resolveWsUrl() {
  const configured = (import.meta.env.VITE_WS_URL || '').trim();
  if (configured) return configured;

  const apiBase = (import.meta.env.VITE_API_BASE_URL || '').trim();
  if (apiBase) {
    const normalized = apiBase.replace(/\/+$/, '');
    if (normalized.startsWith('https://')) {
      return `${normalized.replace('https://', 'wss://')}/ws`;
    }
    if (normalized.startsWith('http://')) {
      return `${normalized.replace('http://', 'ws://')}/ws`;
    }
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export function subscribeToRideUpdates(rideId, { onMessage, onStatusChange }) {
  if (!rideId) return () => {};

  const brokerURL = resolveWsUrl();
  onStatusChange?.('CONNECTING');

  const client = new Client({
    brokerURL,
    reconnectDelay: 4000,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
    onConnect: () => {
      onStatusChange?.('CONNECTED');
      client.subscribe(`/topic/rides/${rideId}`, (frame) => {
        if (!frame.body) return;
        try {
          const ride = JSON.parse(frame.body);
          onMessage?.(ride);
        } catch {
          // Ignore malformed non-JSON frame
        }
      });
    },
    onStompError: () => {
      onStatusChange?.('ERROR');
    },
    onWebSocketClose: () => {
      onStatusChange?.('DISCONNECTED');
    },
    onWebSocketError: () => {
      onStatusChange?.('ERROR');
    },
  });

  client.activate();

  return () => {
    client.deactivate();
  };
}

export function subscribeToCaptainOffers(captainId, { onOffer, onStatusChange }) {
  if (!captainId) return () => {};

  const client = new Client({
    brokerURL: resolveWsUrl(),
    reconnectDelay: 4000,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
    onConnect: () => {
      onStatusChange?.('CONNECTED');
      client.subscribe(`/topic/captains/${captainId}/offers`, (frame) => {
        if (!frame.body) return;
        try {
          onOffer?.(JSON.parse(frame.body));
        } catch {
          // Ignore malformed offer messages; REST polling remains active.
        }
      });
    },
    onStompError: () => onStatusChange?.('ERROR'),
    onWebSocketClose: () => onStatusChange?.('DISCONNECTED'),
    onWebSocketError: () => onStatusChange?.('ERROR'),
  });

  onStatusChange?.('CONNECTING');
  client.activate();
  return () => client.deactivate();
}
