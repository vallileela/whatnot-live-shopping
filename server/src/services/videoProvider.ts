import { AccessToken } from 'livekit-server-sdk';

export interface VideoSessionToken {
  provider: 'livekit';
  configured: boolean;
  url: string;
  roomId: string;
  role: 'host' | 'viewer';
  identity: string;
  token: string;
  expiresAt: number;
}

export interface VideoProvider {
  isConfigured(): boolean;
  createSessionToken(
    showId: string,
    identity: string,
    displayName: string,
    role: 'host' | 'viewer',
  ): Promise<VideoSessionToken>;
}

const TOKEN_TTL_SECONDS = 15 * 60; // Short-lived 15-minute access token

function cleanEnv(val: string | undefined): string {
  return (val || '').trim().replace(/^["']|["']$/g, '').trim();
}

export class LiveKitVideoProvider implements VideoProvider {
  private getConfig(): { url: string; apiKey: string; apiSecret: string } | null {
    const url = cleanEnv(process.env.LIVEKIT_URL);
    const apiKey = cleanEnv(process.env.LIVEKIT_API_KEY);
    const apiSecret = cleanEnv(process.env.LIVEKIT_API_SECRET);
    if (!url || !apiKey || !apiSecret) {
      return null;
    }
    return { url, apiKey, apiSecret };
  }

  isConfigured(): boolean {
    return this.getConfig() !== null;
  }

  async createSessionToken(
    showId: string,
    identity: string,
    displayName: string,
    role: 'host' | 'viewer',
  ): Promise<VideoSessionToken> {
    const cfg = this.getConfig();
    if (!cfg) {
      throw new Error(
        'LiveKit credentials are not configured on the server (set LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET).',
      );
    }

    const roomId = `show:${showId}`;
    const at = new AccessToken(cfg.apiKey, cfg.apiSecret, {
      identity,
      name: displayName,
      ttl: TOKEN_TTL_SECONDS,
    });

    at.addGrant({
      room: roomId,
      roomJoin: true,
      canPublish: role === 'host',
      canSubscribe: true,
      canPublishData: true,
    });

    const token = await at.toJwt();
    return {
      provider: 'livekit',
      configured: true,
      url: cfg.url,
      roomId,
      role,
      identity,
      token,
      expiresAt: Date.now() + TOKEN_TTL_SECONDS * 1000,
    };
  }
}

export const videoProvider: VideoProvider = new LiveKitVideoProvider();
