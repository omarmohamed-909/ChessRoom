import Showcase from '../Showcase';
import { podiumOrder } from '../podium';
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
  const lineup = podiumOrder(playing);
  const tied = playing.filter((p) => p.score === topScore).length > 1;
  const roundCols =
    state.history.length === 1
      ? 'grid-cols-[minmax(0,320px)] justify-center'
      : state.history.length === 2
        ? 'grid-cols-1 sm:grid-cols-2 max-w-[540px]'
        : state.history.length > 3
          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 max-w-[960px]'
          : 'grid-cols-1 sm:grid-cols-3 max-w-[760px]';

  return (
    <main className="results-page text-center py-10 sm:py-14 min-h-[calc(100vh-190px)]">
      <span className="inline-block text-[10px] font-bold tracking-[2px] text-lime uppercase">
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

      <h1 className="text-[32px] sm:text-[44px] font-extrabold my-4">
        {state.phase === 'finished' ? t.finished : t.cancelled}
        <span className="text-lime">.</span>
      </h1>

      {state.phase === 'finished' ? (
        <>
          <p className="text-[13px] text-muted leading-relaxed">
            {state.history.length === 3
              ? t.finishHint
              : lang === 'ar'
                ? `${num(state.history.length, 'ar')} ${state.history.length === 1 ? 'جولة' : 'جولات'}. قوانينكم. فوضاكم.`
                : `${state.history.length} ${state.history.length === 1 ? 'round' : 'rounds'}. Your rules. Your chaos.`}
          </p>

          <Showcase kind="podium" actors={lineup} ar={lang === 'ar'}>
            {lineup.map((p) => (
              <Avatar key={p.id} color={COLORS[p.color]} skin={p.skin} size={90} />
            ))}
          </Showcase>
          <div
            dir="ltr"
            className="flex flex-wrap items-stretch justify-center mt-3 mb-6 mx-auto max-w-[980px]"
          >
            {lineup.map((p) => {
              const rank = p.rank;
              const isFirst = rank === 1;
              return (
                <div
                  key={p.id}
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  className={`relative flex flex-col items-center min-w-[88px] w-[14%] mx-[.47%] mb-1 px-1 py-2 rounded-xl border-b-2 border-[var(--player-color)] ${isFirst ? 'bg-[#34293c]' : 'bg-white/5'}`}
                  style={{ '--player-color': COLORS[p.color] } as CSSProperties}
                >
                  {p.score === topScore && (
                    <Crown size={15} className="absolute top-2 end-2 text-[#e5c16e]" />
                  )}

                  <b
                    dir="ltr"
                    className={`mt-2 font-display text-[10px] font-bold rounded-full px-2.5 py-0.5 ${
                      isFirst
                        ? 'bg-lime text-[#16210e]'
                        : 'border border-white/15 bg-white/10 text-[#d6dae4]'
                    }`}
                  >
                    #{rank}
                  </b>
                  <strong className="mt-1 max-w-full break-all text-sm text-[var(--player-color)]">
                    {p.name}
                    {p.bot && (
                      <em className="not-italic ms-1.5 rounded-full border border-purple/40 bg-purple/15 px-1.5 py-0.5 text-[9px] font-bold text-purple">
                        {t.botTag}
                      </em>
                    )}
                  </strong>
                  <span className="mt-1.5 text-xs text-[var(--player-color)] font-semibold">
                    {p.score} {t.points}
                  </span>
                </div>
              );
            })}
          </div>

          <div className={`results-breakdown grid gap-3 mx-auto my-7 ${roundCols}`}>
            {state.history.map((r, i) => (
              <div key={i} className="glass-panel relative rounded-xl p-4 text-start">
                <span className="block font-mono text-[10px] text-muted mb-2.5">0{i + 1}</span>
                <strong className="block text-[13px]">{games[r.game].title}</strong>
                <p className="mt-2 text-[11px] text-lime">
                  {r.standings
                    .filter((p) => p.rank === 1)
                    .map((p) => p.name)
                    .join(' & ')}
                </p>
                <Trophy size={15} className="absolute top-4 end-4 text-[#d2b373]" />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 mt-7">
            {isHost && (
              <button
                className="btn btn-lg btn-primary"
                onClick={() => void command({ type: 'rematch' })}
              >
                <RotateCcw size={19} />
                {t.rematch}
              </button>
            )}
            <button
              className="btn btn-lg btn-secondary"
              onClick={() => downloadResultCard(state, lang)}
            >
              <Download size={18} />
              {t.share}
            </button>
            {onOpenStats && (
              <button className="btn btn-lg btn-secondary" onClick={onOpenStats}>
                <Trophy size={17} />
                {t.stats}
              </button>
            )}
            <button className="btn text-muted hover:text-ink" onClick={() => void leave()}>
              {t.leave}
            </button>
          </div>

          <small className="save-status inline-flex items-center gap-1.5 text-[10px] text-muted mt-6">
            {state.saved === 'pending' ? (
              <LoaderCircle size={14} className="spin" />
            ) : (
              <Check size={14} className="text-lime" />
            )}{' '}
            {state.saved === 'saved' ? t.saved : state.saved === 'local' ? t.local : t.pending}
          </small>
        </>
      ) : (
        <>
          <p className="text-[13px] text-muted leading-relaxed">
            {errorText(state.reason || '', lang)}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 mt-7">
            {isHost && (
              <button className="btn btn-primary" onClick={() => void command({ type: 'rematch' })}>
                {t.rematch}
              </button>
            )}
            <button className="btn btn-secondary" onClick={() => void leave()}>
              {t.backHome}
            </button>
          </div>
        </>
      )}
    </main>
  );
}
