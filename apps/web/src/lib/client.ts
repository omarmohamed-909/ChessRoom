'use client';
import { startTransition, useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { CONFIG, expandFrame } from '@chaos/shared';
import type { Ack, Command, Snapshot, ClientEvents, ServerEvents } from '@chaos/shared';
export function serverUrl() {
  if (process.env.NEXT_PUBLIC_VERCEL_TRIAL === '1' && typeof window !== 'undefined')
    return window.location.origin;
  return (
    process.env.NEXT_PUBLIC_SERVER_URL?.replace(/\/+$/, '') ||
    (typeof window === 'undefined'
      ? 'http://localhost:4000'
      : `${window.location.protocol}//${window.location.hostname}:4000`)
  );
}
function commandId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
export type Identity = {
  id: string;
  user: { name: string; skin: string; flair?: number; owned: string[] } | null;
  googleEnabled: boolean;
  storage: string;
};
export type GameSocket = Socket<ServerEvents, ClientEvents>;
export type SnapshotObserver = (snapshot: Snapshot | null) => void;
export type SubscribeSnapshots = (observe: SnapshotObserver) => () => void;
export function useConnection() {
  const socket = useRef<GameSocket | null>(null),
    [observers] = useState(() => new Set<SnapshotObserver>()),
    [identity, setIdentity] = useState<Identity | null>(null),
    [state, updateState] = useState<Snapshot | null>(null),
    room = useRef(''),
    [connection, setConnection] = useState<'connecting' | 'online' | 'offline'>('connecting'),
    [notice, setNotice] = useState(''),
    [locked, setLocked] = useState(false),
    [attempt, setAttempt] = useState(0);
  const subscribeSnapshots = useCallback<SubscribeSnapshots>((observe) => {
    observers.add(observe);
    return () => { observers.delete(observe); };
  }, [observers]);
  function setState(value: Snapshot | null) {
    room.current = value?.code ?? '';
    updateState(value);
    // A render can skip intermediate frames when a burst arrives together.
    // Highlights need each accepted frame in delivery order, even on lite mode.
    for (const observe of observers) observe(value);
  }
  useEffect(() => {
    let disposed = false;
    const controller = new AbortController();
    let retry: ReturnType<typeof setTimeout>;
    let monitor: ReturnType<typeof setInterval>;
    let lastFrame = 0, interruptedAt = 0, requestedFrame = false;
    let waitingForNetwork = false;
    function offline() {
      const s = socket.current;
      if (!s?.active) return;
      waitingForNetwork = true;
      // Do not wait for the heartbeat timeout or queue input on a dead transport.
      s.disconnect();
      setConnection('offline');
    }
    function wake() {
      const s = socket.current;
      if (disposed || !s || document.hidden || !navigator.onLine) return;
      if (waitingForNetwork) {
        waitingForNetwork = false;
        s.connect();
      } else if (s.connected && room.current && !requestedFrame) {
        // A suspended mobile tab may have missed several seconds of updates.
        // Give the existing socket a chance to catch up before replacing it.
        requestedFrame = true;
        lastFrame = performance.now() - 2000;
        s.emit('resync');
      }
    }
    async function connect() {
      try {
        const response = await fetch(`${serverUrl()}/api/session`, {
          method: 'POST',
          credentials: 'include',
          signal: controller.signal,
        });
        if (response.status === 403 && (await response.json()).error === 'BETA_REQUIRED') {
          if (!disposed) setLocked(true);
          return;
        }
        if (!response.ok) throw new Error();
        const value = (await response.json()) as Identity;
        if (disposed) return;
        setLocked(false);
        setIdentity(value);
        const s = io(serverUrl(), {
          ...(process.env.NEXT_PUBLIC_VERCEL_TRIAL === '1' && {
            path: '/api/game',
            addTrailingSlash: false,
            transports: ['websocket'],
          }),
          withCredentials: true,
          auth: (done) => done({ resume: room.current, compact: 1 }),
          timeout: 8000,
          autoConnect: false,
          reconnectionDelay: 500,
          reconnectionDelayMax: 3000,
        });
        socket.current = s;
        s.on('connect', () => {
          waitingForNetwork = false;
          clearTimeout(retry);
          lastFrame = performance.now();
          requestedFrame = false;
          if (!room.current) setConnection('online');
        });
        s.on('disconnect', () => {
          if (disposed) return;
          if (room.current) interruptedAt ||= Date.now();
          setConnection('offline');
        });
        // Request one reliable update before replacing a potentially healthy transport.
        monitor = setInterval(() => {
          if (!s.connected || !room.current || document.hidden) return;
          const age = performance.now() - lastFrame;
          if (age > 5000) s.disconnect().connect();
          else if (age > 2000 && !requestedFrame) {
            requestedFrame = true;
            s.emit('resync');
          }
        }, 500);
        s.on('connect_error', (error) => {
          if (disposed) return;
          setConnection('offline');
          // Middleware rejections don't trigger Socket.IO's automatic transport retries.
          if (error.message === 'SERVICE_UNAVAILABLE' || error.message === 'RATE_LIMITED') {
            clearTimeout(retry);
            const delay = error.message === 'RATE_LIMITED' ? 5000 : 1500;
            retry = setTimeout(() => s.connect(), delay + Math.random() * 500);
            return;
          }
          if (error.message === 'RESUME_MISSED') {
            interruptedAt ||= Date.now();
            if (Date.now() - interruptedAt >= CONFIG.reconnectMs) {
              setState(null);
              setNotice('ROOM_NOT_FOUND');
              history.replaceState(null, '', '/');
              interruptedAt = 0;
            }
            retry = setTimeout(() => s.connect(), 1000 + Math.random() * 700);
            return;
          }
          if (error.message === 'BETA_REQUIRED') {
            s.disconnect();
            setState(null);
            setLocked(true);
            return;
          }
          if (error.message === 'SESSION_REQUIRED') {
            s.disconnect();
            setState(null);
            setAttempt((n) => n + 1);
          }
        });
        function receive(next: Snapshot) {
          if (disposed || (room.current && room.current !== next.code)) return;
          lastFrame = performance.now();
          requestedFrame = false;
          interruptedAt = 0;
          setState(next);
          setConnection('online');
        }
        s.on('snapshot', receive);
        s.on('frame', (frame) => {
          if (document.hidden) return;
          // Only in-play frames are replaceable. Let input interrupt slow HUD
          // renders on limited phones. Phase changes and results stay immediate.
          if (document.documentElement.dataset.graphics === 'lite')
            startTransition(() => receive(expandFrame(frame)));
          else receive(expandFrame(frame));
        });
        s.on('notice', (n) => {
          setNotice(n.message);
          if (['REMOVED_BY_HOST', 'SESSION_MOVED'].includes(n.message)) {
            setState(null);
            history.replaceState(null, '', '/');
          }
        });
        s.connect();
      } catch {
        if (!disposed) {
          setConnection('offline');
          retry = setTimeout(connect, 3000);
        }
      }
    }
    window.addEventListener('offline', offline);
    window.addEventListener('online', wake);
    document.addEventListener('visibilitychange', wake);
    connect();
    return () => {
      disposed = true;
      controller.abort();
      clearTimeout(retry);
      clearInterval(monitor);
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', wake);
      document.removeEventListener('visibilitychange', wake);
      socket.current?.disconnect();
      socket.current = null;
    };
  }, [attempt]);
  function send(data: Omit<Command, 'id'> | Record<string, unknown>): Promise<Ack> {
    return new Promise((resolve) => {
      const s = socket.current;
      if (!s?.connected) {
        resolve({ ok: false, error: 'OFFLINE' });
        return;
      }
      const command = { ...data, id: commandId() } as Command;
      let tries = 0, lookups = 0;
      function emit() {
        s!.timeout(3500).emit('command', command, (err: Error | null, result: Ack) => {
          if (err) {
            if (++tries < 3 && s!.connected) emit();
            else resolve({ ok: false, error: 'OFFLINE' });
          } else if (
            process.env.NEXT_PUBLIC_VERCEL_TRIAL === '1' && command.type === 'join' &&
            result.error === 'ROOM_NOT_FOUND' && !room.current && lookups++ < 2
          ) {
            // A fresh transport can reach the instance hosting the requested room.
            const client = s!;
            const retryJoin = () => {
              clearTimeout(deadline);
              if (socket.current === client && !room.current) emit();
              else resolve(result);
            };
            const deadline = setTimeout(() => {
              client.off('connect', retryJoin);
              resolve(result);
            }, 4000);
            client.disconnect().once('connect', retryJoin).connect();
          } else resolve(result);
        });
      }
      emit();
    });
  }
  return {
    locked,
    socket,
    subscribeSnapshots,
    identity,
    state,
    setState,
    connection,
    notice,
    setNotice,
    send,
    retry: () => {
      setConnection('connecting');
      setAttempt((n) => n + 1);
    },
  };
}
