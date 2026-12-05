import type { CSSProperties } from 'react';
import { Check, Crown, Download, LoaderCircle, RotateCcw, Trophy } from 'lucide-react';
import { COLORS } from '@chaos/shared';
import { errorText } from '../../lib/i18n';
import { downloadResultCard } from '../../lib/resultCard';
import Avatar from '../Avatar';
import { num, type RoomProps } from './types';

export default function ResultsScreen({
  lang,
  t,
  games,
  state,
  isHost,
  command,
  leave,
  onOpenStats,
}: RoomProps & { onOpenStats?: () => void }) {
  const playing = [...state.players].filter((p) => p.playing).sort((a, b) => b.score - a.score);
  const topScore = Math.max(0, ...playing.map((p) => p.score));
  const tied = playing.filter((p) => p.score === topScore).length > 1;

  return (
    <main className="results-page">
      <span className="results-eyebrow">
        {state.phase !== 'finished'
          ? lang === 'ar'
            ? 'الماتش اتوقف'
            : 'Match interrupted'
          : tied
            ? lang === 'ar'
              ? 'صدارة مشتركة'
              : 'Joint champions'
            : lang === 'ar'
              ? 'بطل الأوضة'
              : 'Room champion'}
      </span>
      <h1>
        {state.phase === 'finished' ? t.finished : t.cancelled}
        <span className="accent">.</span>
      </h1>
      {state.phase === 'finished' ? (
        <>
          <p>
            {state.history.length === 3
              ? t.finishHint
              : lang === 'ar'
                ? `${num(state.history.length, 'ar')} ${state.history.length === 1 ? 'جولة' : 'جولات'}. قوانينكم. فوضاكم.`
                : `${state.history.length} ${state.history.length === 1 ? 'round' : 'rounds'}. Your rules. Your chaos.`}
          </p>
          <div className="podium">
            {playing.map((p) => {
              const rank = 1 + playing.filter((o) => o.score > p.score).length;
              return (
                <div
                  key={p.id}
                  className={`podium-player ${rank === 1 ? 'first' : ''}`}
                  style={{ '--player-color': COLORS[p.color] } as CSSProperties}
                >
                  {p.score === topScore && <Crown size={27} />}
                  <Avatar color={COLORS[p.color]} skin={p.skin} size={rank === 1 ? 134 : 100} />
                  <b className="podium-rank" dir="ltr">
                    #{rank}
                  </b>
                  <strong>
                    {p.name}
                    {p.bot && <em className="bot-pill">{t.botTag}</em>}
                  </strong>
                  <span>
                    {p.score} {t.points}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="results-breakdown" data-rounds={state.history.length}>
            {state.history.map((r, i) => (
              <div key={i}>
                <span>0{i + 1}</span>
                <strong>{games[r.game].title}</strong>
                <p>
                  {r.standings
                    .filter((p) => p.rank === 1)
                    .map((p) => p.name)
                    .join(' & ')}
                </p>
                <Trophy size={16} />
              </div>
            ))}
          </div>
          <div className="results-buttons">
            {isHost && (
              <button
                className="button primary large"
                onClick={() => void command({ type: 'rematch' })}
              >
                <RotateCcw size={19} />
                {t.rematch}
              </button>
            )}
            <button
              className="button secondary large"
              onClick={() => downloadResultCard(state, lang)}
            >
              <Download size={18} />
              {t.share}
            </button>
            {onOpenStats && (
              <button className="button secondary large" onClick={onOpenStats}>
                <Trophy size={17} />
                {t.stats}
              </button>
            )}
            <button className="button ghost" onClick={() => void leave()}>
              {t.leave}
            </button>
          </div>
          <small className="save-status">
            {state.saved === 'pending' ? (
              <LoaderCircle size={14} className="spin" />
            ) : (
              <Check size={14} />
            )}{' '}
            {state.saved === 'saved' ? t.saved : state.saved === 'local' ? t.local : t.pending}
          </small>
        </>
      ) : (
        <>
          <p>{errorText(state.reason || '', lang)}</p>
          <div className="results-buttons">
            {isHost && (
              <button className="button primary" onClick={() => void command({ type: 'rematch' })}>
                {t.rematch}
              </button>
            )}
            <button className="button secondary" onClick={() => void leave()}>
              {t.backHome}
            </button>
          </div>
        </>
      )}
    </main>
  );
}
