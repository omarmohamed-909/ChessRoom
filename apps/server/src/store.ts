import mongoose, { type Connection, type InferSchemaType, type Model } from 'mongoose';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import {
  FREE_SKINS,
  SKINS,
  REWARDS,
  type Snapshot,
  type Skin,
  type RewardSkin,
  type LeaderboardEntry,
} from '../../../packages/shared/src/index.js';
import {
  buildHistory,
  earnedRewards,
  matchRank,
  rankedMatch,
  summarize,
  type HistoryEntry,
} from './history.js';
import { CompetitionLog } from './competition.js';

const resultSchema = new mongoose.Schema(
  {
    matchId: { type: String, unique: true, required: true },
    room: String,
    result: mongoose.Schema.Types.Mixed,
  },
  { timestamps: true },
);
resultSchema.index({ 'result.players.id': 1, createdAt: -1 });
// History and leaderboards only consume standings. Leave the arena layout,
// physics, input, chat, and per-frame effects in the original result document.
const historyFields = [
  'matchId', 'serverTime', 'phase', 'code', 'training', 'smokeTest', 'publicRoom',
  'players.id', 'players.name', 'players.skin', 'players.playing', 'players.eligible',
  'players.bot', 'players.score', 'players.team', 'history.game', 'history.standings.id',
  'history.standings.team', 'history.standings.points',
  'history.standings.rank', 'history.standings.knockouts', 'history.standings.passes',
  'tournament.completed', 'tournament.total', 'tournament.cancelled',
  'tournament.standings.id', 'tournament.standings.award',
].map((field) => 'result.' + field).join(' ');
const userSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, required: true },
    googleSub: { type: String, unique: true, sparse: true },
    mergedInto: { type: String, index: true, sparse: true },
    email: String,
    name: String,
    skin: { type: String, default: 'classic' },
    flair: { type: Number, default: 0 },
    owned: { type: [String], default: () => [...FREE_SKINS] },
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
  private readonly directory: string;
  private readonly uri: string;
  readonly pendingDirectory: string;
  private ranking?: {
    until: number;
    rows: Promise<Map<string, Omit<LeaderboardEntry, 'you'> & { at: number }>>;
  };
  constructor(private readonly options: StoreOptions = {}) {
    this.directory = resolve(options.dataDir || process.env.DATA_DIR || '.local-data');
    // Never replay a development file into Mongo, or a staging result into another database.
    this.uri = options.uri ?? process.env.MONGODB_URI ?? '';
    const target = this.uri.split('?')[0].replace(/^mongodb(?:\+srv)?:\/\/(?:.*@)?/, '');
    const namespace = target ? createHash('sha256').update(target).digest('hex') : 'local';
    this.pendingDirectory = resolve(this.directory, 'pending-results', namespace);
  }
  async init() {
    const uri = this.uri;
    if (uri) {
      const connection = mongoose.createConnection(uri, {
        serverSelectionTimeoutMS: this.options.selectionTimeoutMs ?? 8000,
        socketTimeoutMS: 15000,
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
        const path = resolve(this.directory, 'matches.ndjson');
        const text = await readFile(path, 'utf8');
        // A crash can leave a partial last line. Never append a recovered result to it.
        if (text && !text.endsWith('\n')) await appendFile(path, '\n', { flush: true });
        for (const row of text.trim().split('\n')) {
          try {
            this.seen.add(JSON.parse(row).matchId);
          } catch {
            /* Ignore interrupted final record. */
          }
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    }
  }
  async save(result: Snapshot) {
    if (!result.matchId) return;
    const confirmed = { ...result, saved: this.mongo ? 'saved' : 'local' };
    if (this.mongo) {
      try {
        const write = await this.results!.updateOne(
          { matchId: result.matchId },
          { $setOnInsert: { room: result.code, result: confirmed } },
          { upsert: true, writeConcern: { w: 'majority', wtimeoutMS: 8000 } },
        );
        if (!write.acknowledged) throw new Error('UNCONFIRMED_WRITE');
      } catch (error) {
        if (!duplicateKey(error) || !(await this.results!.exists({ matchId: result.matchId }).readConcern('majority')))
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
          { encoding: 'utf8', flush: true },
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
  private async *matches(ids?: string[]): AsyncGenerator<Snapshot> {
    if (this.mongo) {
      const filter = ids ? { 'result.players.id': { $in: ids } } : {};
      for await (const row of this.results!.find(filter).select(historyFields).lean().cursor())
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
          if (result && (!ids || result.players?.some((p) => ids.includes(p.id)))) yield result;
        } catch {
          /* Ignore an interrupted final record. */
        }
      }
    }
  }
  async history(playerId: string, limit = 10, includeCompetition = false) {
    const entries: HistoryEntry[] = [];
    const log = includeCompetition ? new CompetitionLog() : null;
    const unlocked = new Set<RewardSkin>();
    const sources = this.mongo
      ? await this.users!.find({ mergedInto: playerId })
          .sort({ createdAt: 1, id: 1 })
          .select('id owned')
          .lean()
      : [];
    const ids = [playerId, ...sources.map((u) => u.id)];
    const owned = [
      ...((await this.user(playerId))?.owned ?? []),
      ...sources.flatMap((u) => u.owned),
    ];
    for (const skin of owned) if (Object.hasOwn(REWARDS, skin)) unlocked.add(skin as RewardSkin);
    // Match documents are unique by matchId. Keep their original standings
    // for all opponents and prefer the Google seat whenever it actually played.
    for await (const result of this.matches(ids)) {
      const seats = ids.filter((id) => result.players.some((p) => p.playing && p.id === id));
      if (!seats.length) continue;
      const entry = summarize(result, seats[0]);
      if (entry) {
        entries.push(entry);
        log?.add(result, seats[0], entry, ids);
      }
      for (const seat of seats)
        for (const reward of earnedRewards(result, seat)) unlocked.add(reward);
    }
    const links = log && this.mongo && log.opponentIds.size
      ? await this.users!.find({ id: { $in: [...log.opponentIds] }, mergedInto: { $exists: true } })
          .sort({ createdAt: 1, id: 1 })
          .select('id mergedInto')
          .lean()
      : [];
    // Annotate entries with the awards for each match before taking the recent slice.
    const competition = log?.build(ids, links);
    return {
      ...buildHistory(entries, limit),
      unlocked: [...unlocked],
      ...(competition && { competition }),
    };
  }
  async canEquip(playerId: string, skin: Skin) {
    if (!(skin in REWARDS)) return true;
    return (await this.history(playerId, 0)).unlocked.includes(skin as RewardSkin);
  }
  private async calculateRanking() {
    const aliases = this.mongo
      ? await this.users!.find({ mergedInto: { $exists: true } })
          .sort({ createdAt: 1, id: 1 })
          .select('id mergedInto')
          .lean()
      : [];
    const owners = new Map(aliases.map((u, i) => [u.id, { id: u.mergedInto!, order: i + 1 }]));
    const rows = new Map<string, Omit<LeaderboardEntry, 'you'> & { at: number }>();
    for await (const result of this.matches()) {
      const players = rankedMatch(result);
      const seats = new Map<string, (typeof players)[number]>();
      for (const p of players) {
        const owner = owners.get(p.id);
        const id = owner?.id ?? p.id;
        const previous = seats.get(id);
        if (!previous || (owner?.order ?? 0) < (owners.get(previous.id)?.order ?? 0))
          seats.set(id, p);
      }
      for (const [id, player] of seats) {
        const row = rows.get(id) ?? {
          name: player.name,
          skin: 'classic' as Skin,
          wins: 0,
          points: 0,
          matches: 0,
          at: 0,
        };
        if (result.serverTime >= row.at) {
          row.at = result.serverTime;
          row.name = player.name;
          row.skin = SKINS.includes(player.skin) ? player.skin : 'classic';
        }
        row.matches++;
        row.points += player.score;
        if (matchRank(players, player) === 1) row.wins++;
        rows.set(id, row);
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
    return [...(await this.ranking.rows)]
      .sort(
        ([aId, a], [bId, b]) => b.wins - a.wins || b.points - a.points || aId.localeCompare(bId),
      )
      .slice(0, 10)
      .map(([id, { name, skin, wins, points, matches }]) => ({
        name,
        skin,
        wins,
        points,
        matches,
        you: id === playerId,
      }));
  }
  async link(id: string, googleSub: string, email: string, name: string) {
    if (!this.mongo) throw new Error('ACCOUNT_UNAVAILABLE');
    const guest = await this.users!.findOne({ id });
    if (guest?.googleSub && guest.googleSub !== googleSub)
      throw new Error('ACCOUNT_ALREADY_LINKED');
    let existing = await this.users!.findOne({ googleSub });
    if (!existing)
      try {
        return await this.users!.findOneAndUpdate(
          {
            id,
            mergedInto: { $exists: false },
            $or: [{ googleSub: { $exists: false } }, { googleSub }],
          },
          { $set: { googleSub, email, name }, $setOnInsert: { id } },
          { upsert: true, new: true, setDefaultsOnInsert: true },
        );
      } catch (error) {
        if (!duplicateKey(error)) throw error;
        existing = await this.users!.findOne({ googleSub });
        if (!existing) throw new Error('ACCOUNT_ALREADY_LINKED');
      }
    if (existing.id === id) return existing;
    // A single atomic ownership claim works on standalone MongoDB as well as Atlas.
    // Never turn the old guest cookie into an authenticated Google session.
    try {
      await this.users!.updateOne(
        {
          id,
          googleSub: { $exists: false },
          $or: [{ mergedInto: { $exists: false } }, { mergedInto: existing.id }],
        },
        { $set: { mergedInto: existing.id } },
        { upsert: true },
      );
    } catch (error) {
      if (duplicateKey(error)) throw new Error('ACCOUNT_ALREADY_LINKED');
      throw error;
    }
    this.ranking = undefined;
    if (
      guest &&
      !guest.mergedInto &&
      SKINS.includes(guest.skin as Skin) &&
      (await this.canEquip(existing.id, guest.skin as Skin))
    ) {
      existing.skin = guest.skin;
      existing.flair = guest.flair;
      await existing.save();
    }
    return existing;
  }
  async skin(id: string, skin: Skin, flair?: number) {
    if (!this.mongo) throw new Error('ACCOUNT_UNAVAILABLE');
    if (!(await this.canEquip(id, skin))) return null;
    return this.users!.findOneAndUpdate(
      { id },
      { $set: { skin, ...(flair !== undefined && { flair }) }, $setOnInsert: { id } },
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
