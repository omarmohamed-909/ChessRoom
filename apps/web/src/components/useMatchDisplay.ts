import { useCallback, useEffect, useRef, useState } from 'react';

type Orientation = ScreenOrientation & { lock?: (mode: 'landscape') => Promise<void> };

function isPhone() {
  return matchMedia('(pointer: coarse) and (max-width: 1100px) and (max-height: 1100px)').matches;
}

function installed() {
  return matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
}

export function useMatchDisplay(inRoom: boolean, playing: boolean, finished: boolean) {
  const [full, setFull] = useState(false);
  const [supported, setSupported] = useState(false);
  const requested = useRef(false);
  const pending = useRef(false);
  const locked = useRef(false);

  const unlock = useCallback(() => {
    if (!locked.current) return;
    locked.current = false;
    try {
      screen.orientation.unlock();
    } catch {
      /* The browser may have unlocked on exit. */
    }
  }, []);

  const exit = useCallback(() => {
    unlock();
    if (requested.current && document.fullscreenElement === document.documentElement) {
      void document.exitFullscreen().catch(() => {});
    }
    requested.current = false;
  }, [unlock]);

  // Request synchronously inside the click, before the Socket.IO acknowledgement.
  const enter = useCallback(async () => {
    if (!isPhone() || installed() || pending.current || document.fullscreenElement) return;
    if (!document.fullscreenEnabled || !document.documentElement.requestFullscreen) return;
    requested.current = true;
    pending.current = true;
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      if (!requested.current && document.fullscreenElement) await document.exitFullscreen();
    } catch {
      requested.current = false;
    } finally {
      pending.current = false;
    }
  }, []);

  useEffect(() => {
    function changed() {
      const active = document.fullscreenElement === document.documentElement;
      setFull(active);
      if (!active) {
        requested.current = false;
        unlock();
      }
    }
    setSupported(
      Boolean(
        document.fullscreenEnabled &&
        typeof document.documentElement.requestFullscreen === 'function' &&
        !installed(),
      ),
    );
    changed();
    document.addEventListener('fullscreenchange', changed);
    return () => {
      document.removeEventListener('fullscreenchange', changed);
      exit();
    };
  }, [exit, unlock]);

  useEffect(() => {
    if (!inRoom || finished) exit();
  }, [inRoom, finished, exit]);

  useEffect(() => {
    if (!playing || !isPhone()) return;
    let cancelled = false;
    const orientation = screen.orientation as Orientation | undefined;
    async function landscape() {
      if ((full || installed()) && orientation?.lock) {
        try {
          locked.current = true;
          await orientation.lock('landscape');
        } catch {
          if (!cancelled) locked.current = false;
        }
      }
    }
    void landscape();
    return () => {
      cancelled = true;
      unlock();
    };
  }, [playing, full, unlock]);

  return { enter, exit, full, supported };
}
