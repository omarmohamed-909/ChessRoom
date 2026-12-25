import { useEffect, useState } from 'react';
import type { Snapshot } from '@chaos/shared';
import { HighlightRecorder, type ArenaEvent, type Highlight } from '../lib/matchHighlights';
import { playCrowd, prepareCrowd, stopCrowd } from '../lib/audio';

type View = { id: string | null; round: number; feed: ArenaEvent[]; clip: Highlight | null };
const empty: View = { id: null, round: -1, feed: [], clip: null };
export function useMatchHighlights(state: Snapshot | null, sound: boolean) {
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
  useEffect(() => {
    const events = recorder.observe(state, document.hidden);
    if (!state?.matchId || state.phase === 'cancelled' || state.phase === 'lobby') {
      setView(empty);
      return;
    }
    const { matchId, round } = state;
    if (state.phase === 'finished') {
      setView((old) =>
        old.id === matchId && old.clip === recorder.best
          ? old
          : { id: matchId, round, feed: [], clip: recorder.best },
      );
      return;
    }
    if (!events.length) return;
    if (sound) {
      const kind = events[0].kind;
      if (['wrongDoor', 'lostBattery', 'fellThrough', 'blast', 'out'].includes(kind))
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
  }, [state, recorder, sound]);
  return view.id === id && state?.round === view.round ? view : empty;
}
