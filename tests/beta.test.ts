import { afterEach, expect, it, vi } from 'vitest';
import { io } from 'socket.io-client';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { makeServer } from '../apps/server/src/app';

let server: Awaited<ReturnType<typeof makeServer>> | undefined;
let url: string;
const secret = randomUUID();
async function boot(code: string) {
  await server?.close();
  vi.stubEnv('SESSION_SECRET', secret);
  vi.stubEnv('BETA_INVITE_CODE', code);
  server = await makeServer({
    store: { uri: '', production: false, dataDir: await mkdtemp(join(tmpdir(), 'chaos-beta-')) },
  });
  await new Promise<void>((resolve) => server!.http.listen(0, '127.0.0.1', resolve));
  url = 'http://127.0.0.1:' + (server.http.address() as { port: number }).port;
}
afterEach(async () => {
  await server?.close();
  server = undefined;
  vi.unstubAllEnvs();
});
const session = (cookie = '', inviteCode?: string) =>
  fetch(url + '/api/session', {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ inviteCode }),
  });
const cookie = (r: Response) => r.headers.getSetCookie()[0].split(';')[0];
async function connect(value: string) {
  const socket = io(url, {
    extraHeaders: { Cookie: value },
    transports: ['websocket'],
    reconnection: false,
    autoConnect: false,
  });
  try {
    return await new Promise<string>((resolve) => {
      socket.once('connect', () => resolve('online'));
      socket.once('connect_error', (error) => resolve(error.message));
      socket.connect();
    });
  } finally {
    socket.disconnect();
  }
}
it('requires a beta pass on HTTP and Socket.IO and preserves identity across rotations', async () => {
  const initial = randomUUID(),
    next = randomUUID();
  await boot(initial);
  expect((await session()).status).toBe(403);
  expect((await session('', 'wrong')).status).toBe(403);
  const admitted = await session('', initial);
  expect(admitted.status).toBe(204);
  expect(admitted.headers.get('set-cookie')).toContain('HttpOnly');
  const pass = cookie(admitted);
  expect(pass).not.toContain(initial);
  const first = await session(pass);
  const id = (await first.json()).id;
  const player = cookie(first);
  const both = player + '; ' + pass;
  expect(await connect(player)).toBe('BETA_REQUIRED');
  expect(await connect(both)).toBe('online');
  expect((await fetch(url + '/api/history', { headers: { Cookie: player } })).status).toBe(403);
  expect((await session(both + 'a')).status).toBe(403);
  await boot(initial);
  expect((await (await session(both)).json()).id).toBe(id);
  await boot(next);
  expect((await session(both)).status).toBe(403);
  expect((await session(both, initial)).status).toBe(403);
  expect(await connect(both)).toBe('BETA_REQUIRED');
  const newPass = cookie(await session(both, next));
  expect((await (await session(player + '; ' + newPass)).json()).id).toBe(id);
});
it('limits repeated code submissions without blocking health checks', async () => {
  await boot(randomUUID());
  for (let i = 0; i < 10; i++) expect((await session('', 'bad')).status).toBe(403);
  expect((await session('', 'bad')).status).toBe(429);
  expect((await fetch(url + '/ready')).status).toBe(200);
});
