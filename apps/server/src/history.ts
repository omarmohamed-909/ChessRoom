import { leadingTeam, teamTotals, type GameKind, type RewardSkin, type Snapshot, type Team } from '../../../packages/shared/src/index.js';

type Scorer = Pick<Snapshot['players'][number], 'team' | 'score' | 'id'>;

/** Tied leaders share first place, including a drawn team match. */
export function matchRank(players: Scorer[], me: Scorer) {
  if (!me.team) return 1 + players.filter((p) => p.score > me.score).length;
  const winner = leadingTeam(teamTotals(players));
  return !winner || winner === me.team ? 1 : 2;
}

export function roundWins(history: Snapshot['history'], me: Scorer) {
  return history.filter(({ standings }) => {
    if (!me.team) return standings.some((row) => row.id === me.id && row.rank === 1);
    const winner = leadingTeam(teamTotals(standings));
    return !winner || winner === me.team;
  }).length;
}

export function rankedMatch(result: Pick<Snapshot, 'players' | 'phase' | 'training' | 'smokeTest' | 'history'>) {
  const players = (result.players ?? []).filter((p) => p.playing);
  return result.phase === 'finished' && !result.training && !result.smokeTest && players.length >= 2 &&
    players.every((p) => !p.bot) && result.history.length > 0 ? players : [];
}

export function earnedRewards(result: Snapshot, playerId: string): RewardSkin[] {
  const players = rankedMatch(result);
  const me = players.find((p) => p.id === playerId);
  if (!me || !result.matchId) return [];
  const rewards: RewardSkin[] = [];
  if (matchRank(players, me) === 1) {
    rewards.push('champion');
    if (result.history.length >= 3 && result.history.every(({ standings }) => {
      const winners = standings.filter((p) => p.rank === 1);
      return winners.length === 1 && winners[0].id === playerId;
    })) rewards.push('eclipse');
  }
  if (result.history.some(r => r.game === 'push' && r.standings.some(
    p => p.id === playerId && (p.knockouts ?? 0) > 0,
  ))) rewards.push('frost');
  if (result.history.some(r => r.game === 'bomb' && r.standings.some(
    p => p.id === playerId && (p.passes ?? 0) > 0,
  ))) rewards.push('volt');
  return rewards;
}

export type HistoryEntry = {
  xp?: { match: number; bonus: number; tournament?: number };
  matchId: string;
  at: number;
  code: string;
  rank: number;
  team?: Team;
  teamScore?: number;
  score: number;
  players: number;
  bots: number;
  games: GameKind[];
  roundWins: number;
  winners: string[];
};

export type PlayerStats = {
  matches: number;
  wins: number;
  podiums: number;
  points: number;
  bestScore: number;
  roundWins: number;
  favorite: GameKind | null;
};

export type PlayerHistory = { stats: PlayerStats; recent: HistoryEntry[] };

/** Reduces one saved match snapshot to the viewer's perspective, or null if absent. */
export function summarize(result: Snapshot, playerId: string): HistoryEntry | null {
  const playing = (result.players || []).filter((p) => p.playing);
  const me = playing.find((p) => p.id === playerId);
  if (!me || !result.matchId) return null;
  const totals = me.team && teamTotals(playing);
  const top = Math.max(0, ...playing.map((p) => p.score));
  return {
    matchId: result.matchId,
    at: result.serverTime || 0,
    code: result.code,
    rank: matchRank(playing, me),
    ...(totals && me.team && { team: me.team, teamScore: totals[me.team] }),
    score: me.score,
    players: playing.length,
    bots: playing.filter((p) => p.bot).length,
    games: (result.history || []).map((r) => r.game),
    roundWins: roundWins(result.history || [], me),
    winners: playing.filter((p) => totals ? matchRank(playing, p) === 1 : p.score === top).map((p) => p.name),
  };
}

export function buildHistory(entries: HistoryEntry[], limit = 10): PlayerHistory {
  const sorted = [...entries].sort((a, b) => b.at - a.at);
  const played = new Map<GameKind, number>();
  for (const e of sorted)
    for (const g of e.games) played.set(g, (played.get(g) || 0) + 1);
  let favorite: GameKind | null = null;
  for (const [game, count] of played)
    if (!favorite || count > (played.get(favorite) || 0)) favorite = game;
  return {
    stats: {
      matches: sorted.length,
      wins: sorted.filter((e) => e.rank === 1).length,
      podiums: sorted.filter((e) => e.rank <= 3).length,
      points: sorted.reduce((sum, e) => sum + e.score, 0),
      bestScore: Math.max(0, ...sorted.map((e) => e.score)),
      roundWins: sorted.reduce((sum, e) => sum + e.roundWins, 0),
      favorite,
    },
    recent: sorted.slice(0, limit),
  };
}
