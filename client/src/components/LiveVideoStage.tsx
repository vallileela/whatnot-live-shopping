import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Socket } from 'socket.io-client';
import { Show } from '../types';

export interface LiveVideoHandle {
  startCamera: () => Promise<void>;
  startDemoStream: () => void;
  stopStream: () => void;
}

interface LiveVideoStageProps {
  show: Show;
  isHost: boolean;
  hostOnline: boolean;
  muted: boolean;
  socket: Socket;
  onBroadcastModeChange?: (mode: 'off' | 'camera' | 'demo') => void;
  onError?: (message: string) => void;
}

const ICE_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export const LiveVideoStage = React.forwardRef<LiveVideoHandle, LiveVideoStageProps>(
  ({ show, isHost, hostOnline, muted, socket, onBroadcastModeChange, onError }, ref) => {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const localStreamRef = useRef<MediaStream | null>(null);
    const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
    const viewerPeerRef = useRef<RTCPeerConnection | null>(null);
    const animFrameRef = useRef<number | null>(null);

    const [broadcastMode, setBroadcastMode] = useState<'off' | 'camera' | 'demo'>('off');
    const [viewerConnected, setViewerConnected] = useState(false);

    const updateMode = (mode: 'off' | 'camera' | 'demo') => {
      setBroadcastMode(mode);
      onBroadcastModeChange?.(mode);
    };

    const cleanupBroadcast = () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      for (const pc of peersRef.current.values()) {
        pc.close();
      }
      peersRef.current.clear();
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      updateMode('off');
      socket.emit('rtc:host-stop', { showId: show.id });
    };

    const startCamera = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        localStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        updateMode('camera');
        socket.emit('rtc:host-ready', { showId: show.id });
      } catch {
        onError?.('Camera permission unavailable — starting Demo Stream instead.');
        startDemoStream();
      }
    };

    const startDemoStream = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = 540;
      canvas.height = 960;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      let frame = 0;
      const draw = () => {
        frame += 1;
        const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
        grad.addColorStop(0, '#101424');
        grad.addColorStop(0.5, '#1d1a38');
        grad.addColorStop(1, '#261a12');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const r = Math.sin(frame * 0.04) * 22 + 125;
        ctx.strokeStyle = 'rgba(255, 230, 0, 0.3)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(canvas.width / 2, canvas.height * 0.42, r, 0, Math.PI * 2);
        ctx.stroke();

        // Tabletop break mat graphic
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.strokeStyle = 'rgba(255,230,0,0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(70, canvas.height * 0.25, canvas.width - 140, 290, 22);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffe600';
        ctx.font = '800 26px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('LIVE BREAK TABLE', canvas.width / 2, canvas.height * 0.38);

        ctx.fillStyle = '#ffffff';
        ctx.font = '700 18px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(`@${show.sellerName}`, canvas.width / 2, canvas.height * 0.43);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 14px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(`${show.category} • ${new Date().toLocaleTimeString()}`, canvas.width / 2, canvas.height * 0.48);

        animFrameRef.current = requestAnimationFrame(draw);
      };
      draw();

      const stream = canvas.captureStream(30);
      localStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      updateMode('demo');
      socket.emit('rtc:host-ready', { showId: show.id });
    };

    useImperativeHandle(ref, () => ({
      startCamera,
      startDemoStream,
      stopStream: cleanupBroadcast,
    }));

    // Host WebRTC signaling
    useEffect(() => {
      if (!isHost) return;

      const handleWatcherJoin = async (payload: { showId: string; watcherSocketId: string }) => {
        if (payload.showId !== show.id || !localStreamRef.current) return;
        const pc = new RTCPeerConnection(ICE_CONFIG);
        peersRef.current.set(payload.watcherSocketId, pc);

        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });

        pc.onicecandidate = (e) => {
          if (e.candidate) {
            socket.emit('rtc:ice-candidate', {
              targetSocketId: payload.watcherSocketId,
              candidate: e.candidate,
            });
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('rtc:offer', {
          targetSocketId: payload.watcherSocketId,
          sdp: pc.localDescription,
        });
      };

      const handleAnswer = async (payload: { fromSocketId: string; sdp: RTCSessionDescriptionInit }) => {
        const pc = peersRef.current.get(payload.fromSocketId);
        if (pc && !pc.currentRemoteDescription) {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        }
      };

      const handleIce = async (payload: { fromSocketId: string; candidate: RTCIceCandidateInit }) => {
        const pc = peersRef.current.get(payload.fromSocketId);
        if (pc && payload.candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {});
        }
      };

      socket.on('rtc:watcher-join', handleWatcherJoin);
      socket.on('rtc:answer', handleAnswer);
      socket.on('rtc:ice-candidate', handleIce);

      return () => {
        socket.off('rtc:watcher-join', handleWatcherJoin);
        socket.off('rtc:answer', handleAnswer);
        socket.off('rtc:ice-candidate', handleIce);
        cleanupBroadcast();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isHost, show.id, socket]);

    // Viewer WebRTC signaling
    useEffect(() => {
      if (isHost) return;

      const requestStream = () => {
        socket.emit('rtc:watcher-join', { showId: show.id });
      };

      const handleHostOnline = (payload: { showId: string }) => {
        if (payload.showId === show.id) requestStream();
      };

      const handleHostOffline = (payload: { showId: string }) => {
        if (payload.showId !== show.id) return;
        viewerPeerRef.current?.close();
        viewerPeerRef.current = null;
        if (videoRef.current) videoRef.current.srcObject = null;
        setViewerConnected(false);
      };

      const handleOffer = async (payload: { fromSocketId: string; sdp: RTCSessionDescriptionInit }) => {
        viewerPeerRef.current?.close();
        const pc = new RTCPeerConnection(ICE_CONFIG);
        viewerPeerRef.current = pc;

        pc.ontrack = (e) => {
          if (videoRef.current && e.streams[0]) {
            videoRef.current.srcObject = e.streams[0];
            setViewerConnected(true);
          }
        };

        pc.onicecandidate = (e) => {
          if (e.candidate) {
            socket.emit('rtc:ice-candidate', {
              targetSocketId: payload.fromSocketId,
              candidate: e.candidate,
            });
          }
        };

        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('rtc:answer', {
          targetSocketId: payload.fromSocketId,
          sdp: pc.localDescription,
        });
      };

      const handleIce = async (payload: { candidate: RTCIceCandidateInit }) => {
        if (viewerPeerRef.current && payload.candidate) {
          await viewerPeerRef.current.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {});
        }
      };

      socket.on('rtc:host-online', handleHostOnline);
      socket.on('rtc:host-offline', handleHostOffline);
      socket.on('rtc:offer', handleOffer);
      socket.on('rtc:ice-candidate', handleIce);

      if (hostOnline) requestStream();

      return () => {
        socket.off('rtc:host-online', handleHostOnline);
        socket.off('rtc:host-offline', handleHostOffline);
        socket.off('rtc:offer', handleOffer);
        socket.off('rtc:ice-candidate', handleIce);
        viewerPeerRef.current?.close();
        viewerPeerRef.current = null;
      };
    }, [hostOnline, isHost, show.id, socket]);

    const hasActiveVideo = broadcastMode !== 'off' || viewerConnected;

    return (
      <div className="live-video-bg">
        <canvas ref={canvasRef} style={{ display: 'none' }} />
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isHost || muted}
          style={{ display: hasActiveVideo ? 'block' : 'none' }}
        />
        {!hasActiveVideo && (
          show.videoUrl ? (
            <video
              src={show.videoUrl}
              poster={show.thumbnailUrl}
              autoPlay
              loop
              playsInline
              muted={muted}
              style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.82)' }}
            />
          ) : (
            <img
              src={show.thumbnailUrl}
              alt={show.title}
              style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.75)' }}
            />
          )
        )}
      </div>
    );
  },
);
