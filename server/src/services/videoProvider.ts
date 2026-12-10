/**
 * Abstraction for live video streaming.
 *
 * The MVP ships with BuiltinWebRTCProvider (Socket.IO WebRTC peer-to-peer signaling
 * with a client-side demo canvas fallback when no webcam is attached).
 * In production, swap this implementation for LiveKit (livekit-server-sdk) or Mux
 * without changing any auction or room business logic.
 */
export interface VideoSessionToken {
  provider: 'webrtc-p2p' | 'livekit' | 'mux';
  roomId: string;
  role: 'host' | 'viewer';
  iceServers: Array<{ urls: string | string[] }>;
  token?: string;
}

export interface VideoProvider {
  createSessionToken(showId: string, userId: string, role: 'host' | 'viewer'): Promise<VideoSessionToken>;
}

export class BuiltinWebRTCProvider implements VideoProvider {
  async createSessionToken(
    showId: string,
    _userId: string,
    role: 'host' | 'viewer',
  ): Promise<VideoSessionToken> {
    return {
      provider: 'webrtc-p2p',
      roomId: `show:${showId}`,
      role,
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    };
  }
}

export const videoProvider: VideoProvider = new BuiltinWebRTCProvider();
