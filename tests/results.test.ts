import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { createRoom, startMatch } from '../apps/server/src/engine';
import { ResultQueue } from '../apps/server/src/results';
import { Store } from '../apps/server/src/store';
import { snapshot } from '../packages/shared/src/index';

function finalResult() {
  const room = createRoom('ABC234', randomUUID(), 'Player', 'classic', Date.now(), true);
  startMatch(room, Date.now());
  room.phase = 'finished';
  room.saved = 'pending';
  room.players[0].score = 5;
  return snapshot(room, Date.now());
}

async function localStore() {
  const dataDir = await mkdtemp(join(tmpdir(), 'chaos-queue-'));
  const db = new Store({ dataDir, production: false, uri: '' });
  await db.init();
  return { db, dataDir };
}

it('retries a frozen result once after backoff, even if the live room changes', async () => {
  const { db } = await localStore();
  const confirmed = vi.fn();
  const queue = new ResultQueue(db, confirmed);
  await queue.restore();
  const save = vi.spyOn(db, 'save').mockRejectedValueOnce(new Error('temporary failure'));
  const result = finalResult();
  queue.enqueue(result);
  result.players[0].score = 0;
  queue.flush(Date.now());
  queue.flush(Date.now());
  await queue.settle();
  expect(confirmed).not.toHaveBeenCalled();
  expect(queue.blocked).toBe(true);
  queue.flush(Date.now());
  expect(save).toHaveBeenCalledTimes(1);
  queue.flush(Date.now() + 2000);
  await queue.settle();
  expect(confirmed).toHaveBeenCalledTimes(1);
  expect(queue.blocked).toBe(false);
  expect(queue.size).toBe(0);
  expect((await db.history(result.hostId)).stats).toMatchObject({ matches: 1, points: 5 });
  await db.close();
});

it('replays a complete temporary file after an interrupted rename and a torn local history line', async () => {
  const { db, dataDir } = await localStore();
  const first = new ResultQueue(db, vi.fn());
  await first.restore();
  const result = finalResult();
  await writeFile(join(dataDir, 'matches.ndjson'), '{"unfinished":');
  await writeFile(join(db.pendingDirectory, result.matchId + '.json.tmp'), JSON.stringify(result));
  await db.close();
  const restarted = new Store({ dataDir, production: false, uri: '' });
  await restarted.init();
  const queue = new ResultQueue(restarted, vi.fn());
  await queue.restore();
  expect(queue.metrics.recovered).toBe(1);
  queue.flush(Date.now());
  await queue.settle();
  expect(await readdir(restarted.pendingDirectory)).toEqual([]);
  expect((await restarted.history(result.hostId)).stats).toMatchObject({ matches: 1, points: 5 });
  await restarted.close();
});

it('never replays pending results into a different database', () => {
  const target = (uri: string) => new Store({ uri }).pendingDirectory;
  const local = target('');
  const one = target('mongodb://localhost:27017/one');
  expect(one).not.toBe(local);
  expect(one).not.toBe(target('mongodb://localhost:27017/two'));
  expect(one).toBe(target('mongodb://guest:example@localhost:27017/one?retryWrites=true'));
});
