import { useLayoutEffect, useState } from 'react';
import type { Snapshot, PublicPlayer } from '@chaos/shared';
import type { SubscribeSnapshots } from '../lib/client';
import { BLAST_FLIGHT_MS, BLAST_LIVE_MS } from './bombEffects';

export const FALL_MS = 460;
export type RoundClip = {
  game: 'push' | 'bomb';
  frames: Snapshot[];
  start: number;
  end: number;
  duration: number;
  attacker?: PublicPlayer;
  victim: PublicPlayer;
};

// Buffer references to the last ~1.5s of the existing 15 Hz stream. No video,
// additional packets or replayed inputs are needed.
export function finishClip(history: Snapshot[], result: Snapshot): RoundClip | null {
  const end = result.phaseStartedAt;
  const last = history.at(-1);
  if (
    !last ||
    last.game !== result.game ||
    result.phase !== 'roundResults' ||
    last.matchId !== result.matchId ||
    last.round !== result.round ||
    end - last.serverTime > 250 ||
    result.serverTime - end > 300
  )
    return null;
  if (result.game === 'bomb') {
    const bomb = result.bomb;
    if (bomb?.blastAt !== end || bomb.holder !== -1) return null;
    const victim = result.players.find((p) => p.color === bomb.blastColor && !p.alive);
    if (!victim || !last.players.some((p) => p.id === victim.id && p.alive)) return null;
    let first = history.length - 1;
    while (
      first > 0 &&
      history[first].serverTime > end - 220 &&
      history[first].serverTime - history[first - 1].serverTime < 250
    )
      first--;
    const start = Math.max(end - 220, history[first].serverTime);
    if (end - start < 80) return null;
    const final: Snapshot = {
      ...result,
      phase: 'playing',
      phaseStartedAt: last.phaseStartedAt,
      endsAt: last.endsAt,
      serverTime: end,
    };
    return {
      game: 'bomb',
      frames: [...history.slice(first), final],
      start,
      end,
      victim,
      duration: BLAST_LIVE_MS + 2 * (end - start + BLAST_FLIGHT_MS),
    };
  }
  if (result.game !== 'push') return null;
  const exits = result.players.filter(
    (p) => p.push && p.eligible && p.eliminatedAt !== null && Math.abs(end - p.eliminatedAt) < 100,
  );
  const victim = exits.find((p) => p.push?.by !== undefined) ?? exits[0];
  if (!victim) return null;
  const hit = victim.push!.hitAt;
  const attacker = result.players.find((p) => p.color === victim.push!.by);
  // Only the uninterrupted footage around the hit matters. A stall during
  // arena startup or an earlier exchange shouldn't suppress a later replay.
  let first = history.length - 1;
  while (
    first > 0 &&
    history[first].serverTime > hit - 210 &&
    history[first].serverTime - history[first - 1].serverTime < 250
  )
    first--;
  const complete = attacker && history[first].serverTime < hit && end - hit <= 900;
  const start = complete ? Math.max(history[first].serverTime, hit - 210) : end;
  const final: Snapshot = {
    ...result,
    phase: 'playing',
    phaseStartedAt: last.phaseStartedAt,
    serverTime: end,
  };
  return {
    game: 'push',
    frames: [...history.slice(first), final],
    start,
    end,
    victim,
    attacker: complete ? attacker : undefined,
    duration: Math.min(1550, (end - start) * 2) + FALL_MS,
  };
}

export function playbackAt(clip: RoundClip, elapsed: number) {
  const { frames, start, end, duration } = clip;
  const travel = duration - FALL_MS;
  // Show the real explosion first. Only the rendering clock rewinds.
  const now =
    clip.game === 'bomb'
      ? elapsed < BLAST_LIVE_MS
        ? end + elapsed
        : start + (elapsed - BLAST_LIVE_MS) / 2
      : elapsed >= travel
        ? end + elapsed - travel
        : start + ((end - start) * Math.max(0, elapsed)) / travel;
  let i = frames.length - 1;
  while (i > 0 && frames[i].serverTime > now) i--;
  const a = frames[i],
    b = frames[i + 1];
  if (!b) return { state: a, serverNow: now };
  const t = (now - a.serverTime) / Math.max(1, b.serverTime - a.serverTime);
  const players = a.players.map((p, index) => {
    const q = b.players[index];
    if (!p.alive || q?.id !== p.id) return p;
    return { ...p, x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
  });
  return { state: { ...a, players }, serverNow: now };
}

export function useRoundClip(
  state: Snapshot,
  clock: number,
  reduced: boolean,
  subscribeSnapshots: SubscribeSnapshots,
) {
  const [clip, setClip] = useState<RoundClip | null>(null);
  const { game, matchId, round } = state;
  useLayoutEffect(() => {
    setClip(null);
    if (reduced || (game !== 'push' && game !== 'bomb')) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const list: Snapshot[] = [];
    return subscribeSnapshots((next) => {
      if (!next || next.matchId !== matchId || next.round !== round || next.game !== game) return;
      if (motion.matches || document.hidden) {
        list.length = 0;
        setClip(null);
      } else if (next.phase === 'playing') {
        if ((list.at(-1)?.serverTime ?? -Infinity) < next.serverTime) list.push(next);
        if (list.length > (game === 'bomb' ? 8 : 24)) list.shift();
      } else if (next.phase === 'roundResults' && list.length) {
        setClip(finishClip(list, next));
        list.length = 0;
      }
    });
  }, [matchId, game, round, reduced, subscribeSnapshots]);
  return clip &&
    state.phase === 'roundResults' &&
    clip.end === state.phaseStartedAt &&
    clock - clip.end < clip.duration
    ? clip
    : null;
}

// Preserve outgoing momentum and add a short upward kick before gravity takes over.
export function pushFall(p: PublicPlayer, age: number) {
  const t = Math.max(0, age) / 1000;
  const x = p.x - 6,
    z = p.y - 4;
  const speed = Math.hypot(x, z) || 1;
  return {
    x: p.x + t * ((2.1 * x) / speed + 0.36 * (p.push?.x ?? 0)),
    y: p.y + t * ((2.1 * z) / speed + 0.36 * (p.push?.y ?? 0)),
    height: 3.2 * t - 24 * t * t,
    spin: (x < 0 ? -1 : 1) * t * 8.6,
  };
}
