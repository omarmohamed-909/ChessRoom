import { useCallback, useEffect, useState } from 'react';
import type { Snapshot } from '@chaos/shared';
import type { SnapshotObserver, SubscribeSnapshots } from '../lib/client';
import { HighlightRecorder, type ArenaEvent, type Highlight } from '../lib/matchHighlights';
import { playCrowd, prepareCrowd, stopCrowd } from '../lib/audio';

type View = { id: string | null; round: number; feed: ArenaEvent[]; clip: Highlight | null };
const empty: View = { id: null, round: -1, feed: [], clip: null };
export function useMatchHighlights(
  state: Snapshot | null,
  sound: boolean,
  subscribeSnapshots: SubscribeSnapshots,
) {
  const [recorder] = useState(() => new HighlightRecorder());
  const [view, setView] = useState<View>(empty);
  const id = state?.matchId;
  useEffect(() => {
    if (!sound || !id) return;
    prepareCrowd();
    function quiet() {
      if (document.hidden) stopCrowd();
    }
    document.addEventListener('visibilitychange', quiet);
    return () => {
      stopCrowd();
      document.removeEventListener('visibilitychange', quiet);
    };
  }, [id, sound]);
  const observe = useCallback<SnapshotObserver>((next) => {
    const events = recorder.observe(next, document.hidden);
    if (!next?.matchId || next.phase === 'cancelled' || next.phase === 'lobby') {
      setView(empty);
      return;
    }
    const { matchId, round } = next;
    if (next.phase === 'finished') {
      const clip = recorder.best;
      setView((old) =>
        old.id === matchId && old.clip === clip
          ? old
          : { id: matchId, round, feed: [], clip },
      );
      return;
    }
    if (!events.length) return;
    if (sound) {
      const kind = events[0].kind;
      if (['coin', 'robbed', 'frozen'].includes(kind)) return;
      if (['wrongDoor', 'lostBattery', 'fellThrough', 'blast', 'out', 'lava'].includes(kind))
        playCrowd('laugh');
      else if (kind !== 'pass' || events[0].priority >= 95) playCrowd('cheer');
    }
    const items = events.filter((e) =>
      ['pass', 'ko', 'out', 'blast', 'fellThrough'].includes(e.kind),
    );
    if (items.length)
      setView((old) => ({
        id: matchId,
        round,
        clip: null,
        feed: [...items, ...(old.id === matchId && old.round === round ? old.feed : [])].slice(
          0,
          2,
        ),
      }));
  }, [recorder, sound]);
  useEffect(() => subscribeSnapshots(observe), [subscribeSnapshots, observe]);
  return view.id === id && state?.round === view.round ? view : empty;
}
