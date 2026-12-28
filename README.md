# CHAOS ROOM · أوضة الفوضى

**[▶ Play the live demo · العب دلوقتي](https://chaos-room-omar-909.vercel.app/)** · No installation or account required.

[![Play CHAOS ROOM — three Bolt robots racing across the glowing Skyfall tiles on the Arabic home screen](docs/previews/skyfall-home-6c24970c.png)](https://chaos-room-omar-909.vercel.app/)

A browser party game for 2–6 players (free-for-all or 2v2/3v3 teams), plus solo practice with bots. Move to vote on the next rule. Players on the losing side earn one extra dash. Compete across falling tiles, battery collection, symbol doors, and a shrinking safe zone.

- **Playing solo?** Pick an arena card to practice one game, or choose **Try solo** (جرّب لوحدك) for the original four.
- **Bomb Rush (القنبلة الموقوتة)** starts with a random carrier. Tag another player to pass the bomb. The 5- or 8-second fuse keeps running through every pass. Each explosion eliminates the holder, then a new fuse starts among survivors until only one remains. Practice with three bots or play with 2–6 players. The carrier runs 20% faster. Separate after a tag and wait 550 ms before passing again.
  - Ticks accelerate toward the server's deadline. The final explosion plays back at half speed during the results countdown when enough recent positions are available. Fire, smoke and the airborne character are local visual effects. Lite mode limits the burst to nine sprites. Reduce motion skips the launch, burst and replay. Sound effects can be muted separately.
- **Push Arena (حلبة الدفع)** has its own practice card with a bot. Hosts can select it in the lobby or choose **All games (6)**. Aim your dash to knock rivals off the shrinking platform. Vote for stronger impacts or slippery movement. The last player inside wins, with a 30-second time limit.
  - KO totals track opponents you knocked out. They don't change survival points. A decisive hit gets a short slow-motion replay during the results countdown when enough recent positions are available.
  - **Impact vibration** gives one short tap on supported touch devices. **Reduce motion** skips replays, falls and vibration. Lite mode skips the Effekseer atlas while keeping the basic fall.
- **Playing with friends?** Choose **Create a room** (افتح أوضة), share the invite link and have everyone mark themselves ready. The host starts the match.
- **Want a bot opponent?** In the lobby, choose Easy (default), Medium or Hard, then select **Add bot** (ضيف بوت). The host can change each bot's level under its name before starting.

Select **EN** in the header for English. Live rooms are temporary. Completed matches are stored in MongoDB. Keep your guest cookie to access your history.

## Inside the arenas

| Skyfall · البلاط بيقع | Shrinking Safe Zone · المنطقة الآمنة |
| :---: | :---: |
| ![Skyfall's blue reactor floor with marked tiles](docs/previews/tile-arena.png) | ![The safe boundary shrinking in Moon Garden](docs/previews/zone-arena.png) |
| **Battery Bandits · خطف البطاريات** | **Fake Door · الباب المزيف** |
| ![Three players collecting batteries in Volt Foundry](docs/previews/battery-arena.png) | ![Three symbol gates in Solar Vault](docs/previews/door-arena.png) |

### Champions podium · أبطال الفوضى

![Three Bolt characters celebrating a shared first place on the 3D podium](docs/previews/match-results.png)

## Run locally

Requires Node.js 22.18+ and npm. From the repository root:

```powershell
npm ci
npm run dev
```

Open **http://localhost:3000**. The game server listens on **http://localhost:4000**. Create a room, then open its invite in a separate browser profile/private window to join as another guest. Tabs in the same profile share one identity; opening a second tab transfers that guest's connection.

### Run with real local MongoDB (Beta 0.2)

If `mongod` is installed and available on PATH:

```powershell
npm run dev:db
```

This starts a project-owned database bound to `127.0.0.1:27018` and then starts both apps. It never opens an installed system database or changes a MongoDB Windows service. Data lives in the ignored `.local-data/mongo-dev` directory. A random development session secret is stored locally so guest cookies remain valid between runs. Live game rooms still live in process memory and are not restored after restart. Stop with Ctrl+C. Set `MONGODB_BINARY` to your `mongod` executable or `DEV_MONGO_PORT` to an unused local port if needed.

Use the normal `npm run dev` command when you want the original file-storage fallback instead.

No credentials are needed for local play. Development results are written to `apps/server/.local-data/matches.ndjson`, and issue reports to `feedback.ndjson`. The standalone production server requires MongoDB, HTTPS origins and session and admin secrets. The Vercel demo uses MongoDB Atlas with `REQUIRE_PERSISTENT_STORE=1` to prevent a fallback to temporary files. Guest sessions survive a development server restart only when you configure a stable `SESSION_SECRET`.

To configure services, copy each app's `.env.example` to `.env` (server) or `.env.local` (web), fill the values, and restart. Keep secrets out of source control. `NEXT_PUBLIC_SERVER_URL` is a **build-time public** setting, never a secret.

## What works

- Arabic/English home, nickname entry, private room invite, lobby, readiness, host controls, 2–6 players, and solo practice.
- **Teams** (نظام اللعب) in private rooms supports all eleven games. Pick 2v2 or 3v3, choose a side, or shuffle. Hosts can tap two names to swap seats. Fill the remaining seats with friends or bots. Friends Cups require human players.
- **Quick match** (ماتش سريع) joins an open public lobby or creates one if none is available. Use **Quick chat** in the lobby to send preset messages and emoji.
- **Your stats** (إحصائياتك) shows match history and the server leaderboard. Only completed matches with at least two human players and no bots count toward the leaderboard. Solo practice is excluded.
- Three.js arenas from voting through reveal and play, on-demand Phaser Canvas fallback, eight-direction movement, keyboard and multitouch controls, local prediction, reconciliation, and remote interpolation.
- Eight-second positional voting, neutral abstention zone, seeded tie resolution, a normal dash and one minority bonus.
- Falling tiles, battery pickup/deposit/traps, three-stage symbol doors, and a shrinking safe zone, followed by competition-rank scoring and rematch.
- Push Arena runs Jolt Physics on the server at 30 ticks per second. Clients predict steering and receive knockback in the regular 15 Hz room updates. The mobile renderer draws the platform procedurally, with a Canvas fallback.
- Signed HttpOnly guest sessions, duplicate-command protection, reconnect snapshots, 20-second reservation, host transfer, mid-match waiting, and room capacity limits.
- Cosmetics preview, persistent local preferences, sound, optional music, reduced motion, emoji mute, factual SVG result cards, and issue reports.
- Guest play is available immediately. Optional Google sign-in from Account merges guest matches and unlocks. Each match counts once, with the original Google result taking priority. Signing out starts a new guest session. Configure the production server with Google web credentials and register the exact callback URL `https://chaos-room-omar-909.vercel.app/auth/google/callback`.
- Admin page at `/admin`, authenticated server metrics, match admission pause and room cancellation.

Six characters are free from the start. Achievements unlock additional cosmetics. All characters share the same hitbox. Purchases, payments and in-game currency are disabled.

## Commands

```powershell
npm run typecheck
npm test
npm run test:mongo
npm run build
npm run test:e2e
npm run test:load
```

The web production build uses Webpack because Turbopack's CSS worker failed in the initial Windows environment. Development uses Turbopack. The lockfile pins the resolved dependencies; use `npm ci` for repeatable installs.

Run typecheck and build sequentially: Next.js regenerates files under `.next/types` during a build.

`test:mongo` starts an isolated temporary MongoDB process, verifies real persistence, concurrent writes, account linking races, restart/session continuity and outage recovery, then removes only its own test directory. It requires `mongod` (or `MONGODB_BINARY`). CI uses its isolated MongoDB service through `MONGO_TEST_ORIGIN`; only loopback origins without a database name are accepted, and a unique disposable test database is created. These tests do not contact Google or claim to validate real Google consent or credentials.

Before production provisioning, run `npm run check:deploy`. It checks server `.env`, web `.env.local`, or supplied environment variables, reports missing/invalid keys without printing secret values, and exits with a nonzero status when configuration is incomplete. It checks configuration format; provider access and same-site domain setup still require staging verification.

Playwright uses two separate browser contexts to finish a complete match, verify persisted results, download a share card, and rematch. A second test checks mobile sizing, language persistence, settings, and the unconfigured-account state. Install its browser once with `npx playwright install chromium` if needed. Failure traces/screenshots are saved in `test-results/`.

Load testing starts an isolated local server unless `LOAD_URL` is supplied. Defaults: 10 rooms × 6 clients for 60 seconds. It reports connected clients, snapshots, command acknowledgment p95, event-loop p95, and process memory. To run the release endurance scenario in PowerShell:

```powershell
$env:LOAD_SECONDS='3600'
npm run test:load
```

For 20 rooms / 120 clients, also set `LOAD_ROOMS=20`; adjust per-IP connection limits on isolated staging if simulating all players from one machine. A local load test does not measure real mobile rendering or internet latency.

## Architecture

- `apps/web`: Next.js, React, Tailwind, Three.js, Phaser, Socket.IO client. Rendering is separate from game decisions.
- `apps/server`: Express, Socket.IO, authoritative 30 Hz simulation / 15 Hz snapshots, Mongoose persistence and Google OIDC.
- `packages/shared`: protocol, Zod validation, maps, movement, voting and scoring helpers shared by both apps.

See [game rules](docs/GAME_DESIGN.md), [network contract](docs/PROTOCOL.md), [deployment and operations](docs/OPERATIONS.md), [release gates](docs/RELEASE.md), and [asset provenance](docs/ASSETS.md).

## Demo and release status

The public Vercel demo is for short playtests. Each server instance keeps its own rooms in memory, so a reconnect can lose the current match. For a production release, verify durable storage and account linking, run the hour-long load test, test real Android and iOS devices on different networks, and complete the [release checklist](docs/RELEASE.md).
