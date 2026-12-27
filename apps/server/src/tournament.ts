import { leadingTeam, teamTotals, TOURNAMENT_XP, type Room, type Tournament } from '../../../packages/shared/src/index.js';

export function configureTournament(room: Room, total: Tournament['total'] | 0) {
  if (room.phase !== 'lobby' || room.publicRoom || room.training || room.smokeTest)
    throw new Error('TOURNAMENT_PRIVATE');
  if (total && room.players.some((p) => p.bot)) throw new Error('TOURNAMENT_HUMANS');
  if ((room.tournament?.total ?? 0) === total) return;
  if (total) room.tournament = { total, completed: 0, standings: [] };
  else delete room.tournament;
  // Everyone must opt in again when the host changes the length.
  for (const p of room.players) p.ready = false;
}

export function beginLeg(room: Room) {
  const cup = room.tournament;
  if (!cup) return;
  if (room.publicRoom || room.training || room.smokeTest || room.players.some((p) => p.bot))
    throw new Error('TOURNAMENT_HUMANS');
  if (cup.cancelled || cup.completed >= cup.total) throw new Error('TOURNAMENT_OVER');
  if (room.saved === 'pending') throw new Error('TOURNAMENT_SAVING');
  const standings: Tournament['standings'] = cup.standings.length
    ? cup.standings
    : room.players.filter((p) => p.connected).map(({ id, name, team }) => ({
        id, name, ...(team && { team }), points: 0,
      }));
  const active = standings.filter((p) => !p.withdrawn);
  if (
    active.length < 2 ||
    active.some((p) => !room.players.some((q) => q.id === p.id && q.connected && p.team === q.team))
  )
    throw new Error('TOURNAMENT_WAIT');
  room.tournament = { ...cup, standings };
}

// A reconnect during the grace period keeps the same seat. Once it expires,
// retain points for display but exclude that seat from all future legs.
export function withdraw(room: Room, id: string) {
  const cup = room.tournament;
  if (
    !cup ||
    cup.cancelled ||
    cup.completed === cup.total ||
    !cup.standings.some((p) => p.id === id && !p.withdrawn)
  )
    return;
  const standings = cup.standings
    .map((p) => (p.id === id ? { ...p, withdrawn: true as const } : p))
    .sort((a, b) => Number(!!a.withdrawn) - Number(!!b.withdrawn));
  const cancelled = !!room.teamSize || standings.filter((p) => !p.withdrawn).length < 2;
  room.tournament = { ...cup, standings, ...(cancelled && { cancelled: true }) };
}

// Called only on the roundResults -> finished transition. Rebuild rows rather
// than mutating past snapshots, including those waiting for database confirmation.
export function finishLeg(room: Room) {
  const cup = room.tournament;
  if (!cup || cup.cancelled || cup.completed === cup.total) return;
  const completed = cup.completed + 1;
  const standings = cup.standings
    .map((row) => {
      const p = room.players.find((p) => p.id === row.id && p.playing && p.eligible && !p.bot);
      return row.withdrawn || !p
        ? { ...row, withdrawn: true as const }
        : { ...row, name: p.name, points: row.points + p.score };
    })
    .sort((a, b) => Number(!!a.withdrawn) - Number(!!b.withdrawn) || b.points - a.points);
  if (standings.filter((row) => !row.withdrawn).length < (room.teamSize ? 2 * room.teamSize : 2)) {
    room.tournament = { ...cup, cancelled: true, standings };
    return;
  }
  if (completed === cup.total) {
    const winner = room.teamSize && leadingTeam(teamTotals(standings));
    for (const row of standings) {
      if (row.withdrawn) continue;
      const champion = room.teamSize ? !winner || row.team === winner : row.points === standings[0].points;
      row.award = champion ? TOURNAMENT_XP.champion : TOURNAMENT_XP.finisher;
    }
  }
  room.tournament = { ...cup, standings, completed };
}

export function returnToLobby(room: Room) {
  const cup = room.tournament;
  if (
    !cup ||
    (!cup.cancelled && cup.completed !== cup.total) ||
    (room.phase !== 'finished' && room.phase !== 'cancelled')
  )
    throw new Error('STALE_COMMAND');
  resetLobby(room);
}

export function returnTeamToLobby(room: Room) {
  if (!room.teamSize || room.tournament || !['finished', 'cancelled'].includes(room.phase))
    throw new Error('STALE_COMMAND');
  resetLobby(room);
}

function resetLobby(room: Room) {
  if (room.saved === 'pending') throw new Error('TOURNAMENT_SAVING');
  delete room.tournament;
  delete room.finalists;
  delete room.reason;
  delete room.bomb;
  delete room.coins;
  delete room.stormSeed;
  room.phase = 'lobby';
  room.matchId = null;
  room.history = [];
  room.round = 0;
  room.vote = null;
  room.saved = 'none';
  room.tiles = [];
  room.batteries = [];
  room.doors = [];
  for (const p of room.players) {
    p.playing = false;
    p.ready = !!p.bot;
    p.eligible = true;
    p.score = 0;
    delete p.rematchRequested;
    delete p.push;
  }
}
