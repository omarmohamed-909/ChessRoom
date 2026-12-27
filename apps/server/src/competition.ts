import {
  SKINS,
  TIERS,
  XP,
  matchXP,
  teamTotals,
  type Challenge,
  type Competition,
  type GameKind,
  type Rival,
  type Snapshot,
  type PublicPlayer,
  type Room,
} from '../../../packages/shared/src/index.js';
import { matchRank, rankedMatch, roundWins, type HistoryEntry } from './history.js';

const DAY = 86_400_000;
const dayOf = (time: number) => Math.floor(time / DAY);

function finishers(result: Room | Snapshot) {
  return rankedMatch(result).filter((p) => p.eligible !== false);
}

// The final scoreboard can show the base award without reading any account
// history. Daily awards require the player's saved matches and stay private.
export function finalStandings(room: Room): Room['finalists'] {
  const playing = room.players.filter((p) => p.playing);
  const eligible = finishers(room);
  return playing.map(({ id, name, skin, flair, color, bot, score, team }) => {
    const seat = { id, name, skin, flair, color, bot, score, ...(team && { team }) };
    if (eligible.length < 2 || !eligible.some((p) => p.id === id)) return seat;
    return { ...seat, matchXp: matchXP(roundWins(room.history, seat), matchRank(playing, seat) === 1) };
  });
}

function missions(day: number): Challenge[] {
  return [
    { goal: 'matches', target: 1, bonus: 10, progress: 0 },
    day % 2 === 0
      ? { goal: 'roundWins', target: 2, bonus: 15, progress: 0 }
      : { goal: 'wins', target: 1, bonus: 15, progress: 0 },
    day % 3 === 0
      ? { goal: 'rounds', target: 5, bonus: 25, progress: 0 }
      : { goal: 'games', target: 3, bonus: 25, progress: 0 },
  ];
}

// Pay each goal on the first match that crosses its target. Re-reading history
// never grants more XP, even after midnight or a linked account merge.
function advance(daily: Challenge[], games: Set<GameKind>, entry: HistoryEntry) {
  const before = games.size;
  for (const game of entry.games) games.add(game);
  const increments = {
    matches: 1,
    wins: Number(entry.rank === 1),
    roundWins: entry.roundWins,
    rounds: entry.games.length,
    games: games.size - before,
  };
  let bonus = 0;
  for (const mission of daily) {
    if (mission.progress >= mission.target) continue;
    mission.progress = Math.min(mission.target, mission.progress + increments[mission.goal]);
    if (mission.progress === mission.target) bonus += mission.bonus;
  }
  return bonus;
}

type Opponent = Pick<PublicPlayer, 'id' | 'name' | 'score' | 'skin'>;
type Match = { entry: HistoryEntry; opponents: Opponent[]; tournament?: number };
type Link = { id: string; mergedInto?: string | null };

export function standing(xp: number) {
  const level = 1 + Math.floor(xp / XP.perLevel);
  let tier: Competition['tier'] = TIERS[0].id;
  for (const item of TIERS) if (level >= item.level) tier = item.id;
  return { xp, level, tier };
}

// Only the stats view requests this projection. Keep compact scores, never
// retain the arena, input, or replay state, and never expose account IDs.
export class CompetitionLog {
  private matches: Match[] = [];
  readonly opponentIds = new Set<string>();

  add(result: Snapshot, seat: string, entry: HistoryEntry, ids: string[]) {
    const players = finishers(result);
    if (!players.some((p) => p.id === seat) || !players.some((p) => !ids.includes(p.id))) return;
    const opponents: Opponent[] = [];
    const cup = result.tournament;
    const tournament = cup && !result.publicRoom && !cup.cancelled && cup.completed === cup.total
      ? cup.standings.find(row => row.id === seat)?.award
      : undefined;
    this.matches.push({ entry, opponents, tournament });
    if (result.publicRoom) return;
    const totals = entry.team && teamTotals(players);
    for (const { id, name, score, skin, team } of players) {
      if (ids.includes(id) || (entry.team && team === entry.team)) continue;
      opponents.push({ id, name, score: totals && team ? totals[team] : score, skin });
      this.opponentIds.add(id);
    }
  }

  build(ids: string[], links: Link[], now = Date.now()): Competition {
    const self = new Set(ids);
    // Links arrive oldest first, as for the leaderboard. A canonical seat
    // takes precedence over an alias present in the same match.
    const owners = new Map(links.map((u, i) => [u.id, { id: u.mergedInto ?? u.id, order: i + 1 }]));
    const rivals = new Map<string, Rival>();
    const games = new Set<GameKind>();
    let currentDay = -1;
    let daily: Challenge[] = [];
    let xp = 0;
    let matches = 0;
    this.matches.sort(
      (a, b) => a.entry.at - b.entry.at || a.entry.matchId.localeCompare(b.entry.matchId),
    );
    for (const { entry, opponents, tournament } of this.matches) {
      const seats = new Map<string, Opponent>();
      for (const opponent of opponents) {
        const link = owners.get(opponent.id);
        const id = link?.id ?? opponent.id;
        if (self.has(id)) continue;
        const previous = seats.get(id);
        if (!previous || (link?.order ?? 0) < (owners.get(previous.id)?.order ?? 0))
          seats.set(id, opponent);
      }
      if (opponents.length && !seats.size) continue;
      for (const [id, other] of seats) {
        const rival: Rival = rivals.get(id) ?? {
          name: '',
          skin: 'classic',
          wins: 0,
          losses: 0,
          draws: 0,
          recent: [],
        };
        rival.name = other.name;
        rival.skin = SKINS.includes(other.skin) ? other.skin : 'classic';
        const mine = entry.teamScore ?? entry.score;
        if (mine > other.score) rival.wins++;
        else if (mine < other.score) rival.losses++;
        else rival.draws++;
        rival.recent.unshift({ at: entry.at, mine, theirs: other.score });
        if (rival.recent.length > 5) rival.recent.pop();
        rivals.set(id, rival);
      }
      const day = dayOf(entry.at);
      if (day !== currentDay) {
        games.clear();
        currentDay = day;
        daily = missions(day);
      }
      const match = matchXP(entry.roundWins, entry.rank === 1);
      const bonus = advance(daily, games, entry);
      entry.xp = { match, bonus, ...(tournament && { tournament }) };
      xp += match + bonus + (tournament ?? 0);
      matches++;
    }
    const today = dayOf(now);
    return {
      ...standing(xp),
      matches,
      daily: currentDay === today ? daily : missions(today),
      resetAt: (today + 1) * DAY,
      serverTime: now,
      rivals: [...rivals.values()].sort((a, b) => b.recent[0].at - a.recent[0].at).slice(0, 12),
    };
  }
}
