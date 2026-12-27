import { z } from 'zod';

export const PROTOCOL = 1;
export const CONFIG = {
  cols: 12,
  rows: 8,
  speed: 3.4,
  radius: 0.23,
  dashDistance: 1.5,
  dashMs: 150,
  dashCooldown: 4000,
  voteMs: 8000,
  revealMs: 1200,
  roundMs: 45000,
  resultsMs: 4500,
  reconnectMs: 20000,
  inputTtl: 250,
  tickRate: 30,
  snapshotRate: 15,
  maxPlayers: 6,
  maxRounds: 6,
  tileGraceMs: 3500,
  footprintFuseMs: 1650,
  tileWarningMs: 1650,
  doorSwapMs: 1400,
  doorClueMs: 3000,
} as const;
export const COLORS = ['#b9ff66', '#ab9dff', '#ff9776', '#77ddff', '#ffce62', '#f599d8'];
export const SYMBOLS = ['●', '◆', '▲', '★', '✚', '☾'];
export const LOBBY_MESSAGES = ['hello', 'readyUp', 'oneMinute', 'goodLuck', '🔥', '😂', '👋', '💚'] as const;
export type LobbyMessage = (typeof LOBBY_MESSAGES)[number];
export type LobbyChatEntry = { id: string; name: string; message: LobbyMessage };
export const FREE_SKINS = [
  'classic', 'sprout', 'crown', 'headphones', 'ninja',
  'bunny', 'orbit', 'ember',
] as const;
export const REWARDS = {
  champion: { color: '#ffb34d', achievement: 'firstWin' },
  eclipse: { color: '#f18bff', achievement: 'sweep' },
  frost: { color: '#6eecff', achievement: 'knockout' },
  volt: { color: '#ffe769', achievement: 'bombPass' },
} as const;
export const SKINS = [...FREE_SKINS, 'champion', 'eclipse', 'frost', 'volt'] as const;
export type Skin = (typeof SKINS)[number];
export const HELMET_SKINS = ['orbit', 'ember', 'frost', 'volt'] as const;
export type HelmetSkin = (typeof HELMET_SKINS)[number];
export function isHelmet(skin: Skin): skin is HelmetSkin {
  return HELMET_SKINS.includes(skin as HelmetSkin);
}

// Stable wire and saved IDs. Low two bits select the trail, high two the dance.
export const DANCES = ['auto', 'shuffle', 'twirl', 'bounce'] as const;
export const TRAILS = ['classic', 'comet', 'polar', 'pulse'] as const;
export type Dance = (typeof DANCES)[number];
export type Trail = (typeof TRAILS)[number];
export const flairSchema = z.number().int().min(0).max(15);
export const flairId = (dance: Dance, trail: Trail) => DANCES.indexOf(dance) * 4 + TRAILS.indexOf(trail);
export const danceFor = (id = 0) => DANCES[(id >> 2) & 3];
export const trailFor = (id = 0) => TRAILS[id & 3];
export type RewardSkin = keyof typeof REWARDS;
export type LeaderboardEntry = { name: string; skin: Skin; wins: number; points: number; matches: number; you: boolean };
export const DEFAULT_GAMES = ['tiles', 'batteries', 'doors', 'zone'] as const;
export const CLASSIC_GAMES = [...DEFAULT_GAMES, 'push', 'bomb'] as const;
export const ARCADE_GAMES = ['laser', 'racing', 'coins', 'ice', 'meteors'] as const;
export type ArcadeGame = (typeof ARCADE_GAMES)[number];
export const arcadeSeconds = { laser: 30, racing: 40, coins: 32, ice: 30, meteors: 30 };
export function isArcade(kind: string): kind is ArcadeGame {
  return Object.hasOwn(arcadeSeconds, kind);
}
export const GAMES = [...CLASSIC_GAMES, ...ARCADE_GAMES] as const;
export type GameKind = (typeof GAMES)[number];
export const XP = { match: 20, roundWin: 5, win: 15, perLevel: 100 } as const;
export const TOURNAMENT_LENGTHS = [2, 3, 5] as const;
export const TOURNAMENT_XP = { champion: 50, finisher: 15 } as const;
export const TEAMS = ['blue', 'orange'] as const;
export type Team = (typeof TEAMS)[number];
type Seat = { team?: Team };

export function sameTeam(a: Seat, b: Seat) {
  return a.team !== undefined && a.team === b.team;
}

/** Pass only the players still in the arena. */
export function oneTeamLeft(alive: readonly Seat[]) {
  return alive.length < 2 || alive.every((p) => sameTeam(p, alive[0]));
}

export function teamTotals(rows: readonly (Seat & ({ points: number } | { score: number }))[]) {
  const totals = { blue: 0, orange: 0 };
  for (const row of rows) {
    if (row.team) totals[row.team] += 'points' in row ? row.points : row.score;
  }
  return totals;
}

export function leadingTeam({ blue, orange }: Record<Team, number>): Team | null {
  return blue === orange ? null : blue > orange ? 'blue' : 'orange';
}

export type Tournament = {
  total: (typeof TOURNAMENT_LENGTHS)[number];
  completed: number;
  cancelled?: true;
  standings: {
    id: string;
    name: string;
    points: number;
    team?: Team;
    withdrawn?: true;
    award?: number;
  }[];
};
export const TIERS = [
  { id: 'bronze', level: 1 },
  { id: 'silver', level: 3 },
  { id: 'gold', level: 6 },
  { id: 'platinum', level: 10 },
  { id: 'diamond', level: 15 },
  { id: 'master', level: 21 },
] as const;
export type Tier = (typeof TIERS)[number]['id'];
export type DailyGoal = 'matches' | 'wins' | 'roundWins' | 'games' | 'rounds';
export type Challenge = { goal: DailyGoal; target: number; progress: number; bonus: number };
export type Rival = {
  name: string;
  skin: Skin;
  wins: number;
  draws: number;
  losses: number;
  recent: { at: number; mine: number; theirs: number }[];
};
export type Competition = {
  xp: number;
  level: number;
  tier: Tier;
  matches: number;
  daily: Challenge[];
  resetAt: number;
  serverTime: number;
  rivals: Rival[];
};
export function matchXP(roundWins: number, first: boolean) {
  return XP.match + roundWins * XP.roundWin + (first ? XP.win : 0);
}
export const BOT_DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type BotDifficulty = (typeof BOT_DIFFICULTIES)[number];
export const DEFAULT_BOT_DIFFICULTY: BotDifficulty = 'easy';
export const ZONE_DURATION = 30000;
export const ZONE_GRACE = 300;
export const PUSH_DURATION = 30000;
export const PUSH_BODY_RADIUS = 0.43;
export const BOMB_FUSES = [8000, 5000] as const;
export const BOMB_LOCK_MS = 550;
export function confineBomb(p: Point, velocity: Point) {
  if (p.x < PUSH_BODY_RADIUS || p.x > CONFIG.cols - PUSH_BODY_RADIUS) {
    p.x = Math.min(CONFIG.cols - PUSH_BODY_RADIUS, Math.max(PUSH_BODY_RADIUS, p.x));
    velocity.x = 0;
  }
  if (p.y < PUSH_BODY_RADIUS || p.y > CONFIG.rows - PUSH_BODY_RADIUS) {
    p.y = Math.min(CONFIG.rows - PUSH_BODY_RADIUS, Math.max(PUSH_BODY_RADIUS, p.y));
    velocity.y = 0;
  }
}
export function roundDuration(game: GameKind) {
  if (isArcade(game)) return arcadeSeconds[game] * 1000;
  if (game === 'bomb') return BOMB_FUSES[0] * (CONFIG.maxPlayers - 1);
  return game === 'push' ? PUSH_DURATION : game === 'zone' ? ZONE_DURATION : CONFIG.roundMs;
}

// Server, bots and both renderers sample the same field from the round clock.
// No moving beam, meteor or platform positions travel over the network.
export function laserField(ms: number, rule: number) {
  const beams = [];
  const period = rule ? 3450 : 2950;
  const wave = Math.floor(ms / period);
  for (let i = Math.max(0, wave - 1); i <= wave; i++) {
    const age = ms - i * period;
    const vertical = rule ? i % 2 === 0 : true;
    const extent = vertical ? 12 : 8;
    const flight = Math.max(2100, (rule ? 3400 : 3000) - i * 90);
    const progress = (age - 1050) / flight;
    if (progress > 1) continue;
    const reverse = rule ? i % 4 > 1 : i % 2 === 1;
    const pos = Math.max(0, progress) * extent;
    const gap = 1.3 + ((i * 37 + 21) % 83) / 82 * ((vertical ? 8 : 12) - 2.6);
    beams.push({ vertical, pos: reverse ? extent - pos : pos, gap, warning: progress < 0 });
  }
  return beams;
}

export const BEAM_HALF_GAP = 1.15;
export const RACE_LAPS = 3;
export const RACE_GATES = [3.4, 8.5];
export const BRIDGE_HALF_WIDTH = 1.05;
export function raceBridge(ms: number, rule: number, lane: number) {
  return {
    y: 4 + 2.15 * Math.sin(ms / (rule ? 850 : 1280) + lane * Math.PI),
    half: rule ? 1.38 : 1.07,
  };
}
export function raceSaw(ms: number) {
  return 4 + 3 * Math.sin(ms / 620);
}
export const COIN_SLOTS = Array.from({ length: 12 }, (_, i) => ({
  x: 1.5 + (i % 4) * 3, y: 1.2 + Math.floor(i / 4) * 2.8,
}));
export const ICE_RADIUS = 1.48;
export function icePad(ms: number, rule: number) {
  const a = ms / 2300;
  return { x: 6 + 3.75 * Math.sin(a), y: 4 + 2.12 * Math.sin(rule ? 2 * a : a + Math.PI / 2) };
}

// Ice keeps momentum even when the player releases the stick.
export function skate(velocity: Point, dir: Point, dt: number, dash: boolean) {
  if (dash) return pushDrive(velocity, dir, dt, true, true);
  const n = normalize(dir.x, dir.y);
  const drag = Math.exp(-dt * (n.x || n.y ? 1.9 : 0.84));
  return { x: velocity.x * drag + n.x * 4.7 * (1 - drag),
    y: velocity.y * drag + n.y * 4.7 * (1 - drag) };
}

export const METEOR_WARN = 1450;
export const METEOR_HIT = 360;
export function meteorField(ms: number, rule: number, seed: number) {
  const interval = rule ? 1250 : 1650;
  const wave = Math.floor(ms / interval);
  const stones = [];
  for (let i = Math.max(0, wave - 1); i <= wave; i++) {
    const age = ms - interval * i;
    if (age > METEOR_WARN + METEOR_HIT) continue;
    const rng = seeded(seed + i * 719);
    const count = Math.min(6, (rule ? 4 : 3) + Math.floor(i / 6));
    const start = Math.floor(rng() * 12);
    for (let n = 0; n < count; n++) {
      const slot = COIN_SLOTS[(start + 5 * n) % 12];
      stones.push({ x: slot.x + rng() * 1.8 - 0.9, y: slot.y + rng() * 1.7 - 0.85,
        radius: rule ? 1.06 : 1.43, age, hot: age >= METEOR_WARN });
    }
  }
  return stones;
}

// The outside edge is the elimination line for the player's center.
export function pushRadius(elapsed: number) {
  const t = Math.max(0, Math.min(1, elapsed / PUSH_DURATION));
  return 3.75 - 3.4 * t * t;
}

// Shared steering only. Contacts, transferred momentum and eliminations belong to the server.
export function pushDrive(velocity: Point, dir: Point, dt: number, ice: boolean, dash: boolean, carrying = false) {
  const n = normalize(dir.x, dir.y);
  if (dash) {
    const speed = (CONFIG.dashDistance * 1000) / CONFIG.dashMs;
    return { x: n.x * speed, y: n.y * speed };
  }
  const speed = CONFIG.speed * (carrying ? 1.2 : 1);
  const dx = n.x * speed - velocity.x, dy = n.y * speed - velocity.y;
  const amount = Math.min(1, (ice ? 8 : 16) * dt / (Math.hypot(dx, dy) || 1));
  return { x: velocity.x + dx * amount, y: velocity.y + dy * amount };
}

export function safeZone(elapsed: number, rule: 0 | 1) {
  const progress = Math.min(1, Math.max(0, elapsed) / ZONE_DURATION);
  const drift = Math.sin(progress * Math.PI * 5) * Math.min(1, progress * 5);
  return {
    x: 6 + (rule === 0 ? drift * 3.8 * progress : 0),
    y: 4 + (rule === 1 ? drift * 2.5 * progress : 0),
    halfWidth: 6 - progress * 5.4,
    halfHeight: 4 - progress * 3.4,
  };
}
export type Phase =
  'lobby' | 'vote' | 'reveal' | 'playing' | 'roundResults' | 'finished' | 'cancelled';
export type Point = { x: number; y: number };
export type Input = Point & { seq: number };
export type Player = Point & {
  id: string;
  team?: Team;
  name: string;
  color: number;
  skin: Skin;
  flair?: number;
  bot?: boolean;
  botDifficulty?: BotDifficulty;
  ready: boolean;
  rematchRequested?: boolean;
  connected: boolean;
  joinedAt: number;
  disconnectedAt: number | null;
  eligible: boolean;
  playing: boolean;
  alive: boolean;
  score: number;
  roundValue: number;
  rank: number;
  bonus: number;
  dashUntil: number;
  crossedGap: boolean;
  dashSteppedAt?: number;
  push?: Point & { hitAt: number; by?: number };
  dashReadyAt: number;
  dashX: number;
  dashY: number;
  faceX: number;
  faceY: number;
  input: Input;
  inputAt: number;
  lastSeq: number;
  eliminatedAt: number | null;
  outsideZoneSince?: number;
  carried: number[];
  doorStage: number;
  doorStageAt: number;
  finishedAt: number | null;
  trapUntil: number;
  feedback: {
    kind: 'deposit' | 'lostBattery' | 'wrongDoor' | 'correctDoor' | 'gapCleared' | 'fellThrough'
      | 'coin' | 'steal' | 'robbed' | 'checkpoint' | 'lava' | 'frozen' | 'scorched';
    at: number;
    value: number;
  } | null;
  emoji: string | null;
  emojiUntil: number;
};
export type Tile = { x: number; y: number; fallsAt: number };

export function scheduleTiles(start: number, rule: 0 | 1, rng: () => number): Tile[] {
  const { cols, rows, tileGraceMs, roundMs } = CONFIG;
  const last = cols * rows - 1;
  return Array.from({ length: last + 1 }, (_, i) => {
    const x = i % cols, y = Math.floor(i / cols);
    const distance = rule === 0
      ? Math.min(x, cols - 1 - x, y, rows - 1 - y)
      : Math.hypot(x - (cols - 1) / 2, y - (rows - 1) / 2);
    return { x, y, order: distance + rng() * 0.3 };
  }).sort((a,b) => a.order - b.order).map(({ x,y }, i) => ({
    x, y, fallsAt: start + tileGraceMs + Math.pow(i / last, 0.85) * (roundMs - tileGraceMs - 2000),
  }));
}

export function fallsThrough(tile: Tile, now: number, start: number, dashing: boolean) {
  if (dashing) return false;
  if (now - start >= CONFIG.tileGraceMs) {
    tile.fallsAt = Math.min(tile.fallsAt, now + CONFIG.footprintFuseMs);
  }
  return now >= tile.fallsAt;
}
export type Battery = Point & {
  id: number;
  value: number;
  active: boolean;
  respawnAt: number;
  pickupAt?: number;
  dropped?: boolean;
};
export type DoorStage = { symbols: number[]; target: number };
// Both the referee and the arena clock use the same two loading bays.
export function batteryDock(elapsed: number) {
  const clock = Math.max(0, elapsed);
  const left = Math.floor(clock / 12000) % 2 === 0;
  return { x: left ? 3 : 9, nextX: left ? 9 : 3, remainingMs: 12000 - (clock % 12000) };
}
export function doorSymbols(stage: DoorStage, swapped: boolean) {
  const [left, middle, right] = stage.symbols;
  return swapped ? [right, left, middle] : stage.symbols;
}
export const BATTERY_TRAPS = [
  { x: 3, y: 4.5, offset: 0 },
  { x: 9, y: 4.5, offset: 1800 },
  { x: 6, y: 2.5, offset: 900 },
] as const;
export function trapPhase(elapsed: number, offset: number) {
  const cycle = (Math.max(0, elapsed) + offset) % 3600;
  return cycle < 1200 ? 'active' : cycle < 2800 ? 'safe' : 'warning';
}
export type VoteResult = {
  counts: [number, number];
  selected: 0 | 1;
  minority: string[];
  tied: boolean;
};
export type RoundRecord = {
  game: GameKind;
  rule: 0 | 1;
  vote: VoteResult;
  standings: { id: string; name: string; team?: Team; rank: number; points: number; value: number; knockouts?: number; passes?: number }[];
};
export type Room = {
  code: string;
  hostId: string;
  phase: Phase;
  matchId: string | null;
  round: number;
  endsAt: number;
  phaseStartedAt: number;
  createdAt: number;
  updatedAt: number;
  seed: number;
  training: boolean;
  publicRoom?: boolean;
  teamSize?: 2 | 3;
  tournament?: Tournament;
  /** Private automated playtest. Persist its results but never award ranks or cosmetics. */
  smokeTest?: boolean;
  lobbyChat?: LobbyChatEntry[];
  practiceGapX?: number;
  /** Fixed coin slots are shared by clients. Only the occupancy bitset is sent. */
  coins?: number;
  stormSeed?: number;
  bomb?: { holder: number; passedAt: number; blastAt?: number; blastColor?: number };
  playlist: GameKind[];
  game: GameKind;
  players: Player[];
  vote: VoteResult | null;
  tiles: Tile[];
  batteries: Battery[];
  doors: DoorStage[];
  history: RoundRecord[];
  /** Completed match only. The room roster can change independently. */
  finalists?: (Pick<Player, 'id' | 'name' | 'skin' | 'flair' | 'color' | 'bot' | 'score' | 'team'> & { matchXp?: number })[];
  saved: 'none' | 'pending' | 'saved' | 'local';
  reason?: string;
};
export type PublicPlayer = Omit<
  Player,
  'input' | 'inputAt' | 'joinedAt' | 'disconnectedAt' | 'crossedGap' | 'dashSteppedAt'
> & {
  reconnectTimer?: { remainingMs: number };
};
export type Snapshot = Omit<Room, 'seed' | 'doors' | 'players' | 'createdAt' | 'updatedAt'> & {
  /** Active matches only. Full standings travel between matches. */
  leg?: [number, number];
  protocol: number;
  serverTime: number;
  players: PublicPlayer[];
  doors: { symbols: number[]; clue: number | null }[];
};
export type ReconnectTimer = {
  remainingMs: number;
};
export type Ack = { ok: boolean; error?: string; code?: string };
export const nameSchema = z
  .string()
  .trim()
  .min(1)
  .max(18)
  .regex(/^[\p{L}\p{N} _.-]+$/u);
export const commandSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('create'),
    id: z.string().uuid(),
    name: nameSchema,
    skin: z.enum(SKINS),
    flair: flairSchema.optional(),
    training: z.boolean().default(false),
    practiceGame: z.enum(GAMES).optional(),
  }),
  z.object({
    type: z.literal('join'),
    id: z.string().uuid(),
    code: z.string().regex(/^[A-Z2-9]{6}$/),
    name: nameSchema,
    skin: z.enum(SKINS),
    flair: flairSchema.optional(),
  }),
  z.object({
    type: z.literal('quickMatch'),
    id: z.string().uuid(),
    name: nameSchema,
    skin: z.enum(SKINS),
    flair: flairSchema.optional(),
  }),
  z.object({ type: z.literal('ready'), id: z.string().uuid(), ready: z.boolean() }),
  z.object({ type: z.literal('lobbyChat'), id: z.string().uuid(), message: z.enum(LOBBY_MESSAGES) }),
  z.object({ type: z.literal('appearance'), id: z.string().uuid(), skin: z.enum(SKINS), flair: flairSchema.optional() }),
  z.object({ type: z.literal('start'), id: z.string().uuid() }),
  z.object({ type: z.literal('teams'), id: z.string().uuid(), size: z.literal([0, 2, 3] as const) }),
  z.object({ type: z.literal('chooseTeam'), id: z.string().uuid(), team: z.enum(TEAMS) }),
  z.object({ type: z.literal('shuffleTeams'), id: z.string().uuid() }),
  z.object({
    type: z.literal('swapTeams'), id: z.string().uuid(),
    playerId: z.string().uuid(), otherId: z.string().uuid(),
  }),
  z.object({ type: z.literal('teamLobby'), id: z.string().uuid(), matchId: z.string().uuid() }),
  z.object({
    type: z.literal('dash'),
    id: z.string().uuid(),
    matchId: z.string().uuid(),
    round: z.number().int().min(0).max(CONFIG.maxRounds - 1),
    phase: z.enum(['vote', 'playing']),
  }),
  z.object({
    type: z.literal('tournament'),
    id: z.string().uuid(),
    total: z.literal([0, ...TOURNAMENT_LENGTHS] as const),
  }),
  z.object({ type: z.literal('tournamentLobby'), id: z.string().uuid(), matchId: z.string().uuid() }),
  z.object({ type: z.literal('rematch'), id: z.string().uuid(), matchId: z.string().uuid().optional() }),
  z.object({
    type: z.literal('requestRematch'),
    id: z.string().uuid(),
    matchId: z.string().uuid(),
    requested: z.boolean(),
  }),
  z.object({ type: z.literal('leave'), id: z.string().uuid() }),
  z.object({
    type: z.literal('emoji'),
    id: z.string().uuid(),
    emoji: z.enum(['🔥', '😂', '💚', '👀', '😎', '💀']),
  }),
  z.object({ type: z.literal('kick'), id: z.string().uuid(), playerId: z.string().uuid() }),
  z.object({
    type: z.literal('addBot'),
    id: z.string().uuid(),
    lang: z.enum(['ar', 'en']).default('ar'),
    difficulty: z.enum(BOT_DIFFICULTIES).default(DEFAULT_BOT_DIFFICULTY),
  }),
  z.object({
    type: z.literal('setBotDifficulty'),
    id: z.string().uuid(),
    playerId: z.string().uuid(),
    difficulty: z.enum(BOT_DIFFICULTIES),
  }),
  z.object({
    type: z.literal('playlist'),
    id: z.string().uuid(),
    playlist: z.array(z.enum(GAMES)).min(1).max(CONFIG.maxRounds),
  }),
]);
export type Command = z.infer<typeof commandSchema>;
export const inputSchema = z.object({
  x: z.number().finite().min(-1).max(1),
  y: z.number().finite().min(-1).max(1),
  seq: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  matchId: z.string().nullable(),
  round: z.number().int().min(0).max(CONFIG.maxRounds - 1),
});
// Version 1 of the opt-in compact frame format. Keep every frame independent:
// losing a volatile update must never invalidate the next one.
function playerRow(p: PublicPlayer) {
  return [
    p.id, p.name, p.color, p.skin, p.ready, p.connected, p.eligible, p.playing, p.alive,
    p.x, p.y, p.score, p.roundValue, p.rank, p.bonus, p.dashUntil, p.dashReadyAt,
    p.dashX, p.dashY, p.faceX, p.faceY, p.lastSeq, p.eliminatedAt, p.carried,
    p.doorStage, p.doorStageAt, p.finishedAt, p.trapUntil, p.feedback, p.emoji, p.emojiUntil,
    p.bot ?? null, p.botDifficulty ?? null, p.rematchRequested ?? null,
    p.push ?? null, p.outsideZoneSince ?? null, p.reconnectTimer ?? null,
    ...(p.flair ? [p.flair] : []),
  ] as const;
}

function readPlayer(row: ReturnType<typeof playerRow>): PublicPlayer {
  const [
    id, name, color, skin, ready, connected, eligible, playing, alive,
    x, y, score, roundValue, rank, bonus, dashUntil, dashReadyAt,
    dashX, dashY, faceX, faceY, lastSeq, eliminatedAt, carried,
    doorStage, doorStageAt, finishedAt, trapUntil, feedback, emoji, emojiUntil,
    bot, botDifficulty, rematchRequested, push, outsideZoneSince, reconnectTimer, flair,
  ] = row;
  const p: PublicPlayer = {
    id, name, color, skin, ready, connected, eligible, playing, alive,
    x, y, score, roundValue, rank, bonus, dashUntil, dashReadyAt,
    dashX, dashY, faceX, faceY, lastSeq, eliminatedAt, carried,
    doorStage, doorStageAt, finishedAt, trapUntil, feedback, emoji, emojiUntil,
  };
  if (bot !== null) p.bot = bot;
  if (botDifficulty !== null) p.botDifficulty = botDifficulty;
  if (rematchRequested !== null) p.rematchRequested = rematchRequested;
  if (push !== null) p.push = push;
  if (outsideZoneSince !== null) p.outsideZoneSince = outsideZoneSince;
  if (reconnectTimer !== null) p.reconnectTimer = reconnectTimer;
  if (flair) p.flair = flair;
  return p;
}

export function compactFrame({ players, tiles, ...state }: Snapshot) {
  const cells = new Array<number>(tiles.length * 2);
  for (let i = 0; i < tiles.length; i++) {
    const tile = tiles[i];
    cells[i * 2] = tile.y * CONFIG.cols + tile.x;
    cells[i * 2 + 1] = tile.fallsAt - state.phaseStartedAt;
  }
  // Six stable colour slots fit in a single mask. No change to solo frames.
  const blue = state.teamSize
    ? players.reduce((bits, p) => p.team === 'blue' ? bits | (1 << p.color) : bits, 0)
    : undefined;
  return { ...state, ...(blue !== undefined && { blue }), players: players.map(playerRow), cells };
}

export function expandFrame({ players, cells, blue, ...state }: ReturnType<typeof compactFrame>): Snapshot {
  const tiles: Tile[] = [];
  for (let i = 0; i < cells.length; i += 2) {
    tiles.push({
      x: cells[i] % CONFIG.cols,
      y: Math.floor(cells[i] / CONFIG.cols),
      fallsAt: state.phaseStartedAt + cells[i + 1],
    });
  }
  const roster = players.map(readPlayer);
  if (blue !== undefined) {
    for (const p of roster) p.team = blue & (1 << p.color) ? 'blue' : 'orange';
  }
  return { ...state, players: roster, tiles };
}

export type ServerEvents = {
  testInstance: (tag: string) => void;
  snapshot: (state: Snapshot) => void;
  frame: (state: ReturnType<typeof compactFrame>) => void;
  notice: (notice: { message: string }) => void;
};
export type ClientEvents = {
  resync: () => void;
  command: (command: Command, ack: (result: Ack) => void) => void;
  input: (input: z.infer<typeof inputSchema>) => void;
};

export function voteZone(p: Point): 0 | 1 | null {
  if (p.y < 1 || p.y > 6.4) return null;
  if (p.x >= 0.5 && p.x <= 5.2) return 0;
  if (p.x >= 6.8 && p.x <= 11.5) return 1;
  return null;
}
export function normalize(x: number, y: number): Point {
  const n = Math.hypot(x, y);
  return n > 1 ? { x: x / n, y: y / n } : { x, y };
}
export function advancePosition(p: Point, dir: Point, dt: number, dash = false): Point {
  const n = normalize(dir.x, dir.y),
    speed = dash ? CONFIG.dashDistance / (CONFIG.dashMs / 1000) : CONFIG.speed;
  return {
    x: Math.max(CONFIG.radius, Math.min(CONFIG.cols - CONFIG.radius, p.x + n.x * speed * dt)),
    y: Math.max(CONFIG.radius, Math.min(CONFIG.rows - CONFIG.radius, p.y + n.y * speed * dt)),
  };
}
export function resolveVote(
  players: Pick<Player, 'id' | 'x' | 'y'>[],
  random: () => number,
): VoteResult {
  const counts: [number, number] = [0, 0];
  for (const p of players) {
    const z = voteZone(p);
    if (z !== null) counts[z]++;
  }
  const tied = counts[0] === counts[1],
    selected: 0 | 1 = tied ? (random() < 0.5 ? 0 : 1) : counts[0] > counts[1] ? 0 : 1;
  return {
    counts,
    selected,
    tied,
    minority: tied
      ? []
      : players.filter((p) => voteZone(p) !== null && voteZone(p) !== selected).map((p) => p.id),
  };
}
export function seeded(seed: number): () => number {
  let n = seed >>> 0;
  return () => {
    n += 0x6d2b79f5;
    let t = n;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function pointsForRank(rank: number) {
  return rank === 1 ? 5 : rank === 2 ? 3 : rank === 3 ? 2 : 1;
}
export function rankings<T>(items: T[], value: (p: T) => number): { item: T; rank: number }[] {
  const sorted = [...items].sort((a, b) => value(b) - value(a));
  return sorted.map((item, i) => ({
    item,
    rank: i === 0 ? 1 : sorted.findIndex((p) => value(p) === value(item)) + 1,
  }));
}
export function makePlayer(
  id: string,
  name: string,
  color: number,
  skin: Skin,
  now: number,
  bot = false,
): Player {
  return {
    id,
    name,
    color,
    skin,
    bot,
    x: 6,
    y: 3 + color * 0.24,
    ready: bot,
    connected: true,
    joinedAt: now,
    disconnectedAt: null,
    eligible: true,
    playing: false,
    alive: true,
    score: 0,
    roundValue: 0,
    rank: 0,
    bonus: 0,
    dashUntil: 0,
    crossedGap: false,
    dashReadyAt: 0,
    dashX: 0,
    dashY: 1,
    faceX: 0,
    faceY: 1,
    input: { x: 0, y: 0, seq: 0 },
    inputAt: 0,
    lastSeq: -1,
    eliminatedAt: null,
    carried: [],
    doorStage: 0,
    doorStageAt: now,
    finishedAt: null,
    trapUntil: 0,
    feedback: null,
    emoji: null,
    emojiUntil: 0,
  };
}
export function snapshot(room: Room, now: number, viewerId = room.hostId): Snapshot {
  const { seed, createdAt, updatedAt, players, doors, tournament, ...state } = room;
  const viewer = players.find((p) => p.id === viewerId);
  return {
    ...state,
    protocol: PROTOCOL,
    ...(tournament && (state.phase === 'lobby' || state.phase === 'finished' || state.phase === 'cancelled'
      ? { tournament }
      : { leg: [tournament.completed + 1, tournament.total] as [number, number] })),
    ...(state.bomb && { bomb: { ...state.bomb } }),
    serverTime: now,
    players: players.map(
      ({ input, inputAt, disconnectedAt, joinedAt, crossedGap, dashSteppedAt, ...p }) => {
        const publicPlayer: PublicPlayer = p;
        if (p.push) publicPlayer.push = { ...p.push };
        if (!publicPlayer.connected && disconnectedAt !== null) {
          const elapsed = now - disconnectedAt;
          const remaining = CONFIG.reconnectMs - elapsed;
          if (remaining > 0) {
            publicPlayer.reconnectTimer = { remainingMs: remaining };
          }
        }
        return publicPlayer;
      },
    ),
    doors: doors.map((d, index) => ({
      symbols: doorSymbols(
        d,
        room.vote?.selected === 1 &&
          index === viewer?.doorStage &&
          now - viewer.doorStageAt >= CONFIG.doorSwapMs,
      ),
      clue:
        room.phase === 'playing' &&
        (index !== viewer?.doorStage ||
          (room.vote?.selected === 0 && now - viewer.doorStageAt > CONFIG.doorClueMs))
          ? null
          : d.target,
    })),
  };
}
