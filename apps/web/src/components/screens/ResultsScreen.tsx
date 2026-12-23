import Showcase from '../Showcase';
import { podiumOrder } from '../podium';
import type { CSSProperties } from 'react';
import { Check, Crown, Download, LoaderCircle, LogOut, RotateCcw, Trophy } from 'lucide-react';
import { COLORS } from '@chaos/shared';
import { errorText } from '../../lib/i18n';
import { downloadResultCard } from '../../lib/resultCard';
import { matchMoment } from '../../lib/matchMoment';
import { Portrait } from './PlayerPanel';
import Image from 'next/image';
import { arenaCovers as covers } from './arenaCovers';
import s from './Match.module.css';
import { num, type RoomProps } from './types';

export default function ResultsScreen({
  lang,
  t,
  games,
  state,
  identity,
  isHost,
  command,
  leave,
  onOpenStats,
}: RoomProps & { onOpenStats?: () => void }) {
  const ar = lang === 'ar';
  const playing = [...state.players].filter((p) => p.playing).sort((a, b) => b.score - a.score);
  const topScore = Math.max(0, ...playing.map((p) => p.score));
  const lineup = podiumOrder(playing);
  const tied = playing.filter((p) => p.score === topScore).length > 1;
  const finished = state.phase === 'finished';
  return (
    <main className={`results-page ${s.results}`} data-finished={finished}>
      <header>
        <Image src="/characters/trophy.webp" width={62} height={62} unoptimized alt="" />
        <div>
          <h1>
            {finished ? t.finished : t.cancelled}
            <span>.</span>
          </h1>
          {finished && (
            <p>
              {t.code} <bdi>{state.code}</bdi> · {t.players} {num(playing.length, lang)}
            </p>
          )}
        </div>
        {finished && (
          <small className="save-status">
            {state.saved === 'saved' || state.saved === 'local' ? (
              <Check size={16} />
            ) : (
              <LoaderCircle className="spin" size={16} />
            )}
            {state.saved === 'saved' ? t.saved : state.saved === 'local' ? t.local : t.pending}
          </small>
        )}
      </header>
      {finished ? (
        <>
          <div className={s.finale}>
            <div className={s.stage}>
              <Showcase kind="podium" actors={lineup} ar={lang === 'ar'}>
                {lineup.map((p) => (
                  <Portrait key={p.id} skin={p.skin} size={90} />
                ))}
              </Showcase>
            </div>
            <section className={s.ranks}>
              <h2>
                <Crown size={19} />
                {tied
                  ? ar
                    ? 'صدارة مشتركة'
                    : 'Joint champions'
                  : ar
                    ? 'الترتيب النهائي'
                    : 'Final standings'}
              </h2>
              {lineup
                .slice()
                .sort((a, b) => a.rank - b.rank)
                .map((p) => (
                  <div
                    key={p.id}
                    data-first={p.rank === 1}
                    style={{ '--player': COLORS[p.color] } as CSSProperties}
                  >
                    <b dir="ltr">#{p.rank}</b>
                    <Portrait skin={p.skin} size={43} />
                    <strong title={p.name}>
                      <bdi>{p.name}</bdi>
                    </strong>
                    {p.id === identity?.id && <small>{t.you}</small>}
                    {p.bot && <em>{t.botTag}</em>}
                    <span>
                      {num(p.score, lang)} <small>{t.points}</small>
                    </span>
                  </div>
                ))}
            </section>
          </div>
          <div className={s.moment}>
            <strong>{ar ? 'لقطة الماتش' : 'Match highlight'}</strong>
            <p className="match-moment">{matchMoment(state, lang)}</p>
          </div>
          {!isHost && (
            <p className={s.rematchHint} role="status">
              <RotateCcw size={16} aria-hidden="true" />
              {ar ? 'خليك في الأوضة. المضيف يقدر يبدأ ماتش تاني.' : 'Stay in the room. The host can start a rematch.'}
            </p>
          )}
          <div className={s.actions}>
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
            <button className={`btn btn-lg ${s.exit}`} onClick={() => void leave()}>
              <LogOut size={18} aria-hidden="true" />
              {t.leave}
            </button>
          </div>

          <section className={s.summary}>
            <h2>
              <Trophy size={18} />
              {ar ? 'أبطال الجولات' : 'Round winners'}
            </h2>
            <div className={`results-breakdown ${s.rounds}`}>
              {state.history.map((r, i) => {
                const entry = r.standings.find((p) => p.id === identity?.id);
                return (
                  <div key={i}>
                    <Image src={covers[r.game]} unoptimized alt="" />
                    <div>
                      <small>
                        {t.round} {num(i + 1, lang)}
                      </small>
                      <h3>{games[r.game].title}</h3>
                      <p>
                        <Crown size={14} />
                        <bdi>
                          {r.standings
                            .filter((p) => p.rank === 1)
                            .map((p) => p.name)
                            .join(' & ')}
                        </bdi>
                      </p>
                      {entry && (
                        <span>
                          {t.you} <bdi dir="ltr">+{num(entry.points, lang)}</bdi> {t.points}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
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
