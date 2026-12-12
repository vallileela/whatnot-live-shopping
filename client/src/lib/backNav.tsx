import React, { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useLocation, useNavigate } from 'react-router-dom';

interface OverlayEntry {
  id: string;
  onClose: () => void;
}

interface BackNavContextValue {
  registerOverlay: (id: string, onClose: () => void) => () => void;
}

const BackNavContext = createContext<BackNavContextValue>({
  registerOverlay: () => () => {},
});

export const BackNavProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const overlaysRef = useRef<OverlayEntry[]>([]);
  const lastBackTapRef = useRef<number>(0);
  const pathRef = useRef(location.pathname);
  const [exitToast, setExitToast] = useState(false);

  useEffect(() => {
    pathRef.current = location.pathname;
    setExitToast(false);
    lastBackTapRef.current = 0;
  }, [location.pathname]);

  const registerOverlay = useCallback((id: string, onClose: () => void) => {
    overlaysRef.current = [...overlaysRef.current.filter((e) => e.id !== id), { id, onClose }];
    return () => {
      overlaysRef.current = overlaysRef.current.filter((e) => e.id !== id);
    };
  }, []);

  // Allow Escape key on web to close top active overlay cleanly too
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && overlaysRef.current.length > 0) {
        const top = overlaysRef.current[overlaysRef.current.length - 1];
        top?.onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Native Capacitor Android Hardware/Gesture Back Navigation
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let cancelled = false;
    const handlePromise = CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      if (cancelled) return;

      // 1. Close open modal, sheet, dropdown, or overlay first
      if (overlaysRef.current.length > 0) {
        const top = overlaysRef.current[overlaysRef.current.length - 1];
        top?.onClose();
        return;
      }

      // 2. Navigate back when not on a top-level root screen
      const currPath = pathRef.current;
      const isRootScreen = currPath === '/' || currPath === '/login';
      if (!isRootScreen) {
        if (canGoBack || window.history.length > 1) {
          navigate(-1);
        } else {
          navigate('/', { replace: true });
        }
        return;
      }

      // 3. Double-back-to-exit at root screen
      const now = Date.now();
      if (now - lastBackTapRef.current < 2000) {
        void CapacitorApp.exitApp();
      } else {
        lastBackTapRef.current = now;
        setExitToast(true);
        setTimeout(() => {
          setExitToast((shown) => (Date.now() - lastBackTapRef.current >= 1950 ? false : shown));
        }, 2000);
      }
    });

    return () => {
      cancelled = true;
      void handlePromise.then((h) => h.remove()).catch(() => {});
    };
  }, [navigate]);

  return (
    <BackNavContext.Provider value={{ registerOverlay }}>
      {children}
      {exitToast && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            bottom: 78,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 999,
            background: 'rgba(17, 18, 22, 0.92)',
            color: '#ffffff',
            padding: '8px 16px',
            borderRadius: 999,
            fontSize: '0.8rem',
            fontWeight: 700,
            boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          Press back again to exit SHOPON
        </div>
      )}
    </BackNavContext.Provider>
  );
};

export function useBackOverlay(isOpen: boolean, onClose: () => void): void {
  const { registerOverlay } = useContext(BackNavContext);
  const id = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    return registerOverlay(id, () => closeRef.current());
  }, [id, isOpen, registerOverlay]);
}
