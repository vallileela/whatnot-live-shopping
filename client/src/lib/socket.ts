import { io, Socket } from 'socket.io-client';
import { getApiBaseUrl } from './api';

let sharedSocket: Socket | null = null;
let lastUrl = '';

export function getSocket(): Socket {
  const base = getApiBaseUrl();
  if (!sharedSocket || lastUrl !== base) {
    sharedSocket?.disconnect();
    lastUrl = base;
    sharedSocket = io(base || '/', {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      autoConnect: true,
    });
  }
  return sharedSocket;
}
