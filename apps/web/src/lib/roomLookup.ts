import type { Socket } from 'socket.io-client';

// A trial room lives on one worker. Stagger the guests so a shared invite
// doesn't send the whole group back through the load balancer in lockstep.
export async function retryRoomLookup(
  socket: Pick<Socket, 'connected' | 'disconnect' | 'once' | 'off' | 'connect'>,
  current: () => boolean,
  retries: number,
  deadline: number,
): Promise<boolean> {
  const delay = 180 + Math.floor(Math.random() * 350);
  if (retries >= 6 || Date.now() + delay >= deadline) return false;
  await new Promise<void>((done) => setTimeout(done, delay));
  const remaining = deadline - Date.now();
  if (remaining <= 0 || !socket.connected || !current()) return false;
  return new Promise<boolean>((resolve) => {
    function connected() {
      clearTimeout(timer);
      resolve(current());
    }
    const timer = setTimeout(() => {
      socket.off('connect', connected);
      resolve(false);
    }, Math.min(remaining, 8000));
    socket.disconnect();
    socket.once('connect', connected);
    socket.connect();
  });
}
