# Deployment and operations

## Closed beta invitations

The public demo stays open while `BETA_INVITE_CODE` is unset or empty. For a private session, set this server-side secret in the target environment, keep `SESSION_SECRET` stable and redeploy both web and server. Use a fresh random code of 12–64 ASCII letters, digits or hyphens, for example the output of `node -p "require('node:crypto').randomBytes(12).toString('hex')"`. Never commit it, put it in a link or expose it through a public environment variable. Only the presence of the setting is compiled into the UI.

Share the invite separately from the room link. A signed HttpOnly cookie remembers access per browser profile until the code changes, site data is cleared or the cookie expires (up to 400 days). Guest identity and history use a different cookie. Between sessions, wait for active games to finish, replace the code with a never-used value and redeploy. Reusing a previous code would revalidate old passes. Check that an old browser must enter the new code and retains the same stats. Any alternate public deployment or preview with access to production data must have equivalent protection or be disabled before a private launch.

On a locked server the normal session request returns 403 until a successful JSON POST to `/api/session` with an `inviteCode` field. Keep the returned cookie and retry the normal session request. The public smoke tests below expect the gate to be off.

## Closed beta connection check

For a local rehearsal with real storage, run `npm run test:beta -- --parallel --full-rematch --require-mongo` without `--live`. This creates an isolated local MongoDB fixture and two rooms. The report separates in-play arrival p95 and maximum gaps from the maximum server timestamp delta and the overall heartbeat gap. Server timestamp deltas reflect delivered frames, so dropped frames also affect them. Compare against server tick and broadcast timing before diagnosing a stall.

Deploy the matching server before running automated matches. The smoke and load clients request private test rooms and check the server flag before starting. Results still persist for per-player history verification. They are excluded from the leaderboard and achievement rewards. Older results remain unchanged. A random per-process tag in the smoke output helps compare connections without logging identities or room codes.

For a longer check run `npm run test:beta -- --parallel --full-rematch`. Each room finishes two matches, disconnecting a guest during the first and the host during the second. It verifies the host seat and both unique scores in each player's history. For a deliberate production check, add `--live --require-mongo`. This creates four sessions and up to four saved results. A live `RESUME_MISSED` is reported and retried only within the original 20-second window. Unexpected disconnects fail the check. The largest snapshot gap includes idle phases with one-second heartbeats.

Run `npm run test:beta -- --parallel` on Node 22.18+ for two isolated rooms on a temporary local server. Omit `--parallel` for one room. Add `--four` or `--six` for four or six guests per room. The default is two. Each room reports its own connection failures. On a phase timeout, compare the last game and phase reported by each guest. Unplanned snapshot gaps over five seconds fail the check even when the scores match. Retest without concurrent load on the client machine before attributing the delay to a server.

Only use `npm run test:beta -- --live --parallel` against the current Vercel trial when intentionally creating four real guest sessions and two match results. This is a manual test, outside CI. The live target and WebSocket route are pinned in `scripts/beta-smoke.ts`.

Each room waits ten seconds in the lobby, starts a four-game match, disconnects one guest for five seconds, checks both clients returned to the same match, compares round records and scores, checks each guest's history for exactly one result and starts a rematch before leaving. A pass with `storage: local` only verifies immediate reads. It cannot demonstrate durability across redeploys or function instances.

The Vercel trial uses temporary files when no database is configured. For the closed beta, configure a dedicated free database in server-side `MONGODB_URI`, a stable `SESSION_SECRET` and `REQUIRE_PERSISTENT_STORE=1` together. The last setting prevents startup without a database. This does not migrate old temporary files or share active rooms across instances. Verify with `npm run test:beta -- --live --parallel --require-mongo --history-only` (one tiles round, three reads per guest, no reconnect), then repeat without `--history-only` for the complete flow. Run only before distributing invitations with test sessions permitted by the deployment.

Before inviting friends, repeat with a computer on Wi-Fi and Android Chrome on mobile data. Start from a private room link, wait in the lobby and check both names. Disconnect mobile data briefly and restore it within 20 seconds. Compare the four rounds and final scores on both screens, start a rematch and keep playing past five minutes total. Record build, devices, networks, elapsed time, disconnects and whether history survives a new session. Exclude synthetic runs from the 30-match streak.

Keep the web app on Vercel. Verify Hobby status and remaining quota before each test window. Pause invitations near the free limits. If repeated room failures persist after application fixes, evaluate moving only the game server. Verify zero billing exposure, session cookies, reconnects and persistence before switching. Never provision a paid fallback automatically.

## Prerequisites

The current demo runs on Vercel with MongoDB. If a separate server becomes necessary, use one long-running Node 22 service for the game server. The supplied `render.yaml` describes one free Frankfurt instance with manual deployments. [Render Free](https://render.com/docs/free) can sleep after 15 idle minutes. Verify account access and current plan pricing before provisioning.

Assign **same-site HTTPS custom domains**, for example `play.example.com` and `api.example.com`. A `vercel.app` frontend paired directly with `onrender.com` is cross-site and will not reliably carry the Lax guest cookie; do not release that pairing. For a temporary all-in-one deployment, put both services behind a same-origin reverse proxy.

## Game server

At repository root: `npm ci && npm run build -w @chaos/server`.

Start: `npm run start -w @chaos/server`.

Required production environment:

- `NODE_ENV=production`
- `SESSION_SECRET`: unique random 32+ character secret, stored in host secrets.
- `MONGODB_URI`: restricted database credential, stored in host secrets.
- `WEB_ORIGIN=https://play.example.com`
- `API_ORIGIN=https://api.example.com`
- `ADMIN_TOKEN`: separate random secret for operations.
- `MAX_ROOMS=10`
- `PORT`: assigned by hosting.

Set `TRUST_PROXY` only after confirming the number of trusted proxy hops; incorrect trust lets clients evade IP limits. Allow required database network access using the provider's networking controls. Keep the server and database close together. MongoDB creates unique indexes for match and account IDs; allow initial index creation before admission.

## Web on Vercel

Import the same monorepo. Root directory `apps/web`, framework Next.js, install from the workspace root with `npm ci`, build `npm run build` in the web workspace. Set `NEXT_PUBLIC_SERVER_URL=https://api.example.com` **before building**. Keep the lockfile and shared package in the deployment's accessible workspace. Rebuild when changing the public server URL. The web has no database or OAuth secrets.

## Google linking

Create a web OAuth client in your Google project. Redirect URI: `https://api.example.com/auth/google/callback`. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on the game server only. Google login remains visibly unavailable until both keys and MongoDB are configured. Exercise success, declined consent, expired state, incorrect nonce and existing-account linking in staging. All current preview skins are free; paid entitlement merging must be designed before paid sales are enabled.

## Release and rollback

1. Build, typecheck, test, and run staging/browser checks.
2. Pause admission with `/admin` and allow existing matches to finish. Readiness returns 503 while draining. The Render liveness check now uses `/health`, so admission pause or a database outage does not itself trigger a process restart.
3. Deploy during a maintenance window. Version 1 stores live matches in memory, so process replacement cancels any remaining matches; zero-downtime HTTP deployment does not preserve game rooms.
4. Check `/health`, database health and a two-device match. Resume admission.
5. Watch completion rate, persistence errors, connections and event-loop delay. Roll back the exact source revision and compatible lockfile when necessary.

On SIGTERM/SIGINT, the server stops admitting rooms/matches and waits up to `SHUTDOWN_GRACE_MS` (default 240000 ms) for active games and pending saves, then closes sockets and its database connection. The Render Blueprint allows 300 seconds for shutdown. An operator cannot resume admission once process shutdown has started. Planned operator drain is still useful: reconnecting to a replacement process cannot recover an old in-memory room. See [Render shutdown configuration](https://render.com/docs/blueprint-spec).

Live rooms do not migrate between processes. Final snapshots enter a private journal under `DATA_DIR/pending-results` before the first database attempt. Give each standalone server its own persistent writable volume, restricted to the service account. The directory contains player data. Keep its path and the database target stable across restarts. Changing Mongo hosts or database name selects a different queue. Inspect the old queue before changing targets.

Only a successful database acknowledgement marks a result `saved`. Retry delays grow from one to thirty seconds. During a failed save, readiness and new match admission pause while existing games continue. On startup, complete journal entries replay using the original unique match ID. A confirmed record can safely replay after an interrupted cleanup. Incomplete temporary files remain for inspection. A corrupt final file stops startup, so preserve it and reconcile against MongoDB before repair.

The trial uses temporary storage under `/tmp/chaos`. A replacement instance can lose this directory. A crash before staging completes or a simultaneous disk and database outage can still lose an unconfirmed result. Monitor `pendingResults`, `metrics.persistenceErrors`, `metrics.recovered` and `metrics.journalErrors` on the authenticated admin endpoint. Check `metrics.resyncs`, `metrics.resumed`, `metrics.resumeMisses`, `metrics.maxTickGapMs` and `metrics.maxBroadcastGapMs` for process-level connection diagnostics.

## Monitoring and recovery

`/admin` accepts the bearer token into tab memory only. It exposes created/started/completed/rematched/cancelled totals, persistence failures and room counts. Never paste the token into a shared screenshot or link.

Enable external uptime checks and database backup/restore on the selected providers. Collect structured process logs without JWTs, cookies or OAuth tokens. In MongoDB outages, monitor pending result saves and stop admission if failures persist. A database failure must never be represented as a successful saved result. Restart after recovery only once the risks to in-memory matches and pending saves are understood.

Room creation and match start are automatically rejected while the database connection is unhealthy; existing gameplay continues. Each Store owns its own Mongoose connection, so closing a test, worker or app instance cannot disconnect another instance. Run `npm run check:deploy` to validate required secrets, HTTPS origins, limits, paired optional Google keys and the web build's API URL without printing secret values.

MongoDB backup schedule, retention, support contact, alert destination and log collection need actual provider/account configuration before public launch. These are documented release tasks, not services silently simulated by the app.
