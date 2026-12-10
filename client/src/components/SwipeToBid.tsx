import React, { useRef, useState } from 'react';
import { ChevronsRight } from 'lucide-react';

interface SwipeToBidProps {
  label: string;
  disabled?: boolean;
  onSwipeSuccess: () => Promise<void> | void;
}

/**
 * Signature Whatnot mobile "Slide to Bid >>" gesture control.
 * Supports smooth pointer drag (touch & mouse) plus a quick-tap fallback on the right label.
 */
export const SwipeToBid: React.FC<SwipeToBidProps> = ({
  label,
  disabled,
  onSwipeSuccess,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const startXRef = useRef(0);
  const maxSlideRef = useRef(0);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || busy) return;
    const track = trackRef.current;
    if (!track) return;
    maxSlideRef.current = Math.max(40, track.clientWidth - 48);
    startXRef.current = e.clientX;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const delta = Math.max(0, Math.min(maxSlideRef.current, e.clientX - startXRef.current));
    setDragX(delta);
  };

  const triggerBid = async () => {
    setBusy(true);
    try {
      await onSwipeSuccess();
    } finally {
      setBusy(false);
      setDragX(0);
    }
  };

  const handlePointerUp = async () => {
    if (!dragging) return;
    setDragging(false);
    if (dragX >= maxSlideRef.current * 0.72) {
      setDragX(maxSlideRef.current);
      await triggerBid();
    } else {
      setDragX(0);
    }
  };

  return (
    <div
      ref={trackRef}
      className="swipe-track"
      style={{ opacity: disabled || busy ? 0.6 : 1 }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        setDragging(false);
        setDragX(0);
      }}
      onDoubleClick={() => {
        if (!disabled && !busy) triggerBid();
      }}
      title="Slide right to bid (or double-tap)"
    >
      <div
        className="swipe-thumb"
        style={{
          transform: `translateX(${dragX}px)`,
          transition: dragging ? 'none' : 'transform 0.18s ease',
        }}
      >
        <ChevronsRight size={20} strokeWidth={2.8} />
      </div>
      <span style={{ paddingLeft: 28, pointerEvents: 'none' }}>
        {busy ? 'Placing Bid...' : label}
      </span>
    </div>
  );
};
