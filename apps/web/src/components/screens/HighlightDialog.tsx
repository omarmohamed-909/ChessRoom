'use client';
import { useEffect, useRef, useState } from 'react';
import { Bomb, Pause, Play, RotateCcw, X } from 'lucide-react';
import {
  BATTERY_TRAPS,
  COLORS,
  SYMBOLS,
  batteryDock,
  pushRadius,
  safeZone,
  trapPhase,
  type Snapshot,
} from '@chaos/shared';
import type { Highlight } from '../../lib/matchHighlights';
import { paintArena } from '../arenaScenery';
import { Portrait } from './PlayerPanel';
import { EventCaption } from './EventCaption';
import s from './Highlights.module.css';

const x = (v: number) => 96 + 64 * v,
  y = (v: number) => 44 + 64 * v;
function drawFloor(c: CanvasRenderingContext2D, frame: Snapshot, now: number, actor: string) {
  const elapsed = now - frame.phaseStartedAt;
  c.lineWidth = 5;
  switch (frame.game) {
    case 'push': {
      const radius = pushRadius(elapsed) * 64;
      for (const fraction of [1, 0.88, 0.53, 0.21]) {
        c.beginPath();
        c.arc(480, 300, radius * fraction, 0, Math.PI * 2);
        c.fillStyle = fraction === 1 ? '#302545' : '#181b38';
        c.fill();
        c.strokeStyle = fraction === 1 ? '#ff9f60' : '#44deee55';
        c.stroke();
      }
      break;
    }
    case 'zone': {
      const z = safeZone(elapsed, frame.vote?.selected ?? 0);
      c.fillStyle = '#89fa6555';
      c.strokeStyle = '#baff69';
      c.beginPath();
      c.rect(x(z.x - z.halfWidth), y(z.y - z.halfHeight), 128 * z.halfWidth, 128 * z.halfHeight);
      c.fill();
      c.stroke();
      break;
    }
    case 'tiles':
      for (const tile of frame.tiles)
        if (tile.fallsAt > now) {
          c.fillStyle = tile.fallsAt - now < 1000 ? '#fe7548' : '#7951bf';
          c.fillRect(x(tile.x) + 2, y(tile.y) + 2, 60, 60);
        }
      break;
    case 'doors': {
      const stage = frame.players.find((p) => p.id === actor)?.doorStage ?? 0;
      c.font = 'bold 48px sans-serif';
      c.textAlign = 'center';
      frame.doors[Math.min(stage, 2)]?.symbols.forEach((symbol, i) => {
        const dx = x(3 + i * 3);
        c.fillStyle = ['#c19dff', '#ffcc73', '#ff9271'][i];
        c.fillRect(dx - 44, 56, 88, 110);
        c.fillStyle = '#2c1944';
        c.fillText(SYMBOLS[symbol], dx, 128);
      });
      break;
    }
    case 'batteries':
      c.fillStyle = '#b7ff6b77';
      c.fillRect(x(batteryDock(elapsed).x - 1.5), y(6.5), 192, 77);
      for (const trap of BATTERY_TRAPS) {
        c.beginPath();
        c.arc(x(trap.x), y(trap.y), 27, 0, Math.PI * 2);
        c.strokeStyle = { active: '#ff6f6a', warning: '#ffd871', safe: '#48d6ce' }[
          trapPhase(elapsed, trap.offset)
        ];
        c.stroke();
      }
      for (const b of frame.batteries)
        if (b.active) {
          c.fillStyle = b.value === 2 ? '#ffcb61' : '#b9ff66';
          c.fillRect(x(b.x) - 10, y(b.y) - 14, 20, 28);
          c.fillRect(x(b.x) - 5, y(b.y) - 18, 10, 5);
        }
  }
}

// This viewer never mounts the game input loop, sockets, physics or a second WebGL context.
export default function HighlightDialog({
  clip,
  ar,
  title,
  onClose,
}: {
  clip: Highlight;
  ar: boolean;
  title: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const actors = useRef(new Map<string, HTMLDivElement>());
  const [playing, setPlaying] = useState(true);
  const [ended, setEnded] = useState(false);
  const offset = useRef(0);
  const seek = useRef<HTMLInputElement>(null);
  const draw = useRef<(ms: number) => void>(() => {});
  const { frames, event } = clip;
  const start = frames[0].serverTime,
    duration = frames[frames.length - 1].serverTime - start + 440;
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    const c = canvas.current!.getContext('2d')!;
    const background = document.createElement('canvas');
    background.width = 960;
    background.height = 600;
    paintArena(background.getContext('2d')!, frames[0].game);
    draw.current = (ms) => {
      offset.current = ms;
      if (seek.current) seek.current.value = String(Math.round(ms));
      const now = start + ms;
      let i = frames.length - 1;
      while (i > 0 && frames[i].serverTime > now) i--;
      const a = frames[i],
        b = frames[i + 1];
      const t = b ? (now - a.serverTime) / (b.serverTime - a.serverTime) : 0;
      c.drawImage(background, 0, 0);
      drawFloor(c, a, now, event.actor.id);
      for (const [id, el] of actors.current) {
        const p = a.players.find((q) => q.id === id);
        const age = p?.eliminatedAt != null ? now - p.eliminatedAt : 0;
        const hidden = !p || !p.eligible || (!p.alive && (p.eliminatedAt === null || age >= 430));
        if (el.hidden !== hidden) el.hidden = hidden;
        if (!p || el.hidden) continue;
        const q = b?.players.find((q) => q.id === id);
        const blend =
          q && p.doorStage === q.doorStage && Math.hypot(q.x - p.x, q.y - p.y) < 2 ? t : 0;
        const px = x(p.x + ((q?.x ?? p.x) - p.x) * blend);
        const py = y(p.y + ((q?.y ?? p.y) - p.y) * blend);
        const fade = Math.min(1, Math.max(0, age / 430));
        el.style.transform = `translate(${px / 9.6}%,${py / 6}%)`;
        el.style.opacity = String(1 - fade);
        const holder = String(p.color === a.bomb?.holder);
        if (el.dataset.holder !== holder) el.dataset.holder = holder;
        if (
          age > 0 ||
          (id === (event.target ?? event.actor).id && now >= event.at && now - event.at < 400)
        ) {
          const f = age > 0 ? fade : (now - event.at) / 400;
          c.beginPath();
          c.arc(px, py, 34 + 76 * f, 0, Math.PI * 2);
          c.strokeStyle = age > 0 ? '#ff974e' : '#d9ff82';
          c.lineWidth = 12 * (1 - f);
          c.stroke();
        }
      }
    };
    draw.current(offset.current);
    const hide = () => {
      if (document.hidden) setPlaying(false);
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      modal.close();
    };
  }, [frames, event, start]);
  useEffect(() => {
    if (!playing) return;
    let id = 0,
      previous = performance.now();
    function tick(time: number) {
      if (time - previous >= 1000 / 30 - 1) {
        const ms = Math.min(duration, offset.current + Math.min(100, time - previous) * 0.55);
        previous = time;
        draw.current(ms);
        if (ms >= duration) {
          setEnded(true);
          setPlaying(false);
          return;
        }
      }
      id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, duration]);
  return (
    <dialog
      className={s.viewer}
      ref={dialog}
      data-highlight
      aria-label={ar ? 'لقطة الماتش' : 'Match highlight'}
      onCancel={onClose}
    >
      <header>
        <strong>{title}</strong>
        <EventCaption event={event} ar={ar} />
        <button aria-label={ar ? 'إغلاق' : 'Close'} onClick={onClose}>
          <X size={19} />
        </button>
      </header>
      <div className={s.pitch} dir="ltr">
        <canvas ref={canvas} width={960} height={600} />
        {frames[0].players
          .filter((p) => p.playing && p.eligible && p.alive)
          .map((p) => (
            <div
              key={p.id}
              className={s.actor}
              ref={(el) => {
                if (el) actors.current.set(p.id, el);
                else actors.current.delete(p.id);
              }}
              style={{ color: COLORS[p.color] }}
            >
              <span>
                <Portrait skin={p.skin} size={68} />
                <Bomb fill="#29182a" />
              </span>
              <bdi>{p.name}</bdi>
            </div>
          ))}
      </div>
      <footer dir="ltr">
        <button
          aria-label={playing ? (ar ? 'إيقاف مؤقت' : 'Pause') : ar ? 'تشغيل' : 'Play'}
          onClick={() => {
            if (ended) {
              draw.current(0);
              setEnded(false);
            }
            setPlaying(!playing);
          }}
        >
          {playing ? <Pause size={19} /> : ended ? <RotateCcw size={19} /> : <Play size={19} />}
        </button>
        <input
          ref={seek}
          type="range"
          aria-label={ar ? 'موضع اللقطة' : 'Replay position'}
          min={0}
          max={duration}
          defaultValue={0}
          onInput={(e) => {
            const ms = e.currentTarget.valueAsNumber;
            setPlaying(false);
            setEnded(ms === duration);
            draw.current(ms);
          }}
        />
        <b>0.55×</b>
      </footer>
    </dialog>
  );
}
