import { Bomb, Swords, ArrowDown } from 'lucide-react';
import { COLORS } from '@chaos/shared';
import { eventLabels, type ArenaEvent } from '../../lib/matchHighlights';
import s from './Highlights.module.css';

export function EventCaption({ event, ar }: { event: ArenaEvent; ar: boolean }) {
  const { actor, target, kind } = event;
  const Icon = kind === 'pass' || kind === 'blast' ? Bomb : kind === 'ko' ? Swords : ArrowDown;
  return (
    <span className={s.caption} data-event={kind}>
      <Icon size={15} aria-hidden />
      <bdi style={{ color: COLORS[actor.color] }}>{actor.name}</bdi>
      {eventLabels[kind][ar ? 0 : 1]}
      {target && <bdi style={{ color: COLORS[target.color] }}>{target.name}</bdi>}
    </span>
  );
}
