import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  ConnectionState,
  LocalAudioTrack,
  LocalTrack,
  LocalVideoTrack,
  RemoteParticipant,
  RemoteTrack,
  RemoteTrackPublication,
  Room,
  RoomEvent,
  Track,
  VideoPresets,
  createLocalAudioTrack,
  createLocalVideoTrack,
} from 'livekit-client';
import { Socket } from 'socket.io-client';
import { api, resolveMediaUrl } from '../lib/api';
import { Show } from '../types';

export type StreamMode = 'off' | 'preview' | 'live';
export type StreamConnStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface StreamStatusSnapshot {
  mode: StreamMode;
  connStatus: StreamConnStatus;
  viewerHasVideo: boolean;
  micMuted: boolean;
  facingMode: 'user' | 'environment';
  audioBlocked: boolean;
  errorMessage: string | null;
}

export interface LiveVideoHandle {
  openPreview: () => Promise<void>;
  startBroadcast: () => Promise<void>;
  stopStream: () => Promise<void>;
  toggleMic: () => Promise<boolean>;
  switchCamera: () => Promise<void>;
  retryViewerConnect: () => void;
  unlockAudio: () => Promise<void>;
}

interface LiveVideoStageProps {
  show: Show;
  isHost: boolean;
  hostOnline: boolean;
  muted: boolean;
  socket: Socket;
  onStatusChange?: (status: StreamStatusSnapshot) => void;
  onError?: (message: string) => void;
}

function formatPermissionError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err || '');
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || /permission/i.test(msg)) {
    return 'Camera & microphone access was denied. Enable permissions in browser/Android settings and retry.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || /requested device not found/i.test(msg)) {
    return 'No camera or microphone found on this device.';
  }
  if (name === 'NotReadableError' || /in use|busy/i.test(msg)) {
    return 'Camera or microphone is already in use by another app.';
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return 'Camera streaming requires a secure context (HTTPS or localhost).';
  }
  return msg || 'Unable to start camera preview.';
}

export const LiveVideoStage = React.forwardRef<LiveVideoHandle, LiveVideoStageProps>(
  ({ show, isHost, hostOnline, muted, socket, onStatusChange, onError }, ref) => {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const audioRef = useRef<HTMLAudioElement | null>(null);

    const roomRef = useRef<Room | null>(null);
    const localVideoTrackRef = useRef<LocalVideoTrack | null>(null);
    const localAudioTrackRef = useRef<LocalAudioTrack | null>(null);
    const remoteVideoTrackRef = useRef<RemoteTrack | null>(null);
    const remoteAudioTrackRef = useRef<RemoteTrack | null>(null);

    const [mode, setMode] = useState<StreamMode>('off');
    const [connStatus, setConnStatus] = useState<StreamConnStatus>('idle');
    const [viewerHasVideo, setViewerHasVideo] = useState(false);
    const [micMuted, setMicMuted] = useState(false);
    const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
    const [audioBlocked, setAudioBlocked] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [viewerRetryKey, setViewerRetryKey] = useState(0);

    useEffect(() => {
      onStatusChange?.({
        mode,
        connStatus,
        viewerHasVideo,
        micMuted,
        facingMode,
        audioBlocked,
        errorMessage,
      });
    }, [mode, connStatus, viewerHasVideo, micMuted, facingMode, audioBlocked, errorMessage, onStatusChange]);

    const attachTrackToEl = useCallback((track: LocalTrack | RemoteTrack, el: HTMLMediaElement | null) => {
      if (!el) return;
      track.attach(el);
    }, []);

    const releaseLocalTracks = useCallback(() => {
      if (localVideoTrackRef.current) {
        localVideoTrackRef.current.detach();
        localVideoTrackRef.current.stop();
        localVideoTrackRef.current = null;
      }
      if (localAudioTrackRef.current) {
        localAudioTrackRef.current.detach();
        localAudioTrackRef.current.stop();
        localAudioTrackRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    }, []);

    const disconnectRoom = useCallback(async () => {
      if (remoteVideoTrackRef.current) {
        remoteVideoTrackRef.current.detach();
        remoteVideoTrackRef.current = null;
      }
      if (remoteAudioTrackRef.current) {
        remoteAudioTrackRef.current.detach();
        remoteAudioTrackRef.current = null;
      }
      if (roomRef.current) {
        const current = roomRef.current;
        roomRef.current = null;
        await current.disconnect(true).catch(() => {});
      }
    }, []);

    const stopStream = useCallback(async () => {
      await disconnectRoom();
      releaseLocalTracks();
      setMode('off');
      setConnStatus('idle');
      setViewerHasVideo(false);
      setMicMuted(false);
      setErrorMessage(null);
      if (isHost) {
        socket.emit('rtc:host-stop', { showId: show.id });
      }
    }, [disconnectRoom, isHost, releaseLocalTracks, show.id, socket]);

    const openPreview = useCallback(async () => {
      if (!isHost) return;
      setErrorMessage(null);

      try {
        // Request camera + microphone permissions cleanly and reuse live tracks for preview -> broadcast
        let vTrack: LocalVideoTrack;
        let aTrack: LocalAudioTrack | null = null;

        vTrack = await createLocalVideoTrack({
          facingMode,
          resolution: VideoPresets.h720.resolution,
        });

        try {
          aTrack = await createLocalAudioTrack({
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          });
        } catch (audioErr) {
          // Proceed if microphone hardware isn't attached, while still flagging if denied outright
          if (audioErr instanceof DOMException && audioErr.name === 'NotAllowedError') {
            vTrack.stop();
            throw audioErr;
          }
        }

        releaseLocalTracks();
        localVideoTrackRef.current = vTrack;
        localAudioTrackRef.current = aTrack;
        setMicMuted(!aTrack);
        setConnStatus('idle');
        setViewerHasVideo(false);

        if (videoRef.current) {
          attachTrackToEl(vTrack, videoRef.current);
        }
        setMode('preview');
      } catch (err) {
        const msg = formatPermissionError(err);
        setErrorMessage(msg);
        onError?.(msg);
        throw err;
      }
    }, [attachTrackToEl, facingMode, isHost, onError, releaseLocalTracks]);

    const startBroadcast = useCallback(async () => {
      if (!isHost) return;
      setErrorMessage(null);

      if (!localVideoTrackRef.current) {
        await openPreview();
      }
      if (!localVideoTrackRef.current) {
        return;
      }

      setConnStatus('connecting');
      try {
        const session = await api.getVideoToken(show.id, 'publish');
        await disconnectRoom();

        const room = new Room({
          adaptiveStream: true,
          dynacast: true,
          reconnectPolicy: {
            nextRetryDelayInMs: (ctx) => (ctx.retryCount < 6 ? Math.min(8000, 800 * (ctx.retryCount + 1)) : null),
          },
        });
        roomRef.current = room;

        room.on(RoomEvent.Reconnecting, () => {
          setConnStatus('reconnecting');
        });
        room.on(RoomEvent.Reconnected, () => {
          setConnStatus('connected');
          setErrorMessage(null);
        });
        room.on(RoomEvent.Disconnected, () => {
          setConnStatus('idle');
          setMode((curr) => (curr === 'live' ? 'off' : curr));
          socket.emit('rtc:host-stop', { showId: show.id });
        });

        await room.connect(session.url, session.token);

        await room.localParticipant.publishTrack(localVideoTrackRef.current, {
          name: 'camera',
          simulcast: true,
        });
        if (localAudioTrackRef.current) {
          await room.localParticipant.publishTrack(localAudioTrackRef.current, {
            name: 'microphone',
          });
        }

        setConnStatus('connected');
        setMode('live');
        if (show.status !== 'live') {
          await api.updateShowStatus(show.id, 'live').catch(() => {});
        }
        socket.emit('rtc:host-ready', { showId: show.id });
      } catch (err) {
        const raw = err instanceof Error ? err.message : 'Unable to connect LiveKit broadcast.';
        const msg = /invalid token|401/i.test(raw)
          ? 'LiveKit rejected the token (401 invalid token). Verify LIVEKIT_API_KEY and LIVEKIT_API_SECRET match on your backend.'
          : raw;
        setConnStatus('error');
        setErrorMessage(msg);
        onError?.(msg);
      }
    }, [disconnectRoom, isHost, onError, openPreview, show.id, show.status, socket]);

    const toggleMic = useCallback(async (): Promise<boolean> => {
      const aTrack = localAudioTrackRef.current;
      if (!aTrack) return true;
      if (aTrack.isMuted) {
        await aTrack.unmute();
        setMicMuted(false);
        return false;
      }
      await aTrack.mute();
      setMicMuted(true);
      return true;
    }, []);

    const switchCamera = useCallback(async () => {
      const next = facingMode === 'user' ? 'environment' : 'user';
      setFacingMode(next);
      if (localVideoTrackRef.current) {
        try {
          await localVideoTrackRef.current.restartTrack({
            facingMode: next,
            resolution: VideoPresets.h720.resolution,
          });
        } catch (err) {
          const msg = formatPermissionError(err);
          onError?.(msg);
        }
      }
    }, [facingMode, onError]);

    const unlockAudio = useCallback(async () => {
      if (roomRef.current) {
        await roomRef.current.startAudio().catch(() => {});
        setAudioBlocked(!roomRef.current.canPlaybackAudio);
      }
      if (audioRef.current) {
        audioRef.current.muted = muted;
        audioRef.current.play().catch(() => {});
      }
    }, [muted]);

    // Sync audio element mute state whenever viewer toggles Sound/Mute
    useEffect(() => {
      if (audioRef.current) {
        audioRef.current.muted = isHost || muted;
        if (!muted && !isHost && audioRef.current.srcObject) {
          audioRef.current.play().catch(() => {});
        }
      }
      if (!muted && !isHost && roomRef.current) {
        roomRef.current.startAudio().catch(() => {});
      }
    }, [isHost, muted]);

    // Host cleanup on unmount or navigation away, and reset any leftover viewer state
    useEffect(() => {
      if (!isHost) return;
      setConnStatus('idle');
      setViewerHasVideo(false);
      setErrorMessage(null);
      return () => {
        void stopStream();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isHost, show.id]);

    // Viewer: join LiveKit room and subscribe cleanly to live host video + audio tracks
    useEffect(() => {
      if (isHost) return;
      let cancelled = false;

      const syncSubscribedTracksFromRoom = (room: Room) => {
        let foundVideo = false;
        room.remoteParticipants.forEach((participant: RemoteParticipant) => {
          participant.trackPublications.forEach((pub: RemoteTrackPublication) => {
            if (pub.isSubscribed && pub.track) {
              if (pub.track.kind === Track.Kind.Video) {
                remoteVideoTrackRef.current = pub.track;
                attachTrackToEl(pub.track, videoRef.current);
                foundVideo = true;
              } else if (pub.track.kind === Track.Kind.Audio) {
                remoteAudioTrackRef.current = pub.track;
                attachTrackToEl(pub.track, audioRef.current);
              }
            }
          });
        });
        setViewerHasVideo(foundVideo);
      };

      const connectViewer = async () => {
        setConnStatus('connecting');
        setErrorMessage(null);
        setViewerHasVideo(false);

        try {
          const session = await api.getVideoToken(show.id, 'subscribe');
          if (cancelled) return;

          await disconnectRoom();
          const room = new Room({
            adaptiveStream: true,
            dynacast: true,
            reconnectPolicy: {
              nextRetryDelayInMs: (ctx) => (ctx.retryCount < 6 ? Math.min(8000, 800 * (ctx.retryCount + 1)) : null),
            },
          });
          roomRef.current = room;

          room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
            if (cancelled) return;
            if (track.kind === Track.Kind.Video) {
              remoteVideoTrackRef.current = track;
              attachTrackToEl(track, videoRef.current);
              setViewerHasVideo(true);
            } else if (track.kind === Track.Kind.Audio) {
              remoteAudioTrackRef.current = track;
              attachTrackToEl(track, audioRef.current);
              if (audioRef.current) {
                audioRef.current.muted = muted;
                audioRef.current.play().catch(() => {});
              }
            }
          });

          room.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
            track.detach();
            if (track.kind === Track.Kind.Video) {
              if (remoteVideoTrackRef.current === track) remoteVideoTrackRef.current = null;
              syncSubscribedTracksFromRoom(room);
            } else if (track.kind === Track.Kind.Audio) {
              if (remoteAudioTrackRef.current === track) remoteAudioTrackRef.current = null;
            }
          });

          room.on(RoomEvent.AudioPlaybackStatusChanged, () => {
            setAudioBlocked(!room.canPlaybackAudio);
          });

          room.on(RoomEvent.Reconnecting, () => setConnStatus('reconnecting'));
          room.on(RoomEvent.Reconnected, () => {
            setConnStatus('connected');
            setErrorMessage(null);
            syncSubscribedTracksFromRoom(room);
          });
          room.on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => {
            if (state === ConnectionState.Disconnected && !cancelled) {
              setConnStatus('idle');
              setViewerHasVideo(false);
            }
          });

          await room.connect(session.url, session.token);
          if (cancelled) {
            await room.disconnect(true).catch(() => {});
            return;
          }

          setConnStatus('connected');
          setAudioBlocked(!room.canPlaybackAudio);
          syncSubscribedTracksFromRoom(room);
        } catch (err) {
          if (cancelled) return;
          const raw = err instanceof Error ? err.message : 'Unable to connect to live video.';
          const friendly = /invalid token|401/i.test(raw)
            ? 'LiveKit rejected the token (401 invalid token). Verify LIVEKIT_API_KEY and LIVEKIT_API_SECRET match on your backend.'
            : raw;
          setConnStatus('error');
          setViewerHasVideo(false);
          setErrorMessage(friendly);
        }
      };

      void connectViewer();

      return () => {
        cancelled = true;
        setConnStatus('idle');
        setViewerHasVideo(false);
        void disconnectRoom();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [attachTrackToEl, disconnectRoom, isHost, show.id, viewerRetryKey]);

    // Auto-reconnect viewer when host comes online if viewer wasn't connected
    useEffect(() => {
      if (!isHost && hostOnline && (connStatus === 'error' || connStatus === 'idle')) {
        setViewerRetryKey((k) => k + 1);
      }
    }, [connStatus, hostOnline, isHost]);

    useImperativeHandle(ref, () => ({
      openPreview,
      startBroadcast,
      stopStream,
      toggleMic,
      switchCamera,
      retryViewerConnect: () => setViewerRetryKey((k) => k + 1),
      unlockAudio,
    }));

    const showLiveVideoElement = isHost ? mode === 'preview' || mode === 'live' : viewerHasVideo;

    return (
      <div className="live-video-bg">
        <audio ref={audioRef} autoPlay playsInline muted={isHost || muted} style={{ display: 'none' }} />
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isHost || muted}
          style={{
            display: showLiveVideoElement ? 'block' : 'none',
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform: isHost && facingMode === 'user' ? 'scaleX(-1)' : undefined,
          }}
        />
        {!showLiveVideoElement && (
          <img
            src={resolveMediaUrl(show.thumbnailUrl)}
            alt={show.title}
            style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.58)' }}
          />
        )}
      </div>
    );
  },
);
