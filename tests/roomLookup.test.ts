import { afterEach, expect, it, vi } from 'vitest';
import { io } from 'socket.io-client';
import { retryRoomLookup } from '../apps/web/src/lib/roomLookup';

afterEach(() => { vi.useRealTimers(); });

function setup() {
  vi.useFakeTimers();
  const socket = io('http://localhost', { autoConnect: false, forceNew: true });
  vi.spyOn(socket, 'disconnect').mockReturnValue(socket);
  vi.spyOn(socket, 'connect').mockImplementation(() => {
    for (const fn of socket.listeners('connect')) fn.call(socket);
    return socket;
  });
  socket.connected = true;
  return socket;
}

it('allows a fourth lookup and bounds retries even for a bad invite', async () => {
  const socket = setup();
  const deadline = Date.now() + 12000;
  for (let n = 0; n <= 6; n++) {
    const result = retryRoomLookup(socket, () => true, n, deadline);
    await vi.advanceTimersByTimeAsync(550);
    expect(await result).toBe(n < 6);
  }
  expect(socket.connect).toHaveBeenCalledTimes(6);
  expect(socket.listeners('connect')).toHaveLength(0);
});

it('leaves a newly joined room untouched and removes stalled listeners', async () => {
  const socket = setup();
  const deadline = Date.now() + 12000;
  let searching = true;
  const pending = retryRoomLookup(socket, () => searching, 0, deadline);
  searching = false;
  await vi.advanceTimersByTimeAsync(600);
  expect(await pending).toBe(false);
  expect(socket.disconnect).not.toHaveBeenCalled();
  vi.mocked(socket.connect).mockReturnValue(socket);
  const stalled = retryRoomLookup(socket, () => true, 1, deadline);
  await vi.advanceTimersByTimeAsync(8500);
  expect(await stalled).toBe(false);
  expect(socket.listeners('connect')).toHaveLength(0);
  expect(await retryRoomLookup(socket, () => true, 2, Date.now())).toBe(false);
});
