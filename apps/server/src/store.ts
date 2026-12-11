import mongoose, { type Connection, type InferSchemaType, type Model } from 'mongoose';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { REWARDS, type Snapshot, type Skin, type RewardSkin, type LeaderboardEntry } from '../../../packages/shared/src/index.js';
import { buildHistory, earnedRewards, rankedMatch, summarize, type HistoryEntry } from './history.js';

const resultSchema = new mongoose.Schema(
  {
    matchId: { type: String, unique: true, required: true },
    room: String,
    result: mongoose.Schema.Types.Mixed,
  },
  { timestamps: true },
);
resultSchema.index({ 'result.players.id': 1, createdAt: -1 });
const userSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, required: true },
    googleSub: { type: String, unique: true, sparse: true },
    email: String,
    name: String,
    skin: { type: String, default: 'classic' },
    owned: { type: [String], default: ['classic', 'sprout', 'crown', 'headphones', 'ninja'] },
  },
  { timestamps: true },
);
const feedbackSchema = new mongoose.Schema(
  { playerId: String, matchId: String, message: String },
  { timestamps: true },
);
export type StoreOptions = {
  uri?: string;
  dataDir?: string;
  production?: boolean;
  selectionTimeoutMs?: number;
};
type UserRecord = InferSchemaType<typeof userSchema>;
const duplicateKey = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;

export class Store {
  mongo = false;
  private connection?: Connection;
  private results?: Model<InferSchemaType<typeof resultSchema>>;
  private users?: Model<UserRecord>;
  private reports?: Model<InferSchemaType<typeof feedbackSchema>>;
  private seen = new Set<string>();
  private queue: Promise<void> = Promise.resolve();
  private directory: string;
  private ranking?: { until: number; rows: Promise<Map<string, Omit<LeaderboardEntry, 'you'> & { at: number }>> };
  constructor(private options: StoreOptions = {}) {
    this.directory = resolve(options.dataDir || process.env.DATA_DIR || '.local-data');
  }
  async init() {
    const uri = this.options.uri ?? process.env.MONGODB_URI;
    if (uri) {
      const connection = mongoose.createConnection(uri, {
        serverSelectionTimeoutMS: this.options.selectionTimeoutMs ?? 8000,
        bufferCommands: false,
        maxPoolSize: 10,
      });
      this.connection = connection;
      // Reconnect errors are reflected in readiness; never log a credential-bearing URI.
      connection.on('error', () => {});
      try {
        await connection.asPromise();
        this.results = connection.model('Match', resultSchema);
        this.users = connection.model('User', userSchema);
        this.reports = connection.model('Feedback', feedbackSchema);
        await Promise.all([this.results.init(), this.users.init(), this.reports.init()]);
        this.mongo = true;
      } catch {
        await connection.close().catch(() => {});
        throw new Error('DATABASE_CONNECTION_FAILED');
      }
    } else {
      if (this.options.production ?? process.env.NODE_ENV === 'production')
        throw new Error('MONGODB_URI is required in production');
      await mkdir(this.directory, { recursive: true });
      try {
        const rows = (await readFile(resolve(this.directory, 'matches.ndjson'), 'utf8'))
          .trim()
          .split('\n');
        for (const row of rows) {
          try {
            this.seen.add(JSON.parse(row).matchId);
          } catch {
            /* Ignore interrupted final record. */
          }
        }
      } catch {
        /* First launch. */
      }
    }
  }
  async save(result: Snapshot) {
    if (!result.matchId) return;
    const confirmed = { ...result, saved: this.mongo ? 'saved' : 'local' };
    if (this.mongo) {
      try {
        await this.results!.updateOne(
          { matchId: result.matchId },
          { $setOnInsert: { room: result.code, result: confirmed } },
          { upsert: true },
        );
      } catch (error) {
        if (!duplicateKey(error) || !(await this.results!.exists({ matchId: result.matchId })))
          throw error;
      }
      this.ranking = undefined;
      return;
    }
    const id = result.matchId;
    const write = this.queue
      .catch(() => {})
      .then(async () => {
        if (this.seen.has(id)) return;
        await appendFile(
          resolve(this.directory, 'matches.ndjson'),
          JSON.stringify({ matchId: id, result: confirmed }) + '\n',
          'utf8',
        );
        this.seen.add(id);
        this.ranking = undefined;
      });
    this.queue = write;
    await write;
  }
  async feedback(playerId: string, message: string, matchId?: string) {
    if (this.mongo) await this.reports!.create({ playerId, message, matchId });
    else
      await appendFile(
        resolve(this.directory, 'feedback.ndjson'),
        JSON.stringify({ at: Date.now(), playerId, message, matchId }) + '\n',
      );
  }
  async user(id: string) {
    return this.mongo ? await this.users!.findOne({ id }).lean() : null;
  }
  private async *matches(playerId?: string): AsyncGenerator<Snapshot> {
    if (this.mongo) {
      const filter = playerId ? { 'result.players.id': playerId } : {};
      for await (const row of this.results!.find(filter).select('result').lean().cursor())
        yield row.result as Snapshot;
    } else {
      await this.queue.catch(() => {});
      let text = '';
      try {
        text = await readFile(resolve(this.directory, 'matches.ndjson'), 'utf8');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
      for (const line of text.split('\n')) {
        if (!line.trim()) continue;
        try {
          const result = JSON.parse(line).result as Snapshot | undefined;
          if (result && (!playerId || result.players?.some((p) => p.id === playerId)))
            yield result;
        } catch {
          /* Ignore an interrupted final record. */
        }
      }
    }
  }
  async history(playerId: string, limit = 10) {
    const entries: HistoryEntry[] = [];
    const unlocked = new Set<RewardSkin>();
    for await (const result of this.matches(playerId)) {
      const entry = summarize(result, playerId);
      if (entry) entries.push(entry);
      for (const reward of earnedRewards(result, playerId)) unlocked.add(reward);
    }
    return { ...buildHistory(entries, limit), unlocked: [...unlocked] };
  }
  async canEquip(playerId: string, skin: Skin) {
    if (!(skin in REWARDS)) return true;
    for await (const result of this.matches(playerId)) {
      if (earnedRewards(result, playerId).includes(skin as RewardSkin)) return true;
    }
    return false;
  }
  private async calculateRanking() {
    const rows = new Map<string, Omit<LeaderboardEntry, 'you'> & { at: number }>();
    for await (const result of this.matches()) {
      const players = rankedMatch(result);
      const top = Math.max(...players.map((p) => p.score));
      for (const player of players) {
        const row = rows.get(player.id) ?? { name: player.name, wins: 0, points: 0, matches: 0, at: 0 };
        if (result.serverTime >= row.at) {
          row.at = result.serverTime;
          row.name = player.name;
        }
        row.matches++;
        row.points += player.score;
        if (player.score === top) row.wins++;
        rows.set(player.id, row);
      }
    }
    return rows;
  }
  async leaderboard(playerId: string): Promise<LeaderboardEntry[]> {
    if (!this.ranking || Date.now() >= this.ranking.until) {
      const rows = this.calculateRanking().catch((error) => {
        if (this.ranking?.rows === rows) this.ranking = undefined;
        throw error;
      });
      this.ranking = { rows, until: Date.now() + 30000 };
    }
    return [...await this.ranking.rows]
      .sort(([aId, a], [bId, b]) => b.wins - a.wins || b.points - a.points || aId.localeCompare(bId))
      .slice(0, 10)
      .map(([id, { name, wins, points, matches }]) => ({ name, wins, points, matches, you: id === playerId }));
  }
  async link(id: string, googleSub: string, email: string, name: string) {
    if (!this.mongo) throw new Error('ACCOUNT_UNAVAILABLE');
    const guest = await this.users!.findOne({ id });
    if (guest?.googleSub && guest.googleSub !== googleSub)
      throw new Error('ACCOUNT_ALREADY_LINKED');
    const existing = await this.users!.findOne({ googleSub });
    if (existing) {
      if (guest && guest.id !== existing.id && existing.owned.includes(guest.skin)) {
        existing.skin = guest.skin;
        await existing.save();
      }
      return existing;
    }
    try {
      return await this.users!.findOneAndUpdate(
        { id, $or: [{ googleSub: { $exists: false } }, { googleSub }] },
        { $set: { googleSub, email, name }, $setOnInsert: { id } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
    } catch (error) {
      if (duplicateKey(error)) {
        const canonical = await this.users!.findOne({ googleSub });
        if (canonical) return canonical;
      }
      throw error;
    }
  }
  async skin(id: string, skin: Skin) {
    if (!this.mongo) throw new Error('ACCOUNT_UNAVAILABLE');
    const existing = await this.users!.findOne({ id });
    if (skin in REWARDS ? !await this.canEquip(id, skin) : existing && !existing.owned.includes(skin))
      return null;
    return this.users!.findOneAndUpdate(
      { id },
      { $set: { skin }, $setOnInsert: { id } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
  }
  healthy() {
    return !this.mongo || this.connection?.readyState === 1;
  }
  async close() {
    await this.queue.catch(() => {});
    await this.connection?.close();
  }
}
