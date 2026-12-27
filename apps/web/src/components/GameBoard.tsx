'use client';
import { trailColors } from './characters';
import { TeamMark, teamColors } from './screens/TeamMark';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  BATTERY_TRAPS,
  batteryDock,
  COLORS,
  CONFIG,
  confineBomb,
  type GameKind,
  REWARDS,
  isHelmet,
  trailFor,
  type RewardSkin,
  safeZone,
  ZONE_GRACE,
  SYMBOLS,
  advancePosition,
  normalize,
  pushDrive,
  skate,
  isArcade,
  pushRadius,
  trapPhase,
  voteZone,
  type Snapshot,
} from '@chaos/shared';
import { beginStick, steerStick } from '../lib/thumbstick';
import { applyCorrection, heldSeconds, reconcileMotion } from '../lib/motion';
import type { GameSocket } from '../lib/client';
import { arenaPalette, paintArena } from './arenaScenery';
import { drawArcadeCanvas } from './arcadeCanvas';
import { playSfx, tone } from '../lib/audio';
import { words, type Lang } from '../lib/i18n';
import { Bomb, Zap, ChevronUp } from 'lucide-react';
import arenaStyles from './arena3d.module.css';
import { FALL_MS, playbackAt, pushFall, type RoundClip } from './pushPlayback';
import { blastFlight, fuseTicker, PLUME_MS, samplePlume } from './bombEffects';
import { mobileFramePacer, type Graphics } from './renderQuality';
export { tone };
export type Settings = { sound: boolean; crowd: boolean; music: boolean; motion: boolean; haptics: boolean; mute: boolean; graphics: Graphics; meter: boolean };
type Props = {
  clip: RoundClip | null;
  state: Snapshot;
  playerId: string;
  socket: GameSocket | null;
  lang: Lang;
  settings: Settings;
  onDash: () => Promise<boolean>;
};
const X = 96,
  Y = 44,
  T = 64;
export default function GameBoard(props: Props) {
  const mount = useRef<HTMLDivElement>(null),
    meter = useRef<HTMLSpanElement>(null),
    drawn = useRef(0),
    arenaMount = useRef<HTMLDivElement>(null),
    playerLabels = useRef(new Map<string, HTMLSpanElement>()),
    localLabel = useRef<HTMLSpanElement>(null),
    current = useRef(props),
    control = useRef({ x: 0, y: 0 }),
    sendDirection = useRef<(reliable?: boolean) => { x: number; y: number } | undefined>(
      () => undefined,
    ),
    dashSignal = useRef(0),
    stick = useRef<{
      id: number;
      axis: ReturnType<typeof beginStick>;
      minX: number;
      maxX: number;
      verticalRoom: number;
    } | null>(null),
    knob = useRef<HTMLSpanElement>(null),
    lastTurn = useRef(0),
    dashAim = useRef({ x: 0, y: 0 }),
    lastDash = useRef(-Infinity),
    [pendingDash, setPendingDash] = useState<{phase: number; at: number} | null>(null),
    [ready, setReady] = useState(false);
  current.current = props;
  const t = words[props.lang],
    me = props.state.players.find((p) => p.id === props.playerId);
  const lastImpact = useRef(-Infinity);
  const hitAt = me?.push?.hitAt;
  // Read only live packets, never replay frames. A burst of contacts feels like one tap.
  useEffect(() => {
    if (!hitAt || hitAt - lastImpact.current < 180 || props.state.serverTime - hitAt > 250) return;
    lastImpact.current = hitAt;
    if (document.hidden) return;
    if (props.settings.sound) playSfx(props.state.game === 'bomb' ? 'pickup' : 'tileCrack');
    if (props.settings.haptics && !props.settings.motion &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches && navigator.maxTouchPoints > 0) {
      try { navigator.vibrate?.(18); } catch { /* Device policy may deny haptics. */ }
    }
  }, [hitAt, props.state.serverTime, props.state.game, props.settings]);
  const blastAt = props.state.bomb?.blastAt;
  const heardBlast = useRef(0);
  useEffect(() => {
    if (!blastAt || heardBlast.current === blastAt) return;
    heardBlast.current = blastAt;
    if (!document.hidden && props.settings.sound && props.state.serverTime - blastAt < 350)
      playSfx('bombBlast');
  }, [blastAt, props.settings.sound, props.state.serverTime]);
  async function triggerDash() {
    const p = current.current,
      me = p.state.players.find((x) => x.id === p.playerId);
    if (!p.socket?.connected || !me || !me.alive || !['vote', 'playing'].includes(p.state.phase))
      return;
    if (p.state.serverTime < me.dashReadyAt && me.bonus === 0) return;
    const now = performance.now();
    if (now - lastDash.current < CONFIG.dashMs || p.state.serverTime < me.dashUntil) return;
    // Flush the current thumb direction ahead of the dash, even between simulation ticks.
    const aim = sendDirection.current(true);
    if (!aim) return;
    lastDash.current = now;
    const pending = { phase: p.state.phaseStartedAt, at: p.state.serverTime };
    if (!me.bonus) setPendingDash(pending);
    dashAim.current = aim;
    dashSignal.current++;
    const confirmation = p.onDash();
    if (p.settings.sound) playSfx('dash');
    if (!(await confirmation)) {
      setPendingDash((value) => value === pending ? null : value);
      if (lastDash.current === now) lastDash.current = -Infinity;
    }
  }
  const dashAction = useRef(triggerDash);
  dashAction.current = triggerDash;
  const measuring = props.settings.meter && ['vote', 'playing'].includes(props.state.phase);
  const resetInput = useRef<() => void>(() => {});
  useEffect(() => {
    const socket = props.socket;
    const disconnect = () => resetInput.current();
    socket?.on('disconnect', disconnect);
    return () => { socket?.off('disconnect', disconnect); };
  }, [props.socket]);
  useEffect(() => {
    if (!measuring) return;
    const socket = props.socket;
    let start = performance.now(), frames = drawn.current, last = start, longest = 0;
    const reset = () => {
      start = last = performance.now();
      frames = drawn.current;
      longest = 0;
      if (meter.current) meter.current.textContent = '';
    };
    const snapshot = () => {
      const now = performance.now();
      longest = Math.max(longest, now - last);
      last = now;
    };
    // Count render submissions only. A skipped animation callback is not a frame.
    const timer = window.setInterval(() => {
      const now = performance.now();
      if (!meter.current || document.hidden || now <= start) return;
      const fps = Math.round(((drawn.current - frames) * 1000) / (now - start));
      meter.current.textContent = `${fps} FPS · Δ ${Math.round(Math.max(longest, now - last))} ms`;
      start = now;
      frames = drawn.current;
      longest = 0;
    }, 1000);
    document.addEventListener('visibilitychange', reset);
    socket?.on('snapshot', snapshot);
    socket?.on('frame', snapshot);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', reset);
      socket?.off('snapshot', snapshot);
      socket?.off('frame', snapshot);
    };
  }, [measuring, props.socket, props.state.phase]);
  useEffect(() => {
    const submitted = () => { drawn.current++; };
    let disposed = false,
      game: import('phaser').Game | undefined;
    const abort = new AbortController();
    let frameId = 0,
      fallbackStarted = false,
      shown = false;
    let online: Awaited<ReturnType<typeof import('./onlineArena').onlineArena>>;
    let loading = false;
    const fallback = (error: unknown) => {
      if (disposed || fallbackStarted) return;
      fallbackStarted = true;
      abort.abort();
      online = undefined;
      setReady(false);
      void startFallback();
      if (!disposed) console.warn('Arena switched to 2D', error);
    };
    function prepareArena() {
      if (loading || !arenaMount.current) return;
      loading = true;
      const host = arenaMount.current;
      import('./onlineArena')
        .then((module) => module.onlineArena(host, abort.signal, fallback, submitted))
        .then((view) => {
          if (!disposed) online = view;
        })
        .catch(fallback);
    }
    const keys = new Set<string>();
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const keydown = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest('input,textarea,select'))) return;
      if (e.code === 'Space' && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code))
        e.preventDefault();
      keys.add(e.code);
      if (!e.repeat && /^(Arrow|Key[WASD])/.test(e.code)) sendDirection.current(true);
      if (e.code === 'Space' && !e.repeat) void dashAction.current();
    };
    const keyup = (e: KeyboardEvent) => {
        if (keys.delete(e.code) && /^(Arrow|Key[WASD])/.test(e.code)) sendDirection.current(true);
      },
      blur = () => {
        keys.clear();
        stick.current = null;
        control.current = { x: 0, y: 0 };
        resetKnob();
        sendDirection.current(true);
      };
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', blur);
    // Prevent held keys or a captured thumb from moving the player behind a dialog.
    const resetOnDialog = (event: FocusEvent) => {
      if (event.target instanceof Element && event.target.closest('dialog[open]')) blur();
    };
    document.addEventListener('focusin', resetOnDialog);
    const orientation = window.matchMedia('(orientation: landscape)');
    orientation.addEventListener('change', blur);
    document.addEventListener('visibilitychange', blur);
    class InputLoop {
      seq = 0;
      lastSent = -Infinity;
      lastX = 0;
      lastY = 0;
      wasMoving = false;
      seen = 0;
      phase = '';
      dashSeen = 0;
      localDash = 0;
      lastWarning = 0;
      lastVoteZone: 0 | 1 | null = null;
      dashDirection = { x: 0, y: 1 };
      glide = { x: 0, y: 0 };
      lastHit = 0;
      replayEnd = -1;
      replayStart = 0;
      nextTick = fuseTicker();
      boosting = false;
      predicted = { x: 6, y: 4 };
      correction = { x: 0, y: 0 };
      pending: { at: number; seq: number; x: number; y: number }[] = [];
      positions = new Map<string, { x: number; y: number }>();
      receivedAt = Date.now();
      direction(p: Snapshot['players'][number]) {
        const { state, socket } = current.current;
        const active =
          (state.phase === 'vote' || state.phase === 'playing') &&
          p.alive &&
          p.playing &&
          p.eligible &&
          p.finishedAt === null &&
          !(state.game === 'racing' && state.serverTime < p.trapUntil) &&
          !!socket?.connected;
        const dir = active
          ? normalize(
              control.current.x +
                (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
                (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0),
              control.current.y +
                (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) -
                (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0),
            )
          : { x: 0, y: 0 };
        return { active, dir };
      }
      send(reliable = false) {
        const { state, playerId, socket } = current.current;
        const p = state.players.find((player) => player.id === playerId);
        if (!p || !socket?.connected) return;
        const { active, dir } = this.direction(p);
        if (!active) return;
        const now = performance.now();
        const moving = !!(dir.x || dir.y);
        // A held direction needs refreshing before inputTtl. A reliable stop does not.
        if (!reliable && !moving && !this.wasMoving) return;
        // Refresh unchanged holds around 10 Hz. Two refreshes fit inside the
        // server TTL. Turns, starts, stops and dash aim remain immediate.
        const unchanged = this.lastX === dir.x && this.lastY === dir.y;
        if (!reliable && moving && this.wasMoving && now - this.lastSent < (unchanged ? 90 : 16)) return;
        const transition = moving !== this.wasMoving;
        this.wasMoving = moving;
        this.lastSent = now;
        this.lastX = dir.x;
        this.lastY = dir.y;
        this.seq = Math.max(this.seq, p.lastSeq) + 1;
        const channel = reliable || transition ? socket : socket.volatile;
        channel.emit('input', {
          ...dir,
          seq: this.seq,
          matchId: state.matchId,
          round: state.round,
        });
        this.pending.push({ ...dir, seq: this.seq, at: now });
        if (this.pending.length > 30) this.pending.shift();
        return dir;
      }
      update(delta: number) {
        const { state, playerId, settings } = current.current,
          p = state.players.find((p) => p.id === playerId);
        if (!p) return;
        const clip = current.current.clip;
        const reduceMotion = settings.motion || motionPreference.matches ||
          (fallbackStarted && document.documentElement.dataset.graphics === 'lite');
        const serverNow =
          state.serverTime +
          (this.seen === state.serverTime ? Math.min(Date.now() - this.receivedAt, 500) : 0);
        if (state.game === 'bomb' && state.phase === 'playing') {
          const click = this.nextTick(state.endsAt, serverNow);
          if (click && settings.sound && !document.hidden) playSfx(click);
        }
        if (clip) {
          // In the results phase the server sends only a heartbeat. Use a local
          // monotonic clock so the replay keeps running smoothly between packets.
          if (this.replayEnd !== clip.end) {
            this.replayEnd = clip.end;
            this.replayStart = performance.now() - Math.max(0, state.serverTime - clip.end);
          }
          const replay = playbackAt(clip, performance.now() - this.replayStart);
          const actor = replay.state.players.find(q => q.id === playerId) ?? p;
          this.predicted = { x: actor.x, y: actor.y };
          return { ...replay, playerId, p: actor, reduceMotion, active: false,
            dashing: actor.dashUntil > replay.serverNow };
        }
        if (this.seen !== state.serverTime) {
          this.receivedAt = Date.now();
          this.seen = state.serverTime;
          this.seq = Math.max(this.seq, p.lastSeq);
          const phase = `${state.matchId}:${state.round}:${state.phase}`;
          const reset = phase !== this.phase;
          if (reset) {
            this.phase = phase;
            this.pending = [];
            this.localDash = 0;
            this.boosting = false;
            this.lastHit = 0;
            this.lastVoteZone = null;
            this.positions.clear();
          }
          this.pending = this.pending.filter((input) => input.seq > p.lastSeq);
          let reconciled = { x: p.x, y: p.y };
          // A turn can arrive between two heartbeats. Replay only the time each input was held.
          const now = performance.now();
          if (p.push && state.phase === 'playing') {
            this.glide = { x: p.push.x, y: p.push.y };
            if (p.push.hitAt !== this.lastHit) {
              this.lastHit = p.push.hitAt;
              this.localDash = 0;
              this.boosting = false;
            }
          } else for (const [i, input] of this.pending.entries()) {
            const end = this.pending[i + 1]?.at ?? now;
            const held = heldSeconds(input.at, end, now);
            if (!held) continue;
            reconciled = advancePosition(
              reconciled,
              serverNow < p.dashUntil ? { x: p.dashX, y: p.dashY } : input,
              serverNow < p.dashUntil ? Math.min(held, 0.05) : held,
              serverNow < p.dashUntil,
            );
          }
          // Keep local controls immediate while easing small corrections from the server.
          const motion = reconcileMotion(this.predicted, reconciled, reset || !p.alive ||
            p.finishedAt !== null || !p.playing || delta > CONFIG.inputTtl);
          this.predicted = motion.position;
          this.correction = motion.correction;
        }
        const { active, dir } = this.direction(p);
        if (this.dashSeen !== dashSignal.current) {
          this.dashSeen = dashSignal.current;
          this.localDash = serverNow + CONFIG.dashMs;
          const aim = dashAim.current;
          const heading = aim.x || aim.y ? aim : { x: p.faceX, y: p.faceY };
          const length = Math.hypot(heading.x, heading.y) || 1;
          this.dashDirection = { x: heading.x / length, y: heading.y / length };
        }
        const dashing = serverNow < Math.max(p.dashUntil, this.localDash);
        if (active && serverNow - state.serverTime <= CONFIG.inputTtl) {
          const dt = Math.max(0, Math.min(delta / 1000, dashing ? 0.05 : 0.1));
          const move = dashing
            ? serverNow < this.localDash
              ? this.dashDirection
              : { x: p.dashX, y: p.dashY }
            : dir;
          if (p.push && state.phase === 'playing') {
            // Apply server contact impulses even when the stick points the other way.
            applyCorrection(this.predicted, this.correction, dt);
            if (this.boosting && !dashing && state.game !== 'ice') this.glide = { x: 0, y: 0 };
            this.boosting = dashing;
            this.glide = state.game === 'ice' ? skate(this.glide, move, dt, dashing) : pushDrive(this.glide, move, dt,
              state.game === 'push' && state.vote?.selected === 1, dashing,
              state.bomb?.holder === p.color);
            this.predicted.x += this.glide.x * dt;
            this.predicted.y += this.glide.y * dt;
            if (state.game === 'bomb' || state.game === 'ice') confineBomb(this.predicted, this.glide);
          } else {
            applyCorrection(this.predicted, this.correction, dt, dashing ? undefined : move);
            this.predicted = advancePosition(this.predicted, move, dt, dashing);
          }
        }
        const zone = state.phase === 'vote' && active ? voteZone(this.predicted) : null;
        if (zone !== this.lastVoteZone) {
          this.lastVoteZone = zone;
          if (settings.sound && zone !== null) playSfx(zone === 0 ? 'voteZoneA' : 'voteZoneB');
        }
        if (
          state.game === 'tiles' &&
          state.phase === 'playing' &&
          settings.sound &&
          serverNow - this.lastWarning > 800 &&
          state.tiles.some(
            (tile) => tile.fallsAt > serverNow && tile.fallsAt - serverNow <= CONFIG.tileWarningMs,
          )
        ) {
          this.lastWarning = serverNow;
          playSfx('tileCrack');
        }
        return { state, playerId, p, serverNow, reduceMotion, dashing, active };
      }
    }
    const input = new InputLoop();
    resetInput.current = () => {
      blur();
      input.pending.length = 0;
      input.phase = '';
      input.wasMoving = false;
      input.localDash = 0;
      setPendingDash(null);
    };
    // Send transitions immediately and refresh held inputs independently of GPU frame rate.
    sendDirection.current = (reliable) => input.send(reliable);
    const heartbeat = window.setInterval(sendDirection.current, 50);
    const board = mount.current?.parentElement;
    if (board) board.dataset.inputReady = 'true';
    let previous = performance.now();
    const touch = matchMedia('(pointer: coarse)').matches;
    const due = mobileFramePacer();
    function tick(time: number) {
      if (disposed || fallbackStarted) return;
      if (document.hidden || (touch && !due(time, document.documentElement.dataset.graphics === 'lite'))) {
        frameId = requestAnimationFrame(tick);
        return;
      }
      const delta = time - previous;
      previous = time;
      const frame = input.update(delta);
      if (online && frame) {
        try {
          online.prepare(frame.state.game);
          if (
            online.render({
              ...frame,
              predicted: input.predicted,
              delta,
              reduced: frame.reduceMotion,
              replay: !!current.current.clip,
              graphics: current.current.settings.graphics,
              labels: playerLabels.current,
            })
          ) {
            if (!shown) {
              shown = true;
              setReady(true);
            }
            const next = frame.state.playlist?.[frame.state.round + 1];
            if (
              next &&
              (frame.state.phase === 'roundResults' ||
                (!online.lite && frame.state.phase === 'playing' &&
                  frame.serverNow - frame.state.phaseStartedAt > 2500))
            )
              online.prepare(next);
          }
        } catch (error) {
          fallback(error);
          return;
        }
      }
      frameId = requestAnimationFrame(tick);
    }
    prepareArena();
    frameId = requestAnimationFrame(tick);
    function startFallback() {
      import('./canvasEngine').then(({ default: Phaser }) => {
        if (disposed || !mount.current) return;
        class Arena extends Phaser.Scene {
          graphics!: import('phaser').GameObjects.Graphics;
          scenery!: import('phaser').GameObjects.Image;
          labels: import('phaser').GameObjects.Text[] = [];
          backdrop(kind: GameKind) {
            const key = 'arena-' + kind;
            if (!this.textures.exists(key)) {
              const texture = this.textures.createCanvas(key, 960, 600);
              if (texture) {
                paintArena(texture.context, kind);
                texture.refresh();
              }
            }
            return key;
          }
          create() {
            this.game.events.on(Phaser.Core.Events.POST_RENDER, submitted);
            this.scenery = this.add.image(0, 0, this.backdrop(current.current.state.game)).setOrigin(0);
            this.graphics = this.add.graphics();
            for (let i = 0; i < 3; i++)
              this.labels.push(
                this.add
                  .text(X + (3 + i * 3) * T, Y + T * 1.1, '', {
                    fontFamily: 'Arial',
                    fontSize: '38px',
                    color: '#e8eeef',
                  })
                  .setOrigin(0.5),
              );
            setReady(true);
          }
          update(time: number, delta: number) {
            const frame = input.update(delta);
            if (!frame) return;
            const { state, playerId, p, serverNow, reduceMotion, dashing, active } = frame;
            const g = this.graphics;
            const phaseAge = Math.max(0, serverNow - state.phaseStartedAt);
            g.clear();
            const backdrop = 'arena-' + state.game;
            if (this.scenery.texture.key !== backdrop) {
              const previous = this.scenery.texture.key;
              this.scenery.setTexture(this.backdrop(state.game));
              if (previous.startsWith('arena-')) this.textures.remove(previous);
            }
            if (isArcade(state.game) && state.phase === 'playing')
              drawArcadeCanvas(g, state, phaseAge, reduceMotion);
            if (state.game === 'push' && state.phase === 'playing') {
              const r = pushRadius(phaseAge) * T;
              const edge = state.vote?.selected === 1 ? 0x59efff : 0xff8e46;
              g.fillStyle(0x191836);
              g.fillCircle(480,312,r);
              g.fillStyle(0x343e76);
              g.fillCircle(480,300,r);
              g.lineStyle(6,edge);
              g.strokeCircle(480,300,r-3);
              g.lineStyle(2,0xa2c4ff,0.52);
              for (const scale of [0.25,0.65,0.89]) g.strokeCircle(480,300,r*scale);
            }
            if (state.phase === 'playing' && state.game === 'zone' && state.vote) {
              const zone = safeZone(phaseAge, state.vote.selected);
              const left = (zone.x - zone.halfWidth) * T;
              const right = (zone.x + zone.halfWidth) * T;
              const top = (zone.y - zone.halfHeight) * T;
              const bottom = (zone.y + zone.halfHeight) * T;
              const exposure =
                p.outsideZoneSince === undefined
                  ? 0
                  : Math.min(1, Math.max(0, serverNow - p.outsideZoneSince) / ZONE_GRACE);
              g.fillStyle(0x7b2249, 0.62 + exposure * 0.24);
              g.fillRect(X, Y, left, CONFIG.rows * T);
              g.fillRect(X + right, Y, CONFIG.cols * T - right, CONFIG.rows * T);
              g.fillRect(X + left, Y, right - left, top);
              g.fillRect(X + left, Y + bottom, right - left, CONFIG.rows * T - bottom);
              g.fillStyle(0x74ffc8, 0.14);
              g.fillRect(X + left, Y + top, right - left, bottom - top);
              g.lineStyle(4, 0x90ffda, 0.95);
              g.strokeRect(X + left, Y + top, right - left, bottom - top);
              g.fillStyle(0x90ffda, 0.95);
              const safeCx = X + zone.x * T,
                safeCy = Y + zone.y * T;
              g.fillCircle(safeCx, safeCy, 7);
              g.lineStyle(2, 0x111713);
              g.lineBetween(safeCx - 4, safeCy, safeCx + 4, safeCy);
              g.lineBetween(safeCx, safeCy - 4, safeCx, safeCy + 4);
            }
            const showTiles =
              state.game === 'tiles' || state.phase === 'vote' || state.phase === 'reveal';
            for (let y = 0; showTiles && y < 8; y++)
              for (let x = 0; x < 12; x++) {
                const tile = state.tiles.find((t) => t.x === x && t.y === y),
                  fallen =
                    state.game === 'tiles' &&
                    state.phase !== 'vote' &&
                    state.phase !== 'reveal' &&
                    tile &&
                    serverNow >= tile.fallsAt;
                if (fallen) {
                  const age = serverNow - tile.fallsAt;
                  if (!reduceMotion && age < 320) {
                    const progress = age / 320;
                    const cx = X + (x + 0.5) * T,
                      cy = Y + (y + 0.5) * T;
                    g.fillStyle(0xdbb5bb, (1 - progress) * 0.75);
                    for (const side of [-1, 1]) {
                      const fx = cx + side * (12 + progress * 12),
                        fy = cy + progress * 19;
                      g.fillTriangle(fx - 5, fy - 3, fx + 6, fy - 3, fx + side, fy + 6);
                    }
                  }
                  continue;
                }
                const warning =
                  tile &&
                  serverNow >= tile.fallsAt - CONFIG.tileWarningMs &&
                  state.phase === 'playing';
                let color = arenaPalette[state.game].floor[(x + y) % 2];
                if (state.phase === 'vote' || state.phase === 'reveal') {
                  color = x <= 4 ? 0x558269 : x >= 7 ? 0x786798 : 0x494959;
                }
                if (state.phase === 'reveal' && state.vote) {
                  const fromWinner = state.vote.selected === 0 ? x : 11 - x;
                  if (reduceMotion || phaseAge >= fromWinner * 50) {
                    color = state.vote.selected === 0 ? 0x577641 : 0x5d507b;
                    if (!reduceMotion && phaseAge - fromWinner * 50 < 130)
                      color = state.vote.selected === 0 ? 0x92ad64 : 0x9a86b9;
                  }
                }
                if (warning) color = tile.fallsAt - serverNow < 550 ? 0xc76d50 : 0xe2ac65;
                g.fillStyle(0x2c253d);
                g.fillRoundedRect(X + x * T + 2, Y + y * T + 5, 60, 59, 8);
                g.fillStyle(color);
                g.fillRoundedRect(X + x * T + 2, Y + y * T + 1, 60, 58, 8);
                g.fillStyle(0xffffff, 0.14);
                g.fillRoundedRect(X + x * T + 6, Y + y * T + 3, 52, 4, 2);
                g.lineStyle(1.5, 0xffffff, warning ? 0.45 : 0.25);
                g.strokeRoundedRect(X + x * T + 2, Y + y * T + 1, 60, 58, 8);
                if (!warning && state.phase === 'playing' && (x + 2 * y) % 4 === 0) {
                  const edgeX = X + x * T + 8,
                    edgeY = Y + y * T + 8;
                  g.lineStyle(2, 0xf0d8ff, 0.36);
                  g.lineBetween(edgeX, edgeY + 7, edgeX + 7, edgeY);
                  g.lineBetween(edgeX + 7, edgeY, edgeX + 19, edgeY);
                }
                if (
                  state.phase === 'playing' &&
                  state.game === 'tiles' &&
                  state.vote &&
                  phaseAge < 1800 &&
                  tile &&
                  tile.fallsAt < state.phaseStartedAt + 8000
                ) {
                  // Outline the actual opening hazards for this seed as control returns.
                  g.lineStyle(3, 0xffcb83, reduceMotion ? 0.7 : 0.8 * (1 - phaseAge / 1800));
                  g.strokeRoundedRect(X + x * T + 5, Y + y * T + 4, 54, 52, 7);
                }
                if (warning) {
                  const left = X + x * T,
                    top = Y + y * T;
                  g.lineStyle(3, 0x663e34);
                  g.lineBetween(left + 15, top + 3, left + 33, top + 22);
                  g.lineBetween(left + 33, top + 22, left + 23, top + 32);
                  g.fillStyle(0xffffff, 0.9);
                  g.fillTriangle(left + 14, top + 5, left + 22, top + 5, left + 18, top + 12);
                  g.fillTriangle(left + 23, top + 22, left + 31, top + 22, left + 27, top + 15);
                  if (tile.fallsAt - serverNow < 1000) {
                    g.lineBetween(left + 23, top + 32, left + 44, top + 56);
                    g.lineBetween(left + 23, top + 32, left + 5, top + 37);
                  }
                }
              }
            if (state.phase === 'vote' || state.phase === 'reveal') {
              const myZone = state.phase === 'vote' && active ? voteZone(input.predicted) : null;
              if (myZone === 0) {
                g.fillStyle(0xb9ff66, 0.1);
                g.fillRoundedRect(X + 0.5 * T, Y + T, 4.7 * T, 5.4 * T, 15);
              } else if (myZone === 1) {
                g.fillStyle(0xab9dff, 0.12);
                g.fillRoundedRect(X + 6.8 * T, Y + T, 4.7 * T, 5.4 * T, 15);
              }
              g.lineStyle(myZone === 0 ? 3 : 2, 0xb9ff66, myZone === 0 ? 0.95 : 0.55);
              g.strokeRoundedRect(X + 0.5 * T, Y + T, 4.7 * T, 5.4 * T, 15);
              g.lineStyle(myZone === 1 ? 3 : 2, 0xab9dff, myZone === 1 ? 0.95 : 0.55);
              g.strokeRoundedRect(X + 6.8 * T, Y + T, 4.7 * T, 5.4 * T, 15);
            }
            this.labels.forEach((l) => l.setVisible(false));
            if (
              state.practiceGapX !== undefined &&
              state.phase === 'playing' &&
              phaseAge < 5000 &&
              p.alive
            ) {
              const gapX = state.practiceGapX;
              if (p.x < gapX && Math.abs(p.y - 3.5) < 0.6) {
                const cx = X + (gapX + 1.5) * T,
                  cy = Y + 3.5 * T;
                g.lineStyle(3, 0xd4ff99);
                g.strokeEllipse(cx, cy, 39, 18);
                g.fillStyle(0xd4ff99);
                g.fillTriangle(cx - 76, cy - 8, cx - 76, cy + 8, cx - 65, cy);
              }
            }
            if (state.phase === 'playing' && state.game === 'batteries') {
              const dock = batteryDock(phaseAge);
              const dockLeft = X + (dock.x - 1.5) * T;
              const hasLoad = p.carried.length > 0;
              if (hasLoad) {
                g.fillStyle(0xb9ff66, 0.14);
                g.fillRoundedRect(dockLeft - 5, Y + 6.5 * T - 5, 3 * T + 10, 1.2 * T + 10, 16);
              }
              g.fillStyle(0xb9ff66, hasLoad ? 0.36 : 0.25);
              g.fillRoundedRect(dockLeft, Y + 6.5 * T, 3 * T, 1.2 * T, 12);
              g.lineStyle(hasLoad ? 3 : 2, 0xb9ff66);
              g.strokeRoundedRect(dockLeft, Y + 6.5 * T, 3 * T, 1.2 * T, 12);
              g.fillStyle(0xc3ef87);
              g.fillRoundedRect(
                dockLeft + 8,
                Y + 6.5 * T + 6,
                ((3 * T - 16) * dock.remainingMs) / 12000,
                4,
                2,
              );
              if (dock.remainingMs <= 2500) {
                g.lineStyle(2, 0xffd894);
                g.strokeRoundedRect(X + (dock.nextX - 1.5) * T, Y + 6.5 * T, 3 * T, 1.2 * T, 12);
              }
              for (const trap of BATTERY_TRAPS) {
                const phase = trapPhase(serverNow - state.phaseStartedAt, trap.offset);
                const tint =
                  phase === 'active' ? 0xff8c70 : phase === 'warning' ? 0xffce62 : 0x789386;
                g.fillStyle(tint, phase === 'active' ? 0.32 : 0.1);
                g.fillCircle(X + trap.x * T, Y + trap.y * T, 27);
                g.lineStyle(2, tint);
                g.strokeCircle(X + trap.x * T, Y + trap.y * T, 27);
                if (phase === 'safe') {
                  g.fillStyle(tint, 0.85);
                  g.fillCircle(X + trap.x * T, Y + trap.y * T, 6);
                  g.lineStyle(2, tint);
                  g.lineBetween(
                    X + trap.x * T - 5,
                    Y + trap.y * T,
                    X + trap.x * T + 5,
                    Y + trap.y * T,
                  );
                  g.lineBetween(
                    X + trap.x * T,
                    Y + trap.y * T - 5,
                    X + trap.x * T,
                    Y + trap.y * T + 5,
                  );
                }
                if (phase === 'warning') {
                  g.fillStyle(tint);
                  g.fillRect(X + trap.x * T - 2, Y + trap.y * T - 12, 4, 14);
                  g.fillCircle(X + trap.x * T, Y + trap.y * T + 8, 3);
                  g.fillStyle(0xffffff, 0.95);
                  g.fillTriangle(
                    X + trap.x * T,
                    Y + trap.y * T - 14,
                    X + trap.x * T - 5,
                    Y + trap.y * T - 5,
                    X + trap.x * T + 5,
                    Y + trap.y * T - 5,
                  );
                  continue;
                }
                g.lineStyle(4, tint);
                g.lineBetween(
                  X + trap.x * T - 12,
                  Y + trap.y * T - 12,
                  X + trap.x * T + 12,
                  Y + trap.y * T + 12,
                );
                g.lineBetween(
                  X + trap.x * T + 12,
                  Y + trap.y * T - 12,
                  X + trap.x * T - 12,
                  Y + trap.y * T + 12,
                );
              }
              for (const b of state.batteries)
                if (b.active) {
                  const bx = X + b.x * T,
                    by = Y + b.y * T + (reduceMotion ? 0 : Math.sin(time / 250 + b.id) * 3);
                  g.fillStyle(b.value === 2 ? 0xffcb61 : 0xb9ff66, 0.16);
                  g.fillCircle(bx, by, 23);
                  g.fillStyle(0x081f29, 0.38);
                  g.fillEllipse(bx, Y + b.y * T + 15, 26, 9);
                  g.fillStyle(0x182c36);
                  g.fillRoundedRect(bx - 13, by - 16, 26, 33, 6);
                  g.fillStyle(b.value === 2 ? 0xffcb61 : 0xb9ff66);
                  g.fillRoundedRect(bx - 10, by - 14, 20, 28, 4);
                  g.fillRect(bx - 5, by - 18, 10, 5);
                  g.fillStyle(0xffffff, 0.75);
                  g.fillRoundedRect(bx - 8, by - 12, 3, 14, 1);
                  g.fillStyle(0x263829);
                  g.fillTriangle(bx + 2, by - 10, bx - 4, by + 2, bx + 4, by);
                  g.fillTriangle(bx - 2, by + 10, bx + 4, by - 2, bx - 4, by);
                  if (b.value === 2) {
                    g.fillStyle(0xffe8ae);
                    g.fillRect(bx - 9, by + 16, 7, 3);
                    g.fillRect(bx + 2, by + 16, 7, 3);
                  }
                }
            }
            if (state.phase === 'playing' && state.game === 'doors') {
              const stage = state.doors[Math.min(p.doorStage, 2)];
              for (let i = 0; i < 3; i++) {
                const dx = X + (3 + i * 3) * T;
                const brass = [0xdac3ff, 0xffd391, 0xffb4a1][i];
                g.fillStyle(brass, 0.1);
                g.fillRoundedRect(dx - 44, Y + 126, 88, 22, 6);
                g.fillStyle(0x321e31);
                g.fillRoundedRect(dx - 48, Y + 13, 96, 118, 20);
                g.fillStyle(brass);
                g.fillRoundedRect(dx - 44, Y + 10, 88, 111, 19);
                g.fillStyle(0x141d18);
                g.fillRoundedRect(dx - 38, Y + 18, 76, 106, 8);
                g.lineStyle(4, [0xab9dff, 0xffce62, 0xff9776][i]);
                g.strokeRoundedRect(dx - 38, Y + 18, 76, 106, 8);
                g.fillStyle(brass);
                g.fillCircle(dx + 27, Y + 82, 3);
                g.fillRoundedRect(dx - 47, Y + 124, 94, 5, 2);
                this.labels[i].setText(SYMBOLS[stage?.symbols[i] ?? 0]).setVisible(true);
              }
            }
            const allowBlast = !current.current.settings.motion && !motionPreference.matches;
            if (state.bomb?.blastAt && allowBlast) {
              const elapsed = serverNow - state.bomb.blastAt;
              const u = elapsed / 520;
              const out = state.players.find(q => q.color === state.bomb?.blastColor);
              if (out && elapsed >= 0 && elapsed < PLUME_MS) {
                const x = X + out.x*T, y = Y + out.y*T;
                if (u < 1) {
                  g.lineStyle(8*(1-u),0xffdc6e,1-u);
                  g.strokeCircle(x,y,28+u*105);
                }
                samplePlume(elapsed, true, (dx, height, w, h, tint) => {
                  const cx = x + dx*T, cy = y - height*T*0.68;
                  g.fillStyle(tint, Math.min(0.94,(PLUME_MS-elapsed)/300));
                  if (tint >= 0xff0000) {
                    g.fillTriangle(cx-w*T*0.42,cy,cx+dx*9,cy-h*T*0.6,cx+w*T*0.42,cy);
                    g.fillEllipse(cx,cy,w*T*0.86,h*T*0.52);
                  } else {
                    g.fillEllipse(cx,cy,w*T,h*T);
                  }
                });
              }
            }
            for (const person of [...state.players].sort((a, b) => a.y - b.y)) {
              const age = serverNow - (person.eliminatedAt ?? -Infinity);
              const fall = !allowBlast || person.alive ? null :
                state.game === 'push' && person.push && age < FALL_MS ? pushFall(person, age) :
                blastFlight(person, state.bomb, serverNow);
              if (!person.playing || (!person.alive && !fall)) continue;
              const target = fall ?? (person.id === playerId ? input.predicted : person);
              let display = input.positions.get(person.id);
              if (!display) {
                display = { x: target.x, y: target.y };
                input.positions.set(person.id, display);
              }
              const factor = person.id === playerId || fall || current.current.clip ? 1 : 1 - Math.exp(-delta / 65);
              const moving = Math.hypot(target.x - display.x, target.y - display.y) > 0.004;
              display.x += (target.x - display.x) * factor;
              display.y += (target.y - display.y) * factor;
              const px = X + display.x * T,
                py = Y + (display.y - (fall?.height ?? 0)) * T,
                inDash = serverNow < person.dashUntil || (person.id === playerId && dashing),
                stride =
                  !reduceMotion && moving && !inDash ? Math.sin(time / 80 + person.color) : 0,
                bob = reduceMotion ? 0 : inDash ? -5 : -Math.abs(stride) * 3,
                color = Number.parseInt(COLORS[person.color].slice(1), 16);
              if (!fall) {
                g.fillStyle(0x000000, 0.25);
                g.fillEllipse(px, py + 15, 35, 13);
              }
              if (!reduceMotion && person.push?.hitAt) {
                const u = (serverNow - person.push.hitAt) / 320;
                if (u >= 0 && u < 1) {
                  g.lineStyle(5 * (1 - u), 0xffdd84, 1 - u);
                  g.strokeCircle(px, py, 18 + u * 58);
                }
              }
              if (state.bomb?.holder === person.color) {
                g.lineStyle(5,0xff7335);
                g.strokeEllipse(px,py+9,77,52);
                const bx=px+32;
                g.fillStyle(0x1d1424);g.fillCircle(bx,py-20,15);
                g.lineStyle(3,0xff6133);g.strokeCircle(bx,py-20,15);
                g.fillStyle(0xffcf51);g.fillCircle(bx+8,py-37,5);
              } else if (state.game === 'zone' && state.phase === 'playing' && person.outsideZoneSince !== undefined) {
                g.lineStyle(4, 0xff354b, 1);
                g.strokeEllipse(px, py + 15, 52, 23);
              } else if (person.id === playerId && !fall) {
                g.lineStyle(2, 0xffffff, 0.65);
                g.strokeEllipse(px, py + 15, 45, 18);
              }
              if (inDash) {
                const vector =
                  person.id === playerId && serverNow < input.localDash
                    ? input.dashDirection
                    : { x: person.dashX, y: person.dashY };
                const trail = trailFor(person.flair);
                const width = reduceMotion ? 7 : trail === 'comet' ? 3 : trail === 'polar' ? 11
                  : trail === 'pulse' ? 10 * Math.sin(time * .036) : 7;
                for (let i = 0; i < 2; i++) {
                  const offset = i ? width : -width;
                  const tint = trail === 'classic' ? color : parseInt(trailColors[trail][i].slice(1), 16);
                  g.lineStyle(reduceMotion ? 3 : 5, tint, 0.75);
                  const length = reduceMotion ? 25 : trail === 'comet' && i ? 37 : 53;
                  const ax = px - vector.y * offset,
                    ay = py - 8 + vector.x * offset;
                  g.lineBetween(
                    ax - vector.x * 16,
                    ay - vector.y * 16,
                    ax - vector.x * length,
                    ay - vector.y * length,
                  );
                }
              }
              g.fillStyle(color);
              if (person.skin === 'classic' || person.skin in REWARDS || isHelmet(person.skin)) {
                const ink = 0x242138;
                const bodyWidth = inDash && !reduceMotion ? 40 : 36;
                const bodyTop = py - 30 + bob;
                g.fillStyle(ink);
                g.fillRoundedRect(px - bodyWidth / 2 - 2, bodyTop - 2, bodyWidth + 4, 46, 17);
                g.fillStyle(color);
                g.fillRoundedRect(px - bodyWidth / 2, bodyTop, bodyWidth, 41, 15);
                g.fillStyle(0xffffff, 0.57);
                g.fillEllipse(px - 8, bodyTop + 6, 11, 4);
                g.fillStyle(ink, 0.17);
                g.fillEllipse(px + 4, bodyTop + 35, 18, 5);
                g.fillStyle(color);
                g.fillRoundedRect(px - 15, py + 6 + bob + stride * 3, 11, 12, 4);
                g.fillRoundedRect(px + 4, py + 6 + bob - stride * 3, 11, 12, 4);
                g.fillStyle(color);
                g.fillCircle(px - 19, py - 4 + bob - stride * 3, 6);
                g.fillCircle(px + 19, py - 4 + bob + stride * 3, 6);
                g.fillStyle(0x18251c);
                g.fillRoundedRect(px - 14, py - 18 + bob, 28, 17, 8);
                g.fillStyle(0xffffff);
                const blink = !reduceMotion && (time + person.color * 483) % 3400 < 95;
                const eyeHeight = blink ? 2 : inDash ? 4 : 8;
                g.fillEllipse(px - 5 + person.faceX * 2, py - 10 + bob, 5, eyeHeight);
                g.fillEllipse(px + 6 + person.faceX * 2, py - 10 + bob, 5, eyeHeight);
              } else {
                const y = py + bob - 12;
                if (person.skin === 'sprout') {
                  g.fillRoundedRect(px - 12, y - 18, 24, 36, 12);
                  g.fillRoundedRect(px - 23, y - 7, 46, 8, 4);
                  g.fillRoundedRect(px - 23, y - 13, 7, 12, 3);
                  g.fillRoundedRect(px + 16, y - 16, 7, 15, 3);
                  g.fillStyle(0xf47a32).fillRoundedRect(px - 12, y + 12, 24, 15, 3);
                  g.fillStyle(0x17b5bc).fillRect(px - 14, y + 11, 28, 5);
                  g.fillStyle(0xff5584).fillCircle(px - 4, y - 18, 5);
                }
                if (person.skin === 'crown') {
                  g.fillEllipse(px, y + 15, 26, 23);
                  for (let i = 0; i < 10; i++) {
                    const a = (i * Math.PI) / 5;
                    g.fillStyle(0xff912c).fillCircle(
                      px + 16 * Math.cos(a),
                      y + 16 * Math.sin(a),
                      6,
                    );
                  }
                  g.fillStyle(color).fillCircle(px, y, 15);
                  g.fillStyle(0xfff2e3).fillEllipse(px, y + 7, 14, 9);
                  g.fillStyle(0x301423).fillEllipse(px, y + 5, 6, 4);
                }
                if (person.skin === 'headphones') {
                  for (let i = -2; i <= 2; i++) {
                    g.fillStyle(color).fillRoundedRect(px + 7 * i - 2, y, 5, 22 + stride * i, 2);
                    g.fillStyle(0xad86ff).fillCircle(px + 7 * i, y + 20 + stride * i, 4);
                  }
                  g.fillStyle(color).fillEllipse(px, y, 37, 31);
                  g.fillStyle(0xffffff).fillCircle(px, y, 10);
                }
                if (person.skin === 'ninja') {
                  for (const s of [-1, 1]) {
                    g.fillStyle(0x7541bf).fillTriangle(
                      px,
                      y + 5,
                      px + s * 29,
                      y - 6 + stride * 7,
                      px + s * 19,
                      y + 17,
                    );
                    g.fillStyle(0xff648f).fillTriangle(px, y, px + s * 15, y - 22, px + s * 13, y);
                  }
                  g.fillStyle(0x241438).fillEllipse(px, y + 14, 20, 22);
                  g.fillStyle(color).fillCircle(px, y, 14);
                }
                if (person.skin === 'bunny') {
                  for (const s of [-1, 1]) {
                    g.fillStyle(color).fillEllipse(px + s * 8, y - 16, 10, 23);
                    g.fillStyle(0xff699f).fillEllipse(px + s * 8, y - 16, 5, 16);
                  }
                  g.fillStyle(color)
                    .fillEllipse(px, y + 13, 27, 25)
                    .fillCircle(px, y, 14);
                  g.fillStyle(0xff699f).fillEllipse(px, y + 6, 5, 3);
                }
                g.fillStyle(0x181428);
                if (person.skin === 'headphones') g.fillCircle(px, y, 6);
                else for (const side of [-1, 1]) g.fillEllipse(px + side * 6, y, 5, 7);
              }
              if (state.game === 'batteries') {
                person.carried.forEach((value, i) => {
                  g.fillStyle(value === 2 ? 0xffd16a : 0xb9ff66);
                  g.fillRoundedRect(px - 10 + i * 8, py + 2 + bob, 6, 8, 2);
                });
              }
              if (!person.connected) {
                g.lineStyle(2, 0xff987a);
                g.strokeCircle(px, py - 8, 26);
              }
              if (isHelmet(person.skin)) {
                const y = py - 28 + bob;
                if (person.skin === 'orbit') {
                  g.fillStyle(0x7953ff);
                  g.fillCircle(px, y - 7, 8);
                  g.lineStyle(3, 0xffca38);
                  g.strokeEllipse(px, y - 7, 28, 7);
                  g.fillStyle(0x7bffff);
                  g.fillCircle(px + 14, y - 9, 3);
                } else if (person.skin === 'volt') {
                  g.fillStyle(0xffe635);
                  for (const d of [-1, 1]) {
                    g.fillTriangle(px+d*11,y+3,px+d*26,y-8,px+d*18,y+9);
                    g.fillTriangle(px+d*14,y+6,px+d*24,y+3,px+d*16,y+15);
                  }
                } else {
                  const ice = person.skin === 'frost';
                  g.fillStyle(ice ? 0x31deff : 0xff5831);
                  for (const d of [-1, 1])
                    g.fillTriangle(px+d*3,y,px+d*18,y-13,px+d*15,y+4);
                  g.fillStyle(ice ? 0xc4ffff : 0xffda47);
                  g.fillTriangle(px-7,y,px,y-17,px+7,y);
                }
              } else if (person.skin in REWARDS) {
                const accent = Number.parseInt(
                  REWARDS[person.skin as RewardSkin].color.slice(1),
                  16,
                );
                g.fillStyle(accent);
                g.fillTriangle(px - 15, py - 28 + bob, px, py - 46 + bob, px + 15, py - 28 + bob);
                if (person.skin === 'eclipse') {
                  g.fillCircle(px, py - 37 + bob, 10);
                  g.fillStyle(0x242138);
                  g.fillCircle(px + 5, py - 42 + bob, 7);
                }
                g.fillStyle(accent);
                g.fillCircle(px, py + 5 + bob, 4);
              }
            }
            if (p.playing && p.alive && !current.current.clip) {
              const px = X + input.predicted.x * T,
                py = Y + input.predicted.y * T;
              if (localLabel.current) {
                localLabel.current.style.left = `${px / 9.6}%`;
                localLabel.current.style.top = `${Math.max(10, py - 71) / 6}%`;
              }
              // Draw last so the local player's marker survives overlapping bodies.
              g.fillStyle(0x15191d);
              g.fillTriangle(px - 9, py - 59, px + 9, py - 59, px, py - 47);
              g.fillStyle(0xffffff);
              g.fillTriangle(px - 6, py - 57, px + 6, py - 57, px, py - 50);
            }
          }
        }
        game = new Phaser.Game({
          type: Phaser.CANVAS,
          width: 960,
          height: 600,
          parent: mount.current,
          backgroundColor: '#111713',
          scene: Arena,
          scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
          render: { antialias: true },
          fps: { target: 60, limit: touch && document.documentElement.dataset.graphics === 'lite' ? 30 : 60 },
        });
      });
    }
    return () => {
      disposed = true;
      window.clearInterval(heartbeat);
      resetInput.current = () => undefined;
      sendDirection.current = () => undefined;
      if (board) delete board.dataset.inputReady;
      cancelAnimationFrame(frameId);
      abort.abort();
      game?.destroy(true);
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur);
      document.removeEventListener('focusin', resetOnDialog);
      orientation.removeEventListener('change', blur);
      document.removeEventListener('visibilitychange', blur);
    };
  }, []);
  function resetKnob() {
    if (!knob.current) return;
    knob.current.style.transform = '';
    const pad = knob.current.parentElement!;
    pad.style.translate = '';
    pad.removeAttribute('data-held');
  }
  function startStick(e: React.PointerEvent<HTMLDivElement>) {
    if (!canAct || stick.current || !knob.current) return;
    const pad = knob.current.parentElement!;
    const rect = pad.getBoundingClientRect();
    const rail = e.currentTarget.getBoundingClientRect();
    const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    stick.current = {
      id: e.pointerId,
      axis: beginStick(center, { x: e.clientX, y: e.clientY }, rect.width),
      // The invisible touch extension is deliberately outside the visual rail.
      minX: Math.min(0, rail.left - rect.left),
      maxX: Math.max(0, rail.right - rect.right),
      verticalRoom: Math.max(0, (rail.height - rect.height) / 2),
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    pad.dataset.held = 'true';
    move(e);
  }
  function move(e: React.PointerEvent<HTMLDivElement>) {
    if (stick.current?.id !== e.pointerId) return;
    const { axis, minX, maxX, verticalRoom } = stick.current;
    const dir = steerStick(axis, { x: e.clientX, y: e.clientY });
    const { travel } = axis;
    const previous = control.current;
    control.current = dir;
    if (knob.current) {
      const x = Math.max(minX, Math.min(maxX, axis.origin.x - axis.center.x));
      const y = Math.max(-verticalRoom, Math.min(verticalRoom, axis.origin.y - axis.center.y));
      knob.current.parentElement!.style.translate = `${x}px ${y}px`;
      knob.current.style.transform = `translate3d(${dir.x * travel}px,${dir.y * travel}px,0)`;
    }
    const now = performance.now();
    const centered = !dir.x && !dir.y;
    const wasCentered = !previous.x && !previous.y;
    const reversed = dir.x * previous.x + dir.y * previous.y < -0.25;
    if (
      e.type === 'pointerdown' ||
      reversed ||
      centered !== wasCentered ||
      (!centered && now - lastTurn.current >= 18)
    ) {
      lastTurn.current = now;
      sendDirection.current(centered || wasCentered || reversed);
    }
  }
  function release(e: React.PointerEvent<HTMLDivElement>) {
    if (stick.current?.id !== e.pointerId) return;
    stick.current = null;
    control.current = { x: 0, y: 0 };
    resetKnob();
    sendDirection.current(true);
  }
  const canAct =
    me?.playing &&
    me.eligible &&
    me.alive &&
    me.finishedAt === null &&
    ['vote', 'playing'].includes(props.state.phase);
  // Cover the network round trip, then use the authoritative cooldown.
  const confirmedAt = me?.dashReadyAt ?? 0;
  const predicting = pendingDash?.phase === props.state.phaseStartedAt &&
    confirmedAt <= pendingDash.at && props.state.serverTime < pendingDash.at + 700;
  const readyAt = predicting ? pendingDash.at + CONFIG.dashCooldown : confirmedAt;
  const dashWait = Math.max(0, Math.ceil((readyAt - props.state.serverTime) / 1000));
  const dashAvailable = canAct && (dashWait === 0 || me.bonus > 0);
  const bonusReady = canAct && me.bonus > 0 && props.state.phase === 'playing';
  // A second dash cannot overlap the first, even when the player holds a bonus.
  const inDash = canAct && props.state.serverTime < me.dashUntil;
  const useBonus = bonusReady && dashWait > 0 && !inDash;
  const stage = me && props.state.doors[me.doorStage];
  const feedback = me?.feedback;
  const dock = batteryDock(props.state.serverTime - props.state.phaseStartedAt);
  const feedbackAge = feedback ? props.state.serverTime - feedback.at : Infinity;
  const feedbackVisible =
    props.state.phase === 'playing' &&
    feedback &&
    feedbackAge <
      (feedback.kind === 'deposit' ||
      feedback.kind === 'correctDoor' ||
      feedback.kind === 'gapCleared'
        ? 2000
        : feedback.kind === 'fellThrough' ||
            feedback.kind === 'wrongDoor' ||
            feedback.kind === 'lostBattery'
          ? 1800
          : 1200);
  const feedbackTone =
    feedback &&
    (feedback.kind === 'deposit' ||
    feedback.kind === 'correctDoor' ||
    feedback.kind === 'gapCleared'
      ? 'success'
      : feedback.kind === 'fellThrough' ||
          feedback.kind === 'wrongDoor' ||
          feedback.kind === 'lostBattery'
        ? 'failure'
        : 'neutral');
  const heard = useRef(0);
  const prevCarried = useRef(0);
  const prevDisconnected = useRef(false);
  const lastDisconnectPing = useRef(0);
  useEffect(() => {
    if (!me) return;
    const isDisconnected = !me.connected && me.playing && props.state.phase === 'playing';
    if (isDisconnected && !prevDisconnected.current) {
      if (props.settings.sound) playSfx('disconnectPing');
    }
    prevDisconnected.current = isDisconnected;
  }, [me?.connected, props.state.phase, props.settings.sound]);
  useEffect(() => {
    if (!me?.connected || me.eligible || !me.playing || props.state.phase !== 'playing') return;
    const timer = (me as { reconnectTimer?: { remainingMs: number } }).reconnectTimer;
    if (!timer) return;
    const remaining = timer.remainingMs;
    if (remaining > 0 && remaining <= 5000 && props.settings.sound) {
      const now = Date.now();
      if (now - lastDisconnectPing.current > 1000) {
        lastDisconnectPing.current = now;
        playSfx('disconnectPing');
      }
    }
  }, [me?.connected, me?.playing, me?.eligible, props.state.phase, props.settings.sound, me]);
  useEffect(() => {
    const count = me?.carried.length ?? 0;
    if (
      props.state.phase === 'playing' &&
      props.state.game === 'batteries' &&
      count > prevCarried.current &&
      props.settings.sound
    ) {
      playSfx('pickup');
    }
    prevCarried.current = count;
  }, [me?.carried.length, props.state.phase, props.state.game, props.settings.sound]);
  useEffect(() => {
    if (!feedback || feedback.at === heard.current) return;
    heard.current = feedback.at;
    if (!props.settings.sound || props.state.serverTime - feedback.at > 600) return;
    playSfx(
      feedback.kind === 'coin' || feedback.kind === 'frozen' ? 'pickup'
        : feedback.kind === 'scorched' || feedback.kind === 'lava' || feedback.kind === 'robbed' ? 'lostBattery'
        : feedback.kind === 'checkpoint' || feedback.kind === 'steal' ||
          feedback.kind === 'correctDoor' || feedback.kind === 'gapCleared' ? 'success' : feedback.kind,
    );
  }, [feedback, props.settings.sound, props.state.serverTime]);
  return (
    <div
      className={`board-wrap relative w-full aspect-[960/600] bg-[#111713] ${arenaStyles.board}`}
      dir="ltr"
    >
      <div
        ref={mount}
        className="phaser-mount absolute inset-0 [&_canvas]:block [&_canvas]:max-w-full [&_canvas]:max-h-full [&_canvas]:touch-none"
        role="img"
        aria-label={props.lang === 'ar' ? 'ساحة اللعبة' : 'Game arena'}
      />
      <div ref={arenaMount} className="absolute inset-0 pointer-events-none" aria-hidden="true" />
      {measuring && <span ref={meter} data-performance className={arenaStyles.meter} />}
      {!ready && (
        <div className="board-loading absolute inset-0 flex items-center justify-center gap-2.5 bg-[#111713] text-xs text-lime">
          <span className="spin w-6 h-6 rounded-full border-2 border-lime/30 border-t-lime" />
          {t.connecting}
        </div>
      )}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true" hidden={!!props.clip}>
        {props.state.players
          .filter((p) => p.playing && p.alive)
          .map((p) => (
            <span
              key={p.id}
              ref={(node) => {
                if (node) playerLabels.current.set(p.id, node);
                else playerLabels.current.delete(p.id);
                if (p.id === props.playerId) localLabel.current = node;
              }}
              data-color={COLORS[p.color]}
              data-team={p.team}
              data-bomb-holder={props.state.bomb?.holder === p.color ? p.color : undefined}
              className={
                p.id === props.playerId
                  ? 'player-label local-player absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap flex flex-col items-center rounded-[5px] border border-[#ccf59e] bg-[#172019ed] px-1.5 text-[clamp(8px,0.85vw,11px)] font-extrabold leading-snug z-[1]'
                  : 'player-label absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap flex flex-col items-center text-[clamp(7px,0.8vw,11px)] [text-shadow:0_2px_4px_#000]'
              }
              style={{
                left: p.id === props.playerId ? undefined : `${(X + p.x * T) / 9.6}%`,
                top: p.id === props.playerId ? undefined : `${(Y + p.y * T - 48) / 6}%`,
                color: p.id === props.playerId ? '#f4ffdb' : p.team ? '#fff' : COLORS[p.color],
                '--seat': p.team ? teamColors[p.team] : COLORS[p.color],
                '--connection': p.connected ? 'solid' : 'dashed',
              } as CSSProperties}
            >
              {p.bot && props.state.phase === 'playing' && p.feedback &&
              props.state.serverTime - p.feedback.at < 900 &&
              (p.feedback.kind === 'correctDoor' || p.feedback.kind === 'wrongDoor' || p.feedback.kind === 'deposit') ? (
                <b className={arenaStyles.botOutcome} data-outcome={p.feedback.kind}>
                  {p.feedback.kind === 'deposit' ? `+${p.feedback.value}` :
                    p.feedback.kind === 'correctDoor' ? '✓' : '×'}
                </b>
              ) : !props.settings.mute && p.emoji && p.emojiUntil > props.state.serverTime ? (
                <b className="emoji-bubble absolute bottom-full mb-2 rounded-lg bg-[#eff2e7] p-1 text-[22px] [text-shadow:none]">
                  {p.emoji}
                </b>
              ) : null}
              {props.state.bomb?.holder === p.color && (
                <b className="absolute end-full me-0.5 rounded-full bg-[#ff7939] p-0.5 text-[#251127]">
                  <Bomb size={13} fill="currentColor" />
                </b>
              )}
              {p.team ? (
                <span className="inline-flex items-center gap-0.5">
                  <TeamMark team={p.team} />
                  <bdi>{p.id === props.playerId ? t.you : p.name}</bdi>
                </span>
              ) : p.id === props.playerId ? t.you : p.name}
            </span>
          ))}
      </div>
      {props.state.phase === 'playing' && feedbackVisible && (
        <div
          className={`action-feedback absolute top-[17%] left-1/2 -translate-x-1/2 pointer-events-none whitespace-nowrap rounded-lg border px-3 py-1.5 text-[clamp(10px,1.2vw,16px)] font-bold ${
            feedbackTone === 'success'
              ? 'border-lime bg-[#17201aee] text-lime shadow-[0_0_20px_#b9f56d33]'
              : feedbackTone === 'failure'
                ? 'border-orange bg-[#2a1816ee] text-orange shadow-[0_0_20px_#ff8c7033]'
                : 'border-[#a694ca] bg-[#161923ed] text-[#fff2d3]'
          }`}
          key={feedback.at}
          role="status"
          dir={props.lang === 'ar' ? 'rtl' : 'ltr'}
        >
          {feedback.kind === 'deposit' ? `${t.banked} +${feedback.value}` :
            feedback.kind === 'steal' ? `${t.steal} +${feedback.value}` :
            feedback.kind === 'robbed' ? `${t.robbed} −${feedback.value}` : t[feedback.kind]}
        </div>
      )}
      {props.state.phase === 'playing' && props.state.game === 'batteries' && (
        <div
          data-side={dock.x === 3 ? 'left' : 'right'}
          className={`deposit-label absolute top-[85.5%] -translate-x-1/2 pointer-events-none text-[10px] font-bold ${
            me?.carried.length ? 'rounded bg-lime px-2 py-0.5 text-[#152018]' : 'text-lime'
          }`}
          style={{ left: `${(X + dock.x * T) / 9.6}%` }}
          data-loaded={!!me?.carried.length}
        >
          {me?.carried.length ? t.dropHere : t.deposit}
        </div>
      )}
      {props.state.game === 'batteries' &&
        props.state.phase === 'playing' &&
        dock.remainingMs <= 2500 && (
          <div
            data-side={dock.nextX === 3 ? 'left' : 'right'}
            className="deposit-label absolute top-[85.5%] -translate-x-1/2 pointer-events-none whitespace-nowrap rounded bg-[#3f3528] px-1.5 text-[10px] font-bold text-[#ffe1a4]"
            style={{ left: `${(X + dock.nextX * T) / 9.6}%` }}
          >
            {t.nextDock} · {Math.ceil(dock.remainingMs / 1000)}
          </div>
        )}
      {props.state.phase === 'playing' && props.state.game === 'doors' && me && stage && canAct && (
        <div
          className="clue-label absolute top-1 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-lg border border-lime/40 bg-[#17211bee] px-3 py-1 text-[11px] text-[#b9c8a8]"
          dir={props.lang === 'ar' ? 'rtl' : 'ltr'}
        >
          {stage.clue === null ? t.rememberClue : t.clue}
          {stage.clue !== null && (
            <b className="text-[22px] leading-none text-lime">{SYMBOLS[stage.clue]}</b>
          )}
          {props.state.vote?.selected === 1 &&
            props.state.serverTime - me.doorStageAt < CONFIG.doorSwapMs && (
              <small>⇄ {t.doorsMoving}</small>
            )}
          <span dir="ltr" className="font-mono text-[9px] text-muted">
            {me.doorStage + 1} / 3
          </span>
        </div>
      )}
      <div className="touch-controls hidden absolute inset-0 pointer-events-none">
        <div
          className="steer-area absolute bottom-[9%] left-[3.5%] w-[86px] h-[86px] sm:w-[98px] sm:h-[98px] pointer-events-auto touch-none select-none grid place-items-center"
          role="group"
          aria-label={props.lang === 'ar' ? 'عصا الحركة' : 'Movement joystick'}
          onPointerDown={startStick}
          onContextMenu={(e) => e.preventDefault()}
          onPointerMove={move}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
        >
          <div className={`joystick ${arenaStyles.pad} relative size-full rounded-full grid place-items-center`}>
            {[0, 90, 180, 270].map((angle) => (
              <ChevronUp
                aria-hidden="true"
                key={angle}
                style={{ transform: `rotate(${angle}deg)` }}
              />
            ))}
            <span ref={knob} className={arenaStyles.knob}>
              <i />
            </span>
          </div>
        </div>
        <button
          className={`touch-dash ${arenaStyles.dash} absolute bottom-[11%] right-[3.5%] w-[72px] h-[72px] sm:w-[78px] sm:h-[78px] rounded-full pointer-events-auto touch-none flex flex-col items-center justify-center`}
          data-charging={canAct && !dashAvailable}
          data-bonus={bonusReady ? (useBonus ? 'use' : 'held') : undefined}
          data-confirmed={canAct && !dashAvailable && !predicting}
          disabled={!dashAvailable || inDash}
          onPointerDown={(e) => {
            e.preventDefault();
            void triggerDash();
          }}
          onClick={(e) => {
            if (e.detail === 0) void triggerDash();
          }}
          aria-label={useBonus ? t.bonus : t.dash}
        >
          <svg className={arenaStyles.charge} aria-hidden="true" viewBox="0 0 100 100">
            <circle
              cx="50"
              cy="50"
              r="46"
              pathLength="100"
              strokeDasharray="100"
              strokeDashoffset={
                dashAvailable
                  ? 0
                  : canAct
                    ? Math.min(
                        100,
                        (100 * (readyAt - props.state.serverTime)) / CONFIG.dashCooldown,
                      )
                    : 100
              }
            />
          </svg>
          <Zap size={26} fill="currentColor" />
          <small>{canAct && !dashAvailable ? `${dashWait}s`
            : useBonus ? (props.lang === 'ar' ? 'إضافي' : 'Bonus') : t.dash}</small>
          {bonusReady && (
            <b className={arenaStyles.extra} dir="ltr">
              +1
            </b>
          )}
        </button>
      </div>
    </div>
  );
}
