# Network contract · protocol 1

## Trust and session

`POST /api/session` returns `{ id, user, googleEnabled, storage }` and creates an opaque signed HttpOnly guest cookie if needed. Tokens are HS256, issuer `chaos-room`, 30-day expiry. In production the cookie is Secure, host-only and SameSite=Lax. Web and API **must use HTTPS under the same registrable domain** for reliable Safari/mobile behavior. Never put guest credentials in invitation links or browser storage.

Socket.IO connects with credentials. The handshake verifies the signature and expiry. Each guest has one active socket; a newer connection moves that session out of the older tab. Room membership is kept separately from historical participants so leaving a running game allows entering another room.

## Client events

**Teams** are optional in private, non-training lobbies. The host sends `{type: 'teams', id, size}` with 2, 3 or 0 for solo. The host may send `shuffleTeams` or `swapTeams` with `playerId` and `otherId`. Each player may send `chooseTeam` with `team` set to `blue` or `orange`. A full side may trade a bot for the requester. A change resets human readiness. The host starts only with two full, connected sides. Team selection stays locked through the match and all cup legs.

The server sends `teamSize` and each player's `team`. Compact frames use one `blue` mask indexed by the stable player colour slot. Bits set to one identify blue seats. Team scores are the sum of individual points. A tie awards both sides first place. Finished matches freeze team membership in the finalists and round standings. History preserves personal points and adds `team` and `teamScore`. Head-to-head records compare team totals against opponents only.

Losing a seat after the 20-second reconnect window or an explicit departure cancels the active team match and any unfinished team cup. Completed results stay saved. For a standalone team match the host can send `{type: 'teamLobby', id, matchId}` to reopen the lobby, or `{type: 'rematch', id, matchId}` for a full roster. Cups retain their existing lobby and rematch commands.

After a match finishes, a guest can send `{type: 'requestRematch', id, matchId, requested: boolean}` to set or withdraw their own request. The server rejects stale match IDs. Only the host can start the next match. The UI counts connected guests with `rematchRequested` and the next match clears every request.

**Friends Cup** — In a private lobby without bots, the host sends `{type: 'tournament', id, total}` with 2, 3 or 5 matches, or 0 for single-match mode. A change clears readiness. Starting the first match locks the participants and repeats the lobby playlist for each match. The running game sends only `leg: [current, total]` for the cup. Lobby and result snapshots carry `tournament` with the cumulative standings. Ordinary matches omit both fields.

Each completed match adds its actual score once. The host advances with `{type: 'rematch', id, matchId}` after the save succeeds and all remaining participants are connected. An explicit exit or expired reconnect window removes a player from contention. Fewer than two remaining players cancels the cup. Finished matches stay in history. The last saved match awards 50 XP to each joint leader and 15 XP to each other finisher. History includes this separately as `xp.tournament` when requested with `competition=1`. The host sends `{type: 'tournamentLobby', id, matchId}` after completion or cancellation to reopen the room. Live cup state has the same in-memory lifetime as the room.

`resync()` requests a reliable snapshot for the requesting viewer only. After two seconds without a room frame, the browser sends one request. The server limits requests to one per second per player. After five seconds without a frame the client reconnects. Disconnected seats expose only the remaining reservation time in `reconnectTimer.remainingMs`.

For single-game practice, send `create` with `training: true` and a `practiceGame` from `GAMES`, then send `start`. Omitting the game keeps the default training playlist. The eleven choices are `tiles`, `batteries`, `doors`, `zone`, `push`, `bomb`, `laser`, `racing`, `coins`, `ice` and `meteors`. Each match can contain one to six rounds. Guests can create eleven practice rooms per minute. Multiplayer creation has a separate five-room counter. Both share the server's room capacity.

**Arcade fields** — Clients sample moving hazards and scoring pads from the round clock and selected rule. Only the server decides winners, collisions and coin transfers. The coin board sends a 12-bit occupancy mask in `coins`. Meteor warnings use a public `stormSeed` scoped to the round. Ice skating reuses the contact velocity in `push`. The player's `roundValue` tracks coins, ice control time in milliseconds or cleared race checkpoints (three per lap). Laser and meteor rounds rank survivors first, then time alive.

`command(payload, ack)`: discriminated Zod union. All commands include a UUID `id`. Commands: `create`, `join`, `ready`, `appearance`, `start`, `dash`, `emoji`, `rematch`, `leave`, `kick`. Create/join include a validated nickname and allowed skin. Join includes a six-character room code. Appearance selects a free preview skin without changing collision or room color. No command can write score, rule selection, position or ownership.

Acknowledgment: `{ ok, error?, code? }`. Results are deduplicated by `(playerId, commandId)` for two minutes. Clients retry acknowledgments up to three attempts with the **same** ID. Dash also includes `matchId`, `round` and `phase`; delayed commands from a previous stage are rejected. This is bounded retry/idempotency, not a promise of exactly-once network delivery.

`input({ x, y, seq, matchId, round })` sends starts, stops and dash aim immediately. The client samples held movement every 50 ms and refreshes unchanged directions at about 10 Hz with volatile packets. Idle controls send no heartbeat. Direction components must be finite in [-1, 1]. The server rejects stale match, round and sequence values. Input expires after 250 ms. Disconnecting clears held controls and pending prediction.

## Server events

Clients advertising `auth.compact: 1` accept `frame` during voting and play. This is an independent, replaceable snapshot. The shared codec packs public players into ordered arrays and encodes each tile as a cell index and time offset from the phase start. No previous frame is needed to decode it. Door hints are filtered per viewer before packing. Rooms with older clients keep shared `snapshot` broadcasts. Reliable updates for membership, phase changes, commands and resynchronization always use `snapshot`.

On return to the foreground the browser requests a fresh state. When connectivity returns after an offline event it reconnects using the signed guest session. A disconnected player's seat stays reserved for 20 seconds. Once the last human reservation expires the server releases the room, including any bots. Explicit departure by the last human with no outstanding reservations frees it immediately.

In a finished room, `finalists` captures each participant's ID, name, color, skin, bot flag and score at the finish. Use it for the podium and downloaded result card even if someone leaves or a new host takes over. The live `players` list continues to reflect membership. Older snapshots fall back to playing members.

`snapshot(Snapshot)`: up to 15 Hz during voting and gameplay, with a 1 Hz heartbeat during other phases and immediate updates for commands and transitions. Each complete state is per viewer, including `protocol`, `serverTime`, `code`, `matchId`, `round`, `phase`, `phaseStartedAt`, `endsAt`, public players, hazards, votes and round history. Does not expose session credentials, random seed or hidden door target fields. Only the viewer's current-stage clue is revealed; it becomes null when that player's three-second visibility window expires.

`notice({ message })`: session moved or host removed the guest. Error codes map to localized messages in the UI. Final results are backed by the server's recorded round events, including share-card minority wins.

Phase changes and vote/round/final outcomes are in every complete snapshot, so a missed transition packet is repaired by the next snapshot. Periodic updates are volatile. On reconnect the client sends the previous room code in handshake auth.resume. The signed session must still own a seat in that room. A RESUME_MISSED response triggers bounded retries during the reservation window. The client waits for a fresh snapshot before reporting the room online.

## Simulation and prediction

30 Hz fixed-step authoritative server. Shared movement integration and normalized input. Client predicts its own body, discards acknowledged inputs using `lastSeq`, replays outstanding samples, and interpolates remote bodies. A new phase clears pending movement prediction. Authoritative game outcomes never depend on animation completion or browser countdowns.

## HTTP operations

- `GET /health`: process liveness and protocol.
- `GET /ready`: database health and admission status.
- `POST /api/feedback`: authenticated, bounded report plus optional match UUID.
- `POST /api/skin`: owned-skin update for linked MongoDB accounts.
- `GET /auth/google` / `GET /auth/google/callback`: optional Google OIDC linking.
- `GET /api/admin`: bearer-protected metrics and room summaries.
- `POST /api/admin/drain`: `{ enabled: boolean }` pauses new rooms and matches.
- `POST /api/admin/close`: `{ code }` cancels a room's current match.

Rate limits are in-memory per process, suitable for the single-node release. Do not horizontally scale without replacing the limiter, session coordination, and authoritative room ownership/routing together.

## Repeating a local network check

Leave `LOAD_URL` unset to start an isolated server with temporary storage. Run `npm run test:load` with `LOAD_ROOMS=10`, `LOAD_PLAYERS=6`, `LOAD_GAME=push` and `LOAD_SECONDS=50` for the short Push Arena check. Set `LOAD_COMPACT=0` for a comparison with legacy snapshots. The default client requests compact frames and reports how many it received. Omit `LOAD_GAME` for the default playlist.

Use the playing gap percentiles for update cadence. The overall maximum gap includes the slower lobby and results heartbeats. The local load client and server share a process, so these measurements include client work and exclude real mobile network latency.
