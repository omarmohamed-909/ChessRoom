'use client';
import { useEffect, useRef, useState } from 'react';
import {
  BATTERY_TRAPS,
  batteryDock,
  COLORS,
  CONFIG,
  GAMES,
  REWARDS,
  type RewardSkin,
  safeZone,
  ZONE_GRACE,
  SYMBOLS,
  advancePosition,
  normalize,
  trapPhase,
  voteZone,
  type Snapshot,
} from '@chaos/shared';
import type { GameSocket } from '../lib/client';
import { arenaPalette, paintArena } from './arenaScenery';
import { playSfx, tone } from '../lib/audio';
import { words, type Lang } from '../lib/i18n';
import { Zap, MoveUpRight } from 'lucide-react';
import arenaStyles from './arena3d.module.css';
export { tone };
export type Settings = { sound: boolean; music: boolean; motion: boolean; mute: boolean };
type Props = {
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
    arenaMount = useRef<HTMLDivElement>(null),
    playerLabels = useRef(new Map<string, HTMLSpanElement>()),
    localLabel = useRef<HTMLSpanElement>(null),
    current = useRef(props),
    control = useRef({ x: 0, y: 0 }),
    sendDirection = useRef<() => void>(() => {}),
    dashSignal = useRef(0),
    stickPointer = useRef<number | null>(null),
    [stick, setStick] = useState({ x: 0, y: 0 }),
    [ready, setReady] = useState(false);
  current.current = props;
  const t = words[props.lang],
    me = props.state.players.find((p) => p.id === props.playerId);
  async function triggerDash() {
    const p = current.current,
      me = p.state.players.find((x) => x.id === p.playerId);
    if (!p.socket?.connected || !me || !me.alive || !['vote', 'playing'].includes(p.state.phase))
      return;
    if (p.state.serverTime < me.dashReadyAt && me.bonus === 0) return;
    dashSignal.current++;
    if (p.settings.sound) playSfx('dash');
    await p.onDash();
  }
  const dashAction = useRef(triggerDash);
  dashAction.current = triggerDash;
  useEffect(() => {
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
        .then((module) => module.onlineArena(host, abort.signal, fallback))
        .then((view) => {
          if (!disposed) online = view;
        })
        .catch(fallback);
    }
    const keys = new Set<string>();
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const keydown = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code))
        e.preventDefault();
      keys.add(e.code);
      if (!e.repeat && /^(Arrow|Key[WASD])/.test(e.code)) sendDirection.current();
      if (e.code === 'Space' && !e.repeat) void dashAction.current();
    };
    const keyup = (e: KeyboardEvent) => {
        if (keys.delete(e.code) && /^(Arrow|Key[WASD])/.test(e.code)) sendDirection.current();
      },
      blur = () => {
        keys.clear();
        stickPointer.current = null;
        control.current = { x: 0, y: 0 };
        setStick({ x: 0, y: 0 });
        sendDirection.current();
      };
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', blur);
    class InputLoop {
      seq = 0;
      seen = 0;
      phase = '';
      dashSeen = 0;
      localDash = 0;
      lastWarning = 0;
      lastVoteZone: 0 | 1 | null = null;
      dashDirection = { x: 0, y: 1 };
      predicted = { x: 6, y: 4 };
      pending: { seq: number; x: number; y: number }[] = [];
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
      send() {
        const { state, playerId, socket } = current.current;
        const p = state.players.find(player => player.id === playerId);
        if (!p || !socket?.connected) return;
        const { active, dir } = this.direction(p);
        if (!active) return;
        this.seq = Math.max(this.seq, p.lastSeq) + 1;
        socket.volatile.emit('input', { ...dir, seq: this.seq, matchId: state.matchId, round: state.round });
        this.pending.push({ ...dir, seq: this.seq });
        if (this.pending.length > 30) this.pending.shift();
      }
      update(delta: number) {
        const { state, playerId, settings } = current.current,
          p = state.players.find((p) => p.id === playerId);
        if (!p) return;
        const reduceMotion = settings.motion || motionPreference.matches;
        const dt = Math.min(delta / 1000, 0.05);
        const serverNow =
          state.serverTime +
          (this.seen === state.serverTime ? Math.min(Date.now() - this.receivedAt, 500) : 0);
        if (this.seen !== state.serverTime) {
          this.receivedAt = Date.now();
          this.seen = state.serverTime;
          this.seq = Math.max(this.seq, p.lastSeq);
          const phase = `${state.matchId}:${state.round}:${state.phase}`;
          if (phase !== this.phase) {
            this.phase = phase;
            this.pending = [];
            this.localDash = 0;
            this.lastVoteZone = null;
            this.positions.clear();
          }
          this.pending = this.pending.filter((input) => input.seq > p.lastSeq);
          let reconciled = { x: p.x, y: p.y };
          for (const input of this.pending)
            reconciled = advancePosition(reconciled, input, 0.05, serverNow < p.dashUntil);
          this.predicted = reconciled;
        }
        const { active, dir } = this.direction(p);
        if (this.dashSeen !== dashSignal.current) {
          this.dashSeen = dashSignal.current;
          this.localDash = serverNow + CONFIG.dashMs;
          this.dashDirection = dir.x || dir.y ? dir : normalize(p.faceX, p.faceY);
        }
        const dashing = serverNow < Math.max(p.dashUntil, this.localDash);
        if (active) {
          const move = dashing
            ? serverNow < this.localDash
              ? this.dashDirection
              : { x: p.dashX, y: p.dashY }
            : dir;
          this.predicted = advancePosition(this.predicted, move, dt, dashing);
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
    // Send transitions immediately and refresh held inputs independently of GPU frame rate.
    sendDirection.current = () => input.send();
    const heartbeat = window.setInterval(sendDirection.current, 50);
    const board = mount.current?.parentElement;
    if (board) board.dataset.inputReady = 'true';
    let previous = performance.now();
    function tick(time: number) {
      if (disposed || fallbackStarted) return;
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
              labels: playerLabels.current,
            })
          ) {
            if (!shown) {
              shown = true;
              setReady(true);
            }
            const next = frame.state.playlist?.[frame.state.round + 1];
            if (next && frame.state.phase === 'roundResults') online.prepare(next);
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
          create() {
            for (const kind of GAMES) {
              const texture = this.textures.createCanvas('arena-' + kind, 960, 600);
              if (!texture) continue;
              paintArena(texture.context, kind);
              texture.refresh();
            }
            this.scenery = this.add.image(0, 0, 'arena-tiles').setOrigin(0);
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
            if (this.scenery.texture.key !== backdrop) this.scenery.setTexture(backdrop);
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
            for (const person of [...state.players].sort((a, b) => a.y - b.y)) {
              if (!person.playing || !person.alive) continue;
              const target = person.id === playerId ? input.predicted : person;
              let display = input.positions.get(person.id);
              if (!display) {
                display = { x: target.x, y: target.y };
                input.positions.set(person.id, display);
              }
              const factor = person.id === playerId ? 1 : 1 - Math.exp(-delta / 65);
              const moving = Math.hypot(target.x - display.x, target.y - display.y) > 0.004;
              display.x += (target.x - display.x) * factor;
              display.y += (target.y - display.y) * factor;
              const px = X + display.x * T,
                py = Y + display.y * T,
                inDash = serverNow < person.dashUntil || (person.id === playerId && dashing),
                stride =
                  !reduceMotion && moving && !inDash ? Math.sin(time / 80 + person.color) : 0,
                bob = reduceMotion ? 0 : inDash ? -5 : -Math.abs(stride) * 3,
                color = Number.parseInt(COLORS[person.color].slice(1), 16);
              g.fillStyle(0x000000, 0.25);
              g.fillEllipse(px, py + 15, 35, 13);
              if (person.id === playerId) {
                g.lineStyle(2, 0xffffff, 0.65);
                g.strokeEllipse(px, py + 15, 45, 18);
              }
              if (inDash) {
                const vector =
                  person.id === playerId && serverNow < input.localDash
                    ? input.dashDirection
                    : { x: person.dashX, y: person.dashY };
                g.lineStyle(reduceMotion ? 3 : 5, color, 0.75);
                for (const offset of [-7, 7]) {
                  const ax = px - vector.y * offset,
                    ay = py - 8 + vector.x * offset;
                  g.lineBetween(
                    ax - vector.x * 16,
                    ay - vector.y * 16,
                    ax - vector.x * (reduceMotion ? 25 : 53),
                    ay - vector.y * (reduceMotion ? 25 : 53),
                  );
                }
              }
              g.fillStyle(color);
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
              if (state.game === 'batteries') {
                person.carried.forEach((value, i) => {
                  g.fillStyle(value === 2 ? 0xffd16a : 0xb9ff66);
                  g.fillRoundedRect(px - 10 + i * 8, py + 2 + bob, 6, 8, 2);
                });
              }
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
              if (person.skin === 'sprout') {
                g.lineStyle(3, 0xb9ff66);
                g.lineBetween(px, py - 28 + bob, px, py - 40 + bob);
                g.fillStyle(0xb9ff66);
                g.fillEllipse(px - 5, py - 38 + bob, 12, 6);
                g.fillEllipse(px + 6, py - 42 + bob, 12, 6);
              }
              if (person.skin === 'crown') {
                g.fillStyle(0xffd16a);
                g.fillTriangle(px - 15, py - 32, px - 13, py - 44, px, py - 30);
                g.fillTriangle(px - 6, py - 30, px, py - 48, px + 6, py - 30);
                g.fillTriangle(px, py - 30, px + 14, py - 44, px + 15, py - 32);
                g.fillRect(px - 14, py - 34, 28, 6);
              }
              if (person.skin === 'headphones') {
                g.lineStyle(5, 0xab9dff);
                g.strokeEllipse(px, py - 17, 34, 28);
                g.fillStyle(0xab9dff);
                g.fillRoundedRect(px - 20, py - 17, 8, 15, 3);
                g.fillRoundedRect(px + 13, py - 17, 8, 15, 3);
              }
              if (person.skin === 'ninja') {
                g.fillStyle(0x27343f);
                g.fillRect(px - 15, py - 22, 30, 7);
                g.fillTriangle(px + 15, py - 21, px + 28, py - 27, px + 23, py - 13);
              }
              const hatY = py - 29 + bob;
              if (person.skin === 'paws') {
                for (const side of [-1, 1]) {
                  g.fillStyle(0x241938);
                  g.fillTriangle(px+side*18,hatY+6,px+side*18,hatY-13,px+side*3,hatY);
                  g.fillStyle(0xff5582);
                  g.fillTriangle(px+side*15,hatY+1,px+side*15,hatY-7,px+side*8,hatY);
                }
              }
              if (person.skin === 'chef') {
                g.fillStyle(0xfff5fc);
                for (const x of [-9, 0, 9]) g.fillCircle(px+x,hatY-(x ? 7 : 11),8);
                g.fillStyle(0xff3864);
                g.fillRoundedRect(px-13,hatY-2,26,5,2);
              }
              if (person.skin === 'pharaoh') {
                g.fillStyle(0xffce45);
                g.fillRoundedRect(px-19,hatY-4,38,10,4);
                for (const side of [-1,1]) {
                  for (let j=0;j<6;j++) {
                    g.fillStyle(j%2 ? 0x036b86 : 0xffce45);
                    g.fillRect(px+side*18-3,hatY+3+j*4,7,4);
                  }
                }
                g.fillStyle(0x27e0ca);
                g.fillEllipse(px,hatY,8,13);
              }
              if (person.skin === 'orbit') {
                g.fillStyle(0x9865ff);
                g.fillCircle(px,hatY-7,10);
                g.lineStyle(3,0x4ce9de);
                g.strokeEllipse(px,hatY-7,33,8);
                g.fillStyle(0xff962e);
                g.fillCircle(px+15,hatY-9,3);
              }
              if (person.skin === 'bunny') {
                for (const side of [-1,1]) {
                  g.fillStyle(0xfff5fc);
                  g.fillEllipse(px+side*9,hatY-6,11,23);
                  g.fillStyle(0xff699f);
                  g.fillEllipse(px+side*9,hatY-6,5,16);
                }
              }
              if (!person.connected) {
                g.lineStyle(2, 0xff987a);
                g.strokeCircle(px, py - 8, 26);
              }
              if (person.skin in REWARDS) {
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
            if (p.playing && p.alive) {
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
          fps: { target: 60 },
        });
      });
    }
    return () => {
      disposed = true;
      window.clearInterval(heartbeat);
      sendDirection.current = () => {};
      if (board) delete board.dataset.inputReady;
      cancelAnimationFrame(frameId);
      abort.abort();
      game?.destroy(true);
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', blur);
    };
  }, []);
  function move(e: React.PointerEvent<HTMLDivElement>) {
    if (stickPointer.current !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect(),
      x = e.clientX - rect.left - rect.width / 2,
      y = e.clientY - rect.top - rect.height / 2,
      travel = Math.max(1, Math.min(rect.width, rect.height) * 0.32),
      dir = Math.hypot(x, y) < travel * 0.12 ? { x: 0, y: 0 } : normalize(x / travel, y / travel);
    control.current = dir;
    setStick({ x: dir.x * travel, y: dir.y * travel });
  }
  function release(e: React.PointerEvent<HTMLDivElement>) {
    if (stickPointer.current !== e.pointerId) return;
    stickPointer.current = null;
    control.current = { x: 0, y: 0 };
    setStick({ x: 0, y: 0 });
    sendDirection.current();
  }
  const canAct =
    me?.playing &&
    me.eligible &&
    me.alive &&
    me.finishedAt === null &&
    ['vote', 'playing'].includes(props.state.phase);
  const dashWait = Math.max(0, Math.ceil(((me?.dashReadyAt ?? 0) - props.state.serverTime) / 1000));
  const dashAvailable = canAct && (dashWait === 0 || me.bonus > 0);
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
      {!ready && (
        <div className="board-loading absolute inset-0 flex items-center justify-center gap-2.5 bg-[#111713] text-xs text-lime">
          <span className="spin w-6 h-6 rounded-full border-2 border-lime/30 border-t-lime" />
          {t.connecting}
        </div>
      )}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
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
              className={
                p.id === props.playerId
                  ? 'player-label local-player absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap flex flex-col items-center rounded-[5px] border border-[#ccf59e] bg-[#172019ed] px-1.5 text-[clamp(8px,0.85vw,11px)] font-extrabold leading-snug !text-[#f4ffdb] z-[1]'
                  : 'player-label absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap flex flex-col items-center text-[clamp(7px,0.8vw,11px)] [text-shadow:0_2px_4px_#000]'
              }
              style={{
                left: p.id === props.playerId ? undefined : `${(X + p.x * T) / 9.6}%`,
                top: p.id === props.playerId ? undefined : `${(Y + p.y * T - 48) / 6}%`,
                color: COLORS[p.color],
              }}
            >
              {!props.settings.mute && p.emoji && p.emojiUntil > props.state.serverTime ? (
                <b className="emoji-bubble absolute bottom-full mb-2 rounded-lg bg-[#eff2e7] p-1 text-[22px] [text-shadow:none]">
                  {p.emoji}
                </b>
              ) : null}
              {p.id === props.playerId ? t.you : p.name}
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
          {feedback.kind === 'deposit' ? `${t.banked} +${feedback.value}` : t[feedback.kind]}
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
          className="joystick absolute bottom-[9%] left-[3.5%] w-[86px] h-[86px] sm:w-[98px] sm:h-[98px] rounded-full border border-[#c7e5a060] bg-[#101b1466] pointer-events-auto touch-none grid place-items-center"
          role="group"
          aria-label={props.lang === 'ar' ? 'عصا الحركة' : 'Movement joystick'}
          onPointerDown={(e) => {
            if (!canAct || stickPointer.current !== null) return;
            stickPointer.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            move(e);
            sendDirection.current();
          }}
          onPointerMove={move}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
        >
          <span
            className="w-12 h-12 rounded-full border border-[#d1eab570] bg-[#cee6b533] grid place-items-center text-[#d1eab5] pointer-events-none"
            style={{ transform: `translate(${stick.x}px,${stick.y}px)` }}
          >
            <MoveUpRight size={22} />
          </span>
        </div>
        <button
          className={`touch-dash absolute bottom-[11%] right-[3.5%] w-[68px] h-[68px] sm:w-[74px] sm:h-[74px] rounded-full border-2 border-lime/50 bg-[#334e23cc] text-lime pointer-events-auto touch-none flex flex-col items-center justify-center ${
            dashAvailable ? 'opacity-100 shadow-[0_0_24px_#b9f56d2a]' : 'opacity-50'
          }`}
          disabled={!dashAvailable}
          onPointerDown={(e) => {
            e.preventDefault();
            void triggerDash();
          }}
          aria-label={t.dash}
        >
          <Zap size={26} />
          <small className="text-[9px] mt-0.5">
            {canAct && !dashAvailable ? `${dashWait}s` : t.dash}
          </small>
          {me && me.bonus > 0 && (
            <b className="absolute -right-1 -top-1 rounded-full bg-purple text-[#241a38] px-1.5 py-0.5 text-[10px]">
              +1
            </b>
          )}
        </button>
      </div>
    </div>
  );
}
