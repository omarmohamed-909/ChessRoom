import express from 'express';
import helmet from 'helmet';
import { createServer } from 'node:http';
import { randomBytes, randomUUID, createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { parse, serialize } from 'cookie';
import { SignJWT, jwtVerify, createRemoteJWKSet } from 'jose';
import { Server, type Socket } from 'socket.io';
import { z } from 'zod';
import {
  CONFIG,
  GAMES,
  PROTOCOL,
  REWARDS,
  SKINS,
  commandSchema,
  flairSchema,
  compactFrame,
  inputSchema,
  makePlayer,
  snapshot,
  type Room,
  type Command,
  type Ack,
  type ClientEvents,
  type ServerEvents,
} from '../../../packages/shared/src/index.js';
import {
  addBotToRoom,
  createRoom,
  dash,
  restorePlayer,
  startMatch,
  step,
} from './engine.js';
import { Store, type StoreOptions } from './store.js';
import { ResultQueue } from './results.js';
import { configurationIssues } from './config.js';
import { broadcastSchedule } from './broadcast.js';
import { configureTournament, returnToLobby, returnTeamToLobby, withdraw } from './tournament.js';
import { assignSeat, chooseTeam, configureTeams, shuffleTeams, swapTeams } from './teams.js';

type Session = { id: string };
type Data = { playerId: string; room?: string };
type GameSocket = Socket<ClientEvents, ServerEvents, Record<string, never>, Data>;
const hash = (v: string) => createHash('sha256').update(v).digest('hex');
export async function makeServer(options: { store?: StoreOptions } = {}) {
  const production = process.env.NODE_ENV === 'production';
  const temporaryStore = process.env.VERCEL === '1' && options.store?.production === false &&
    options.store.uri === '' && options.store.dataDir?.startsWith('/tmp/');
  const issues = configurationIssues(process.env, production, temporaryStore);
  if (issues.length) throw new Error(`Invalid configuration: ${issues.join('; ')}`);
  const origin = new URL(process.env.WEB_ORIGIN || 'http://localhost:3000').origin;
  const apiOrigin = new URL(process.env.API_ORIGIN || 'http://localhost:4000').origin;
  const secret = new TextEncoder().encode(
    process.env.SESSION_SECRET || randomBytes(48).toString('hex'),
  );
  const cookieName = production ? '__Host-chaos_session' : 'chaos_session';
  const cookieOptions = {
    httpOnly: true,
    secure: production,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  };
  const invite = process.env.BETA_INVITE_CODE?.trim().toUpperCase();
  if (invite && !/^[A-Z0-9-]{12,64}$/.test(invite)) {
    throw new Error('BETA_INVITE_CODE must contain 12–64 letters, digits or hyphens');
  }
  const store = new Store(options.store);
  await store.init();
  const results = new ResultQueue(store, (result) => {
    const room = rooms.get(result.code);
    if (room?.matchId === result.matchId && room.phase === 'finished') {
      room.saved = store.mongo ? 'saved' : 'local';
      publish(room);
    }
  });
  try {
    await results.restore();
  } catch (error) {
    await store.close();
    throw error;
  }
  const canSave = () => store.healthy() && !results.blocked;
  const app = express(),
    http = createServer(app);
  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));
  app.use(helmet());
  app.use(express.json({ limit: '8kb' }));
  const limits = new Map<string, { n: number; until: number }>();
  function limited(key: string, max: number, ms: number) {
    const now = Date.now();
    let entry = limits.get(key);
    if (!entry || now > entry.until) {
      entry = { n: 0, until: now + ms };
      limits.set(key, entry);
    }
    return ++entry.n > max;
  }
  app.use((req, res, next) => {
    if (req.headers.origin && req.headers.origin !== origin) {
      res.status(403).json({ error: 'ORIGIN_DENIED' });
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    if (limited(`http:${req.ip}`, 180, 60000)) {
      res.status(429).json({ error: 'RATE_LIMITED' });
      return;
    }
    next();
  });
  const token = async (id: string, linked = false) =>
    new SignJWT({linked})
      .setSubject(id)
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('30d')
      .setIssuer('chaos-room')
      .sign(secret);
  async function session(cookies?: string): Promise<Session | null> {
    let id: string, linked: boolean;
    try {
      const value = parse(cookies || '')[cookieName];
      if (!value) return null;
      const { payload } = await jwtVerify(value, secret, {
        issuer: 'chaos-room',
        algorithms: ['HS256'],
      });
      if(!payload.sub) return null;
      id=payload.sub;
      linked=payload.linked===true;
    } catch {
      return null;
    }
    // A pre-link guest token must never grant access to a linked account.
    const profile=await store.user(id);
    if(profile?.mergedInto || Boolean(profile?.googleSub)!==linked) return null;
    return {id};
  }
  app.get('/health', (_, res) => res.json({ ok: true, protocol: PROTOCOL }));
  app.get('/ready', (_, res) => {
    const ok = canSave() && !draining;
    res.status(ok ? 200 : 503).json({ ok });
  });
  // Admission and player identity have separate lifetimes. Rotating the
  // invitation must never replace a returning player's session cookie.
  const passName = production ? '__Host-chaos_beta' : 'chaos_beta';
  const signPass = (nonce: string) =>
    createHmac('sha256', secret).update(`beta:${invite}:${nonce}`).digest('hex');
  function admitted(cookies?: string) {
    if (!invite) return true;
    const pass = parse(cookies || '')[passName];
    if (!pass || !/^[a-f0-9]{32}\.[a-f0-9]{64}$/.test(pass)) return false;
    return timingSafeEqual(Buffer.from(pass.slice(33)), Buffer.from(signPass(pass.slice(0, 32))));
  }
  app.use((req, res, next) => {
    if (admitted(req.headers.cookie) || /^\/api\/admin(?:\/|$)/.test(req.path)) return next();
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST' || req.path !== '/api/session' || typeof req.body?.inviteCode !== 'string') {
      res.status(403).json({ error: 'BETA_REQUIRED' });
      return;
    }
    if (limited(`invite:${req.ip}`, 10, 60000)) {
      res.status(429).json({ error: 'RATE_LIMITED' });
      return;
    }
    const submitted = req.body.inviteCode.trim().toUpperCase();
    if (!invite || !timingSafeEqual(Buffer.from(hash(submitted)), Buffer.from(hash(invite)))) {
      res.status(403).json({ error: 'INVALID_INVITE' });
      return;
    }
    const nonce = randomBytes(16).toString('hex');
    res.setHeader('Set-Cookie', serialize(passName, nonce + '.' + signPass(nonce), {
      ...cookieOptions, maxAge: 400 * 86400,
    }));
    res.sendStatus(204);
  });
  app.post('/api/session', async (req, res) => {
    let s = await session(req.headers.cookie);
    if (!s) {
      s = { id: randomUUID() };
      res.setHeader('Set-Cookie', serialize(cookieName, await token(s.id), cookieOptions));
    }
    const user = await store.user(s.id);
    res.json({
      id: s.id,
      user: user?.googleSub ? { name: user.name, skin: user.skin, flair: user.flair, owned: user.owned } : null,
      googleEnabled: !!(
        store.mongo &&
        process.env.GOOGLE_CLIENT_ID &&
        process.env.GOOGLE_CLIENT_SECRET
      ),
      storage: store.mongo ? 'mongo' : 'local',
    });
  });
  app.post('/api/feedback', async (req, res) => {
    const s = await session(req.headers.cookie);
    if (!s) {
      res.sendStatus(401);
      return;
    }
    if (limited(`feedback:${s.id}`, 3, 60000)) {
      res.sendStatus(429);
      return;
    }
    const v = z
      .object({
        message: z.string().trim().min(5).max(1000),
        matchId: z.string().uuid().optional(),
      })
      .safeParse(req.body);
    if (!v.success) {
      res.sendStatus(400);
      return;
    }
    await store.feedback(s.id, v.data.message, v.data.matchId);
    res.json({ ok: true });
  });
  app.get('/api/history', async (req, res) => {
    const s = await session(req.headers.cookie);
    if (!s) {
      res.sendStatus(401);
      return;
    }
    if (limited(`history:${s.id}`, 20, 60000)) {
      res.sendStatus(429);
      return;
    }
    try {
      res.setHeader('Cache-Control', 'no-store');
      const [history, leaderboard] = await Promise.all([
        store.history(s.id, 10, req.query.competition === '1'),
        req.query.leaderboard === '1' ? store.leaderboard(s.id) : Promise.resolve([]),
      ]);
      res.json({ ...history, leaderboard });
    } catch {
      res.status(503).json({ error: 'SERVICE_UNAVAILABLE' });
    }
  });
  app.post('/api/skin', async (req, res) => {
    const s = await session(req.headers.cookie),
      v = z.object({ skin: z.enum(SKINS), flair: flairSchema.optional() }).safeParse(req.body);
    if (!s) {
      res.sendStatus(401);
      return;
    }
    if (!v.success) {
      res.sendStatus(400);
      return;
    }
    try {
      const user = await store.skin(s.id, v.data.skin, v.data.flair);
      res.status(user ? 200 : 403).json({ ok: !!user });
    } catch {
      res.status(503).json({ error: 'SERVICE_UNAVAILABLE' });
    }
  });
  app.post('/api/logout', (_req, res) => {
    res.setHeader('Set-Cookie', [
      serialize(cookieName, '', { ...cookieOptions, maxAge: 0 }),
      serialize('chaos_oauth', '', { ...cookieOptions, maxAge: 0 }),
    ]);
    res.sendStatus(204);
  });
  // A callback may reach a different function instance. Bind the random
  // state to the guest and derive the PKCE verifier and nonce server-side.
  const oauthProof = (purpose:string,id:string,state:string) =>
    createHmac('sha256',secret).update(JSON.stringify([purpose,id,state])).digest('base64url');
  const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
  app.get('/auth/google', async (req, res) => {
    if (!store.mongo || !process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
      res.redirect(`${origin}/?auth=unavailable`);
      return;
    }
    const s = await session(req.headers.cookie);
    if (!s) {
      res.redirect(origin);
      return;
    }
    const state = randomBytes(24).toString('hex'),
      verifier = oauthProof('pkce',s.id,state),
      nonce = oauthProof('nonce',s.id,state);
    const proof = await new SignJWT({state}).setSubject(s.id).setIssuer('chaos-oauth')
      .setProtectedHeader({alg:'HS256'}).setIssuedAt().setExpirationTime('10m').sign(secret);
    res.setHeader('Set-Cookie', serialize('chaos_oauth', proof, { ...cookieOptions, maxAge: 600 }));
    res.setHeader('Cache-Control','no-store');
    const redirect = `${apiOrigin}/auth/google/callback`;
    const query = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      redirect_uri: redirect,
      response_type: 'code',
      prompt: 'select_account',
      scope: 'openid email profile',
      state,
      nonce,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    });
    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${query}`);
  });
  app.get('/auth/google/callback', async (req, res) => {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Set-Cookie',serialize('chaos_oauth','',{...cookieOptions,maxAge:0}));
    try {
      const state = req.query.state;
      const {payload:saved}=await jwtVerify(parse(req.headers.cookie||'').chaos_oauth || '',secret,{
        issuer:'chaos-oauth', algorithms:['HS256'],requiredClaims:['sub','exp']
      });
      const current = await session(req.headers.cookie);
      if (
        typeof state !== 'string' || saved.state !== state || !current ||
        current.id !== saved.sub || !store.mongo || !process.env.GOOGLE_CLIENT_ID ||
        !process.env.GOOGLE_CLIENT_SECRET
      )
        throw new Error('INVALID_STATE');
      if(req.query.error==='access_denied') return res.redirect(`${origin}/?auth=cancelled`);
      if(typeof req.query.code!=='string' || !req.query.code) throw new Error('INVALID_CODE');
      const response = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        signal: AbortSignal.timeout(12000),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: String(req.query.code || ''),
          client_id: process.env.GOOGLE_CLIENT_ID!,
          client_secret: process.env.GOOGLE_CLIENT_SECRET!,
          redirect_uri: `${apiOrigin}/auth/google/callback`,
          grant_type: 'authorization_code',
          code_verifier: oauthProof('pkce',current.id,state),
        }),
      });
      const body = (await response.json()) as { id_token?: string };
      if (!response.ok || !body.id_token) throw new Error('GOOGLE_ERROR');
      const { payload } = await jwtVerify(body.id_token, googleKeys, {
        issuer: ['https://accounts.google.com', 'accounts.google.com'],
        audience: process.env.GOOGLE_CLIENT_ID,
        algorithms: ['RS256'],
        requiredClaims: ['sub','exp','iat'],
      });
      if (payload.nonce !== oauthProof('nonce',current.id,state) || !payload.sub || payload.email_verified !== true)
        throw new Error('INVALID_ID');
      const user = await store.link(
        current.id,
        payload.sub,
        String(payload.email || ''),
        String(payload.name || 'Player'),
      );
      res.setHeader('Set-Cookie', [
        serialize(cookieName, await token(user.id,true), cookieOptions),
        serialize('chaos_oauth', '', { ...cookieOptions, maxAge: 0 }),
      ]);
      res.redirect(`${origin}/?auth=linked`);
    } catch {
      res.redirect(`${origin}/?auth=failed`);
    }
  });
  const io = new Server<ClientEvents, ServerEvents, Record<string, never>, Data>(http, {
    cors: { origin, credentials: true },
    maxHttpBufferSize: 4096,
    // Rooms restore from the signed session and publish a fresh snapshot on connect.
    // Replaying old positions after a network stall only delays the current frame.
    pingInterval: 8000,
    pingTimeout: 12000,
    // Two-player frames can now fit under 1 KiB. Keep compressing these while
    // leaving small acknowledgments and control messages alone.
    perMessageDeflate: { threshold: 512, zlibDeflateOptions: { level: 1 }, serverNoContextTakeover: true },
    allowRequest: (req, callback) =>
      callback(null, !req.headers.origin || req.headers.origin === origin),
  });
  const schedule = broadcastSchedule<Room>(CONFIG.snapshotRate);
  const rooms = new Map<string, Room>(),
    members = new Map<string, string>(),
    sockets = new Map<string, GameSocket>(),
    commands = new Map<string, { result: Ack; expires: number }>();
  // Diagnostic label only. No room, account or infrastructure identifiers.
  const testInstance = randomBytes(6).toString('hex');
  const metrics = {
    created: 0,
    started: 0,
    completed: 0,
    rematches: 0,
    cancelled: 0,
    resumeMisses: 0,
    resumed: 0,
    resyncs: 0,
    maxTickGapMs: 0,
    maxBroadcastGapMs: 0,
  };
  let draining = false;
  let shuttingDown = false;
  io.use(async (socket, next) => {
    if (!admitted(socket.request.headers.cookie)) return next(new Error('BETA_REQUIRED'));
    let s: Session | null;
    try {
      s = await session(socket.request.headers.cookie);
    } catch {
      return next(new Error('SERVICE_UNAVAILABLE'));
    }
    if (!s) {
      next(new Error('SESSION_REQUIRED'));
      return;
    }
    if (
      limited(
        `connect:${socket.handshake.address}`,
        Number(process.env.MAX_CONNECTIONS_PER_IP || 60),
        60000,
      )
    ) {
      next(new Error('RATE_LIMITED'));
      return;
    }
    // A successful transport handshake alone does not mean this instance owns the seat.
    const resume = socket.handshake.auth?.resume;
    if (resume && roomFor(s.id)?.code !== resume) {
      metrics.resumeMisses++;
      const error = new Error('RESUME_MISSED');
      if (socket.handshake.auth?.smokeTest === true)
        Object.assign(error, { data: { testInstance } });
      return next(error);
    }
    socket.data.playerId = s.id;
    next();
  });
  function roomFor(id: string) {
    const code = members.get(id);
    return code ? rooms.get(code) : undefined;
  }
  function releaseExpiredSeats(room: Room, now: number) {
    if (!['lobby', 'finished', 'cancelled'].includes(room.phase)) return;
    room.players = room.players.filter((p) => {
      if (p.bot || p.connected || p.disconnectedAt === null ||
          now - p.disconnectedAt < CONFIG.reconnectMs) return true;
      // A player who left this room may already have joined a different one.
      if (members.get(p.id) === room.code) members.delete(p.id);
      return false;
    });
  }
  function publish(room: Room, replaceable = false) {
    const now = Date.now();
    const live = replaceable && (room.phase === 'playing' || room.phase === 'vote');
    // Reuse one encoded packet unless the current game contains viewer-specific hints.
    if (room.game !== 'doors' || room.phase !== 'playing') {
      const channel = io.to(room.code);
      const state = snapshot(room, now);
      if (live && room.players.every(p =>
        p.bot || !p.connected || sockets.get(p.id)?.handshake.auth?.compact === 1
      )) channel.volatile.emit('frame', compactFrame(state));
      else (replaceable ? channel.volatile : channel).emit('snapshot', state);
      return;
    }
    for (const player of room.players) {
      if (!player.connected || player.bot || members.get(player.id) !== room.code) continue;
      const target = sockets.get(player.id);
      if (!target) continue;
      const state = snapshot(room, now, player.id);
      if (live && target.handshake.auth?.compact === 1)
        target.volatile.emit('frame', compactFrame(state));
      else (replaceable ? target.volatile : target).emit('snapshot', state);
    }
  }
  function removeRoom(room: Room) {
    schedule.remove(room);
    rooms.delete(room.code);
    for (const p of room.players) if (members.get(p.id) === room.code) members.delete(p.id);
  }
  function hasHumanSeat(room: Room, now: number) {
    return room.players.some(p => !p.bot && (p.connected ||
      (p.disconnectedAt !== null && now - p.disconnectedAt < CONFIG.reconnectMs)));
  }
  function leave(socket: GameSocket, explicit: boolean) {
    const room = roomFor(socket.data.playerId);
    if (!room) return;
    const p = room.players.find((p) => p.id === socket.data.playerId)!;
    p.connected = false;
    p.disconnectedAt = explicit ? Date.now() - CONFIG.reconnectMs : Date.now();
    p.input = { x: 0, y: 0, seq: p.lastSeq };
    p.dashUntil = 0;
    if (explicit && ['lobby', 'finished', 'cancelled'].includes(room.phase)) {
      room.players = room.players.filter((x) => x.id !== p.id);
      if (room.hostId === p.id) {
        const nextHost = room.players.find((x) => x.connected && !x.bot);
        if (nextHost) room.hostId = nextHost.id;
      }
    }
    if (explicit) {
      withdraw(room, p.id);
      p.eligible = false;
      p.alive = false;
      members.delete(p.id);
      socket.leave(room.code);
      socket.data.room = undefined;
      // An explicit exit frees capacity immediately. Keep disconnected players' reconnect window.
      if (!hasHumanSeat(room, Date.now())) {
        removeRoom(room);
        return;
      }
    }
    room.updatedAt = Date.now();
    publish(room);
  }
  function handle(socket: GameSocket, c: Command): Ack {
    const id = socket.data.playerId,
      now = Date.now();
    let room = roomFor(id);
    if (c.type === 'create' || c.type === 'join' || c.type === 'quickMatch') {
      const smoke = socket.handshake.auth?.smokeTest === true;
      if (smoke && c.type === 'quickMatch') throw new Error('INVALID_COMMAND');
      if (room && !(c.type === 'join' && room.code === c.code))
        throw new Error('ALREADY_IN_ROOM');
      const keepSeat = (p: Room['players'][number]) =>
        p.connected || p.disconnectedAt === null || now - p.disconnectedAt < CONFIG.reconnectMs;
      if (c.type === 'quickMatch') {
        if (draining) throw new Error('MAINTENANCE');
        if (!canSave()) throw new Error('SERVICE_UNAVAILABLE');
        if (limited(`quickMatch:${id}`, 10, 60000)) throw new Error('RATE_LIMITED');
        room = [...rooms.values()]
          .filter((candidate) =>
            candidate.publicRoom && candidate.phase === 'lobby' &&
            candidate.players.some((p) => p.connected && !p.bot) &&
            candidate.players.filter(keepSeat).length < CONFIG.maxPlayers,
          )
          .sort((a, b) =>
            b.players.filter((p) => p.connected && !p.bot).length -
            a.players.filter((p) => p.connected && !p.bot).length || a.createdAt - b.createdAt,
          )[0];
      } else if (c.type === 'join') {
        room = rooms.get(c.code);
        if (!room || Boolean(room.smokeTest) !== smoke) throw new Error('ROOM_NOT_FOUND');
      }
      if (!room) {
        if (draining) throw new Error('MAINTENANCE');
        if (!canSave()) throw new Error('SERVICE_UNAVAILABLE');
        if (rooms.size >= Number(process.env.MAX_ROOMS || 10)) throw new Error('SERVER_FULL');
        // Let one guest try the entire carousel without spending their multiplayer quota.
        const practice = c.type === 'create' && c.training;
        if (limited(`${practice ? 'practice' : 'create'}:${id}`, practice ? GAMES.length : 5, 60000))
          throw new Error('RATE_LIMITED');
        let code = '';
        do {
          code = Array.from(
            { length: 6 },
            () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomBytes(1)[0] % 32],
          ).join('');
        } while (rooms.has(code));
        room = createRoom(code, id, c.name, c.skin, now, c.type === 'create' && c.training);
        if (c.flair) room.players[0].flair = c.flair;
        if (smoke) room.smokeTest = true;
        if (c.type === 'create' && c.training && c.practiceGame) {
          room.playlist = [c.practiceGame];
          room.game = c.practiceGame;
        }
        if (c.type === 'quickMatch') room.publicRoom = true;
        rooms.set(code, room);
        schedule.add(room);
        metrics.created++;
      } else {
        if (room.training && room.hostId !== id) throw new Error('ROOM_FULL');
        let p = room.players.find((p) => p.id === id);
        if (room.tournament?.standings.length && (!p || members.get(id) !== room.code))
          throw new Error('TOURNAMENT_LOCKED');
        if (!p) {
          releaseExpiredSeats(room, now);
          if (room.players.length >= CONFIG.maxPlayers) throw new Error('ROOM_FULL');
          const color = Array.from({ length: 6 }, (_, i) => i).find(
            (n) => !room!.players.some((p) => p.color === n),
          )!;
          p = makePlayer(id, c.name, color, c.skin, now);
          assignSeat(room, p);
          p.playing = false;
          p.eligible = ['lobby', 'finished', 'cancelled'].includes(room.phase);
          room.players.push(p);
        } else {
          restorePlayer(room, p, now);
          p.name = c.name;
          p.skin = c.skin;
        }
        if (c.flair !== undefined) p.flair = c.flair || undefined;
      }
      members.set(id, room.code);
      socket.join(room.code);
      socket.data.room = room.code;
      room.updatedAt = now;
      publish(room);
      return { ok: true, code: room.code };
    }
    if (!room) throw new Error('ROOM_NOT_FOUND');
    const p = room.players.find((p) => p.id === id)!;
    if (c.type === 'chooseTeam') {
      if (limited(`team:${id}`, 6, 3000)) throw new Error('RATE_LIMITED');
      chooseTeam(room, p, c.team);
    }
    if (c.type === 'teams' || c.type === 'shuffleTeams' || c.type === 'swapTeams' || c.type === 'teamLobby') {
      if (room.hostId !== id) throw new Error('HOST_ONLY');
      if (c.type === 'teams') {
        releaseExpiredSeats(room, now);
        configureTeams(room, c.size);
      } else if (c.type === 'shuffleTeams') shuffleTeams(room);
      else if (c.type === 'swapTeams') swapTeams(room, c.playerId, c.otherId);
      else {
        if (c.matchId !== room.matchId) throw new Error('STALE_COMMAND');
        returnTeamToLobby(room);
        releaseExpiredSeats(room, now);
      }
    }
    if (c.type === 'tournament' || c.type === 'tournamentLobby') {
      if (room.hostId !== id) throw new Error('HOST_ONLY');
      if (c.type === 'tournament') configureTournament(room, c.total);
      else {
        if (c.matchId !== room.matchId) throw new Error('STALE_COMMAND');
        returnToLobby(room);
        releaseExpiredSeats(room, now);
      }
    }
    if (c.type === 'ready') {
      if (!['lobby', 'finished', 'cancelled'].includes(room.phase)) throw new Error('MATCH_ACTIVE');
      p.ready = c.ready;
    }
    if (c.type === 'appearance') {
      p.skin = c.skin;
      if (c.flair !== undefined) p.flair = c.flair || undefined;
    }
    if (c.type === 'requestRematch') {
      if (room.phase !== 'finished' || c.matchId !== room.matchId) throw new Error('STALE_COMMAND');
      if (room.tournament && (room.tournament.cancelled || room.tournament.completed === room.tournament.total))
        throw new Error('TOURNAMENT_OVER');
      if (room.tournament && !room.tournament.standings.some(row => row.id === id && !row.withdrawn))
        throw new Error('TOURNAMENT_LOCKED');
      if (room.hostId === id || room.training) throw new Error('INVALID_COMMAND');
      p.rematchRequested = c.requested;
    }
    if (c.type === 'start' || c.type === 'rematch') {
      if (room.hostId !== id) throw new Error('HOST_ONLY');
      if ((room.tournament || room.teamSize) && (c.type === 'start' ? room.phase !== 'lobby' : c.matchId !== room.matchId))
        throw new Error('STALE_COMMAND');
      if (draining) throw new Error('MAINTENANCE');
      if (!canSave()) throw new Error('SERVICE_UNAVAILABLE');
      if (c.type === 'rematch') {
        if (!['finished', 'cancelled'].includes(room.phase)) throw new Error('MATCH_ACTIVE');
        for (const x of room.players) x.ready = x.connected;
      }
      startMatch(room, now);
      metrics.started++;
      if (c.type === 'rematch') metrics.rematches++;
    }
    if (c.type === 'dash') {
      if (c.matchId !== room.matchId || c.round !== room.round || c.phase !== room.phase)
        throw new Error('STALE_COMMAND');
      dash(room, p, now);
    }
    if (c.type === 'emoji') {
      if (limited(`emoji:${id}`, 1, 2000)) throw new Error('RATE_LIMITED');
      p.emoji = c.emoji;
      p.emojiUntil = now + 2200;
    }
    if (c.type === 'lobbyChat') {
      if (room.phase !== 'lobby' || room.training) throw new Error('CHAT_UNAVAILABLE');
      if (limited(`lobbyChat:${id}`, 1, 1500)) throw new Error('RATE_LIMITED');
      room.lobbyChat = [
        ...(room.lobbyChat ?? []).slice(-11),
        { id: randomUUID(), name: p.name, message: c.message },
      ];
    }
    if (c.type === 'leave') {
      leave(socket, true);
      return { ok: true };
    }
    if (c.type === 'playlist') {
      if (room.hostId !== id) throw new Error('HOST_ONLY');
      if (room.phase !== 'lobby' || room.training) throw new Error('MATCH_ACTIVE');
      room.playlist = c.playlist;
    }
    if (c.type === 'addBot') {
      if (room.hostId !== id) throw new Error('HOST_ONLY');
      if (room.tournament) throw new Error('TOURNAMENT_HUMANS');
      if (room.phase !== 'lobby' || room.training) throw new Error('MATCH_ACTIVE');
      releaseExpiredSeats(room, now);
      addBotToRoom(room, now, c.lang, c.difficulty);
    }
    if (c.type === 'setBotDifficulty') {
      if (room.hostId !== id) throw new Error('HOST_ONLY');
      if (room.phase !== 'lobby' || room.training) throw new Error('MATCH_ACTIVE');
      const bot = room.players.find((p) => p.bot && p.id === c.playerId);
      if (!bot) throw new Error('PLAYER_NOT_FOUND');
      bot.botDifficulty = c.difficulty;
    }
    if (c.type === 'kick') {
      if (room.hostId !== id) throw new Error('HOST_ONLY');
      if (room.phase !== 'lobby' || c.playerId === id) throw new Error('CANNOT_KICK');
      const targetPlayer = room.players.find((player) => player.id === c.playerId);
      if (!targetPlayer || (!targetPlayer.bot && members.get(c.playerId) !== room.code))
        throw new Error('PLAYER_NOT_FOUND');
      if (targetPlayer.bot) {
        room.players = room.players.filter((x) => x.id !== c.playerId);
      } else {
        const target = sockets.get(c.playerId);
        if (target) {
          target.emit('notice', { message: 'REMOVED_BY_HOST' });
          leave(target, true);
        } else {
          room.players = room.players.filter((x) => x.id !== c.playerId);
          members.delete(c.playerId);
        }
      }
    }
    room.updatedAt = now;
    publish(room);
    return { ok: true };
  }
  io.on('connection', (socket) => {
    if (socket.handshake.auth?.smokeTest === true) socket.emit('testInstance', testInstance);
    const id = socket.data.playerId,
      previous = sockets.get(id);
    if (previous && previous.id !== socket.id) {
      previous.emit('notice', { message: 'SESSION_MOVED' });
      previous.disconnect(true);
    }
    sockets.set(id, socket);
    const room = roomFor(id);
    for (const code of socket.rooms)
      if (code !== socket.id && code !== room?.code) socket.leave(code);
    if (room) {
      const p = room.players.find((p) => p.id === id)!;
      if (socket.handshake.auth?.resume === room.code) metrics.resumed++;
      restorePlayer(room, p, Date.now());
      socket.join(room.code);
      socket.data.room = room.code;
      publish(room);
    }
    socket.on('command', async (raw, ack) => {
      if (typeof ack !== 'function') return;
      if (limited(`command:${id}`, 100, 1000)) {
        ack({ ok: false, error: 'RATE_LIMITED' });
        return;
      }
      const parsed = commandSchema.safeParse(raw);
      if (!parsed.success) {
        ack({ ok: false, error: 'INVALID_COMMAND' });
        return;
      }
      const c = parsed.data,
        key = `${id}:${c.id}`,
        cached = commands.get(key);
      if (cached) {
        ack(cached.result);
        return;
      }
      let result: Ack;
      try {
        if ('skin' in c && c.skin in REWARDS) {
          const currentRoom = roomFor(id);
          if (limited(`reward:${id}`, 15, 60000)) throw new Error('RATE_LIMITED');
          if (!await store.canEquip(id, c.skin)) throw new Error('SKIN_LOCKED');
          if (!socket.connected || roomFor(id) !== currentRoom) throw new Error('STALE_COMMAND');
          const replay = commands.get(key);
          if (replay) {
            ack(replay.result);
            return;
          }
        }
        result = handle(socket, c);
      } catch (e) {
        result = { ok: false, error: e instanceof Error ? e.message : 'COMMAND_FAILED' };
      }
      commands.set(key, { result, expires: Date.now() + 120000 });
      ack(result);
    });
    socket.on('resync', () => {
      const current = roomFor(id);
      if (!current || limited(`resync:${id}`, 1, 1000)) return;
      metrics.resyncs++;
      // This response is reliable, and only includes the requesting player's door hints.
      socket.emit('snapshot', snapshot(current, Date.now(), id));
    });
    socket.on('input', (raw) => {
      if (limited(`input:${id}`, 90, 1000)) return;
      const parsed = inputSchema.safeParse(raw);
      if (!parsed.success) return;
      const room = roomFor(id),
        data = parsed.data;
      if (!room || room.matchId !== data.matchId || room.round !== data.round) return;
      const p = room.players.find((p) => p.id === id)!;
      if (data.seq <= p.lastSeq) return;
      p.lastSeq = data.seq;
      p.input = { x: data.x, y: data.y, seq: data.seq };
      p.inputAt = Date.now();
    });
    socket.on('disconnect', () => {
      if (sockets.get(id)?.id !== socket.id) return;
      sockets.delete(id);
      leave(socket, false);
    });
  });
  let lastTick = Date.now();
  const interval = setInterval(() => {
    const now = Date.now();
    const dt = Math.min(0.05, Math.max(0, (now - lastTick) / 1000));
    if (rooms.size) metrics.maxTickGapMs = Math.max(metrics.maxTickGapMs, now - lastTick);
    lastTick = now;
    for (const room of rooms.values()) {
      // No human can resume this room. A bot must not keep its simulation alive.
      if (!hasHumanSeat(room, now)) {
        removeRoom(room);
        continue;
      }
      const before = room.phase;
      step(room, now, dt);
      if (before !== room.phase) publish(room);
      if (before !== 'finished' && room.phase === 'finished') {
        metrics.completed++;
        results.enqueue(snapshot(room, now));
      }
      if (before !== 'cancelled' && room.phase === 'cancelled') metrics.cancelled++;
    }
    results.flush(now);
  }, 1000 / CONFIG.tickRate);
  const broadcast = setInterval(() => {
    const { group, heartbeat, gapMs } = schedule.next();
    if (group.size) metrics.maxBroadcastGapMs = Math.max(metrics.maxBroadcastGapMs, gapMs);
    for (const room of group) {
      // Commands, phase changes and saves are reliable. Idle rooms need only a heartbeat.
      if (!heartbeat && room.phase !== 'playing' && room.phase !== 'vote') continue;
      if (room.players.some((p) => p.connected && !p.bot)) publish(room, true);
    }
  }, schedule.intervalMs);
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of limits) if (v.until < now) limits.delete(k);
    for (const [k, v] of commands) if (v.expires < now) commands.delete(k);
  }, 30000);
  const admin = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const key = process.env.ADMIN_TOKEN,
      value = req.headers.authorization?.replace(/^Bearer /, '');
    if (!key || !value || !timingSafeEqual(Buffer.from(hash(key)), Buffer.from(hash(value)))) {
      res.sendStatus(403);
      return;
    }
    next();
  };
  app.get('/api/admin', admin, (_, res) =>
    res.json({
      draining,
      metrics: { ...metrics, ...results.metrics },
      rooms: [...rooms.values()].map((r) => ({
        code: r.code,
        phase: r.phase,
        players: r.players.length,
        connected: r.players.filter((p) => p.connected).length,
      })),
      healthy: store.healthy(),
      pendingResults: results.size,
    }),
  );
  app.post('/api/admin/drain', admin, (req, res) => {
    if (typeof req.body?.enabled !== 'boolean') {
      res.sendStatus(400);
      return;
    }
    if (shuttingDown && !req.body.enabled) {
      res.status(409).json({ error: 'SHUTTING_DOWN' });
      return;
    }
    draining = req.body.enabled;
    res.json({ draining });
  });
  app.post('/api/admin/close', admin, (req, res) => {
    const room = rooms.get(req.body?.code);
    if (!room) {
      res.sendStatus(404);
      return;
    }
    room.phase = 'cancelled';
    room.reason = 'CLOSED_BY_ADMIN';
    publish(room);
    res.json({ ok: true });
  });
  app.use(
    (error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      console.error('Request failed', error instanceof Error ? error.name : 'error');
      res.status(500).json({ error: 'SERVER_ERROR' });
    },
  );
  return {
    app,
    http,
    io,
    rooms,
    store,
    async drain(timeoutMs = 240000) {
      draining = true;
      shuttingDown = true;
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        const active = [...rooms.values()].some(
          (room) =>
            hasHumanSeat(room, Date.now()) &&
            !['lobby', 'finished', 'cancelled'].includes(room.phase),
        );
        if (!active && results.size === 0) return true;
        await new Promise((resolve) =>
          setTimeout(resolve, Math.min(50, Math.max(1, deadline - Date.now()))),
        );
      }
      return false;
    },
    async close() {
      clearInterval(interval);
      clearInterval(broadcast);
      clearInterval(cleanup);
      await new Promise<void>((resolve) => io.close(() => resolve()));
      await results.settle();
      await store.close();
    },
  };
}
