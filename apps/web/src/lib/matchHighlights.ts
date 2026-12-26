import type { PublicPlayer, Snapshot } from '@chaos/shared';
import { podiumPlayers } from './matchMoment';

export function matchMVPs(state: Pick<Snapshot, 'history' | 'finalists' | 'players'>) {
  const stats = podiumPlayers(state)
    .map((p) => {
      let wins = 0,
        knockouts = 0,
        passes = 0;
      for (const r of state.history) {
        const row = r.standings.find((q) => q.id === p.id);
        if (row?.rank === 1) wins++;
        knockouts += row?.knockouts ?? 0;
        passes += row?.passes ?? 0;
      }
      return { ...p, wins, knockouts, passes };
    })
    .sort((a, b) => b.score - a.score || b.wins - a.wins);
  return stats.filter((p) => p.score === stats[0].score && p.wins === stats[0].wins);
}

type Kind =
  | 'pass'
  | 'ko'
  | 'blast'
  | 'out'
  | 'finish'
  | 'survive'
  | NonNullable<PublicPlayer['feedback']>['kind'];
type Person = Pick<PublicPlayer, 'color' | 'name' | 'id'>;
export type ArenaEvent = {
  kind: Kind;
  actor: Person;
  target?: Person;
  at: number;
  priority: number;
};
export type Highlight = { frames: Snapshot[]; event: ArenaEvent };

export const eventLabels: Record<Kind, [string, string]> = {
  coin: ['لمّ عملة', 'found a coin'],
  steal: ['سرق عملات', 'stole coins'],
  robbed: ['اتسرق', 'lost coins'],
  checkpoint: ['عدّى الحاجز', 'cleared a checkpoint'],
  lava: ['وقع في الفخ', 'hit a trap'],
  frozen: ['سيطر على التلج', 'held the ice'],
  scorched: ['خرج من الجولة', 'was eliminated'],
  pass: ['مرّر القنبلة لـ', 'passed to'],
  ko: ['طرد', 'knocked out'],
  blast: ['انفجرت فيه القنبلة', 'got blasted'],
  out: ['خرج من الحلبة', 'is out'],
  finish: ['فتح آخر باب', 'cleared the last door'],
  survive: ['كسب الجولة', 'won the round'],
  deposit: ['سلّم البطاريات', 'delivered batteries'],
  lostBattery: ['وقعت منه البطارية', 'lost a battery'],
  wrongDoor: ['اختار الباب الغلط', 'picked the wrong door'],
  correctDoor: ['فتح الباب الصح', 'picked the right door'],
  gapCleared: ['عدّى الفجوة', 'jumped the gap'],
  fellThrough: ['وقع في الفجوة', 'fell through'],
};

export function arenaEvents(prev: Snapshot, s: Snapshot) {
  const events: ArenaEvent[] = [];
  if (
    prev.phase !== 'playing' ||
    prev.matchId !== s.matchId ||
    prev.round !== s.round ||
    prev.game !== s.game ||
    (s.phase !== 'playing' && s.phase !== 'roundResults') ||
    s.serverTime <= prev.serverTime ||
    s.serverTime - prev.serverTime > 400
  )
    return events;
  const fresh = (at: number) => at >= prev.serverTime && at <= s.serverTime;
  const b = s.bomb;
  if (s.game === 'bomb' && b && prev.bomb) {
    // A pass and a blast can fall between the same two broadcasts. A new
    // deal clears passedAt, but both participants keep the contact time.
    const exploded = b.blastAt && fresh(b.blastAt) && b.blastAt !== prev.bomb.blastAt;
    const actor = s.players.find((p) => p.color === prev.bomb?.holder);
    const passedAt = exploded ? actor?.push?.hitAt : b.passedAt;
    const target = s.players.find((p) => p.color === (exploded ? b.blastColor : b.holder));
    if (
      actor &&
      target &&
      passedAt &&
      fresh(passedAt) &&
      passedAt !== prev.bomb.passedAt &&
      actor.push?.hitAt === passedAt &&
      target.push?.hitAt === passedAt &&
      actor !== target &&
      actor.roundValue > (prev.players.find((p) => p.id === actor.id)?.roundValue ?? Infinity)
    )
      events.push({
        kind: 'pass',
        at: passedAt,
        actor,
        target,
        priority: prev.endsAt - passedAt < 1200 ? 95 : 65,
      });
  }
  for (const p of s.players) {
    if (!p.playing || !p.eligible) continue;
    const old = prev.players.find((q) => q.id === p.id);
    if (!old?.alive || !old.eligible) continue;
    if (!p.alive && p.eliminatedAt !== null && fresh(p.eliminatedAt)) {
      const actor = s.game === 'push' ? s.players.find((q) => q.color === p.push?.by) : undefined;
      if (actor)
        events.push({
          kind: 'ko',
          actor,
          target: p,
          at: p.eliminatedAt,
          priority: 90 + Math.min(5, actor.roundValue),
        });
      else if (s.game === 'bomb' && b?.blastColor === p.color && b.blastAt && fresh(b.blastAt))
        events.push({ kind: 'blast', actor: p, at: b.blastAt, priority: 60 });
      else
        events.push({
          kind: s.game === 'tiles' ? 'fellThrough' : 'out',
          actor: p,
          at: p.eliminatedAt,
          priority: 40,
        });
    } else if (p.finishedAt !== null && old.finishedAt === null && fresh(p.finishedAt)) {
      events.push({ kind: 'finish', actor: p, at: p.finishedAt, priority: 80 });
    } else if (p.feedback && p.feedback.at !== old.feedback?.at && fresh(p.feedback.at)) {
      const { kind, at, value } = p.feedback;
      events.push({
        kind,
        actor: p,
        at,
        priority: kind === 'deposit' ? 70 + Math.min(6, value) : kind === 'gapCleared' ? 55 : 35,
      });
    }
  }
  return events.sort((a, b) => b.priority - a.priority);
}

// Retain references to a short window of immutable network frames, never a video or a match log.
export class HighlightRecorder {
  private recent: Snapshot[] = [];
  private id: string | null = null;
  best: Highlight | null = null;
  observe(s: Snapshot | null, hidden = false): ArenaEvent[] {
    if (
      !s ||
      !s.matchId ||
      s.matchId !== this.id ||
      s.phase === 'lobby' ||
      s.phase === 'cancelled'
    ) {
      this.recent = [];
      this.best = null;
      this.id = s?.matchId ?? null;
    }
    if (!s || !s.matchId || hidden || (s.phase !== 'playing' && s.phase !== 'roundResults')) {
      this.recent = [];
      return [];
    }
    const last = this.recent.at(-1);
    if (last && last.round === s.round && last.game === s.game && last.serverTime >= s.serverTime)
      return [];
    if (
      !last ||
      last.round !== s.round ||
      last.game !== s.game ||
      s.serverTime - last.serverTime > 400
    ) {
      this.recent = s.phase === 'playing' ? [s] : [];
      return [];
    }
    const events = arenaEvents(last, s);
    const end = s.phase === 'roundResults';
    const frame = end ? { ...s, phaseStartedAt: last.phaseStartedAt, endsAt: last.endsAt } : s;
    this.recent.push(frame);
    while (this.recent.length > 26 || this.recent[0].serverTime < s.serverTime - 1600)
      this.recent.shift();
    let event: ArenaEvent | undefined = events[0];
    if (!event && end && !this.best) {
      const winner = s.history.at(-1)?.standings.find((p) => p.rank === 1);
      const actor = s.players.find((p) => p.id === winner?.id);
      if (actor) event = { kind: 'survive', actor, at: s.phaseStartedAt, priority: 1 };
    }
    if (
      event &&
      event.priority >= (this.best?.event.priority ?? 0) &&
      s.serverTime - this.recent[0].serverTime >= 180
    ) {
      this.best = { event, frames: this.recent.slice() };
    } else if (
      this.best &&
      this.best.frames.at(-1) === last &&
      s.serverTime - this.best.event.at <= 600 &&
      this.best.frames.length < 36
    ) {
      this.best.frames.push(frame);
    }
    if (end) this.recent = [];
    return events;
  }
}
