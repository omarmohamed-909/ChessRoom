import { mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Snapshot } from '../../../packages/shared/src/index.js';
import type { Store } from './store.js';

type Entry = {
  result: Snapshot;
  staged: boolean;
  retryAt: number;
  failures: number;
};

/** One writer per data directory. A replay always uses the original match ID. */
export class ResultQueue {
  private readonly entries = new Map<string, Entry>();
  private readonly writing = new Map<string, Promise<void>>();
  readonly metrics = { recovered: 0, journalErrors: 0, persistenceErrors: 0 };

  constructor(
    private readonly store: Store,
    private readonly confirmed: (result: Snapshot) => void,
  ) {}

  get size() {
    return this.entries.size;
  }

  get blocked() {
    return [...this.entries.values()].some((entry) => entry.failures > 0);
  }

  async restore() {
    const dir = this.store.pendingDirectory;
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const files = new Set(await readdir(dir));
    for (const file of files) {
      const final = file.replace(/\.tmp$/, '');
      if (!final.endsWith('.json') || (file !== final && files.has(final))) continue;
      const text = await readFile(join(dir, file), 'utf8');
      let result: Snapshot;
      try {
        result = JSON.parse(text);
      } catch {
        // A partial write cannot safely be replayed. Preserve it for operator inspection.
        if (file === final) throw new Error('INVALID_PENDING_RESULT');
        this.metrics.journalErrors++;
        continue;
      }
      if (
        !result?.matchId ||
        final !== result.matchId + '.json' ||
        result.phase !== 'finished' ||
        !Array.isArray(result.players) ||
        !Array.isArray(result.history)
      ) {
        throw new Error('INVALID_PENDING_RESULT');
      }
      if (file !== final) await rename(join(dir, file), join(dir, final));
      this.entries.set(result.matchId, { result, staged: true, retryAt: 0, failures: 0 });
      this.metrics.recovered++;
    }
  }

  enqueue(result: Snapshot) {
    if (!result.matchId || result.phase !== 'finished') throw new Error('INCOMPLETE_RESULT');
    if (this.entries.has(result.matchId)) return;
    // Freeze nested history and player state before a rematch or departure can change them.
    this.entries.set(result.matchId, {
      result: structuredClone(result),
      staged: false,
      retryAt: 0,
      failures: 0,
    });
  }

  flush(now: number) {
    for (const [id, entry] of this.entries) {
      if (this.writing.has(id) || entry.retryAt > now) continue;
      // Bound recovery load without delaying the initial journal write for a new match.
      if (entry.staged && this.writing.size >= 4) continue;
      const work = this.persist(id, entry).finally(() => this.writing.delete(id));
      this.writing.set(id, work);
    }
  }

  async settle() {
    await Promise.all(this.writing.values());
  }

  private async persist(id: string, entry: Entry) {
    const path = join(this.store.pendingDirectory, id + '.json');
    if (!entry.staged) {
      try {
        await writeFile(path + '.tmp', JSON.stringify(entry.result), { flush: true, mode: 0o600 });
        await rename(path + '.tmp', path);
        entry.staged = true;
      } catch {
        // A full or unavailable disk must not prevent a healthy database write.
        this.metrics.journalErrors++;
      }
    }
    try {
      await this.store.save(entry.result);
    } catch {
      this.metrics.persistenceErrors++;
      entry.failures++;
      entry.retryAt = Date.now() + Math.min(30000, 1000 * 2 ** (entry.failures - 1));
      return;
    }
    // A crash between the write and unlink replays an idempotent save.
    if (entry.staged) {
      await unlink(path).catch(() => this.metrics.journalErrors++);
    }
    this.entries.delete(id);
    this.confirmed(entry.result);
  }
}
