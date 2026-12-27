import { randomInt } from 'node:crypto';
import { TEAMS, type Player, type Room, type Team } from '../../../packages/shared/src/index.js';

function editable(room: Room) {
  if (room.phase !== 'lobby' || room.training || room.publicRoom || room.smokeTest)
    throw new Error('TEAMS_PRIVATE');
}

function resetReady(room: Room) {
  for (const p of room.players) p.ready = !!p.bot;
}

/** Assign only the incoming seat. A reconnect never changes sides. */
export function assignSeat(room: Room, seat: Player) {
  if (!room.teamSize) return;
  if (room.players.length >= room.teamSize * 2) throw new Error('ROOM_FULL');
  const blue = room.players.filter((p) => p.team === 'blue').length;
  const orange = room.players.length - blue;
  // When both sides have room, prefer splitting humans before filling with bots.
  const balance = room.players.reduce(
    (n, p) => (!!p.bot !== !!seat.bot ? n : n + (p.team === 'blue' ? 1 : -1)),
    0,
  );
  seat.team =
    blue === room.teamSize
      ? 'orange'
      : orange === room.teamSize
        ? 'blue'
        : (balance || blue - orange) > 0
          ? 'orange'
          : 'blue';
}

function shuffle(players: Player[]) {
  for (let i = players.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [players[i], players[j]] = [players[j], players[i]];
  }
  return players;
}

export function shuffleTeams(room: Room) {
  editable(room);
  if (!room.teamSize) throw new Error('TEAMS_DISABLED');
  // Keep slot order, spawn points and individual avatar colours intact.
  const order = [
    ...shuffle(room.players.filter((p) => !p.bot)),
    ...shuffle(room.players.filter((p) => p.bot)),
  ];
  const first = randomInt(2);
  order.forEach((p, i) => {
    p.team = TEAMS[(i + first) % 2];
  });
  resetReady(room);
}

export function configureTeams(room: Room, size: 0 | 2 | 3) {
  editable(room);
  if ((room.teamSize ?? 0) === size) return;
  if (size) {
    if (room.players.length > size * 2) throw new Error('TEAMS_TOO_MANY');
    room.teamSize = size;
    shuffleTeams(room);
  } else {
    delete room.teamSize;
    for (const p of room.players) delete p.team;
    resetReady(room);
  }
}

export function chooseTeam(room: Room, player: Player, team: Team) {
  editable(room);
  if (!room.teamSize) throw new Error('TEAMS_DISABLED');
  if (player.team === team) return;
  const side = room.players.filter((p) => p.team === team);
  if (side.length >= room.teamSize) {
    const bot = side.find((p) => p.bot);
    if (!bot) throw new Error('TEAM_FULL');
    bot.team = player.team;
  }
  player.team = team;
  resetReady(room);
}

export function swapTeams(room: Room, id: string, otherId: string) {
  editable(room);
  if (!room.teamSize) throw new Error('TEAMS_DISABLED');
  const player = room.players.find((p) => p.id === id);
  const other = room.players.find((p) => p.id === otherId);
  if (!player || !other || player.team === other.team) throw new Error('STALE_COMMAND');
  [player.team, other.team] = [other.team, player.team];
  resetReady(room);
}

export function requireFullTeams(room: Room) {
  if (!room.teamSize) return;
  if (
    room.players.length !== room.teamSize * 2 ||
    TEAMS.some(
      (side) => room.players.filter((p) => p.connected && p.team === side).length !== room.teamSize,
    )
  )
    throw new Error('TEAMS_INCOMPLETE');
}
