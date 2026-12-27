import Showcase from '../Showcase';
import { podiumOrder } from '../podium';
import { useState, type CSSProperties } from 'react';
import dynamic from 'next/dynamic';
import { matchMVPs, type Highlight } from '../../lib/matchHighlights';
import extras from './Highlights.module.css';
import { Check, Crown, Download, LoaderCircle, LogOut, Play, RotateCcw, Trophy } from 'lucide-react';
import { COLORS, danceFor, leadingTeam, teamTotals } from '@chaos/shared';
import { TeamMark, teamName, teamColors } from './TeamMark';
import { TeamScore } from './TeamScore';
import { byTeam } from '../../lib/teams';
import { errorText } from '../../lib/i18n';
import { downloadResultCard } from '../../lib/resultCard';
import { matchMoment, podiumPlayers } from '../../lib/matchMoment';
import { Portrait } from './PlayerPanel';
import Image from 'next/image';
import { arenaCovers as covers } from './arenaCovers';
import s from './Match.module.css';
import { num, type RoomProps } from './types';

const HighlightDialog = dynamic(() => import('./HighlightDialog'), { ssr: false });
const TournamentTable = dynamic(() => import('./TournamentTable'));
const celebrations = ['spin', 'bow', 'hop'] as const;
const danceCrown = { twirl: 'spin', shuffle: 'bow', bounce: 'hop' } as const;

export default function ResultsScreen({
  lang,
  t,
  games,
  state,
  identity,
  isHost,
  command,
  leave,
  invite,
  copied,
  onOpenStats,
  clip,
}: RoomProps & { onOpenStats?: () => void; clip: Highlight | null }) {
  const [replaying, setReplaying] = useState(false);
  const ar = lang === 'ar';
  const playing = [...podiumPlayers(state)].sort((a, b) => b.score - a.score);
  const connected = state.players.filter((p) => p.connected);
  const alone = !state.training && connected.length < (state.teamSize ? 2 * state.teamSize : 2);
  const totals = state.teamSize && teamTotals(playing);
  const winner = totals ? leadingTeam(totals) : null;
  const teamOrder = byTeam(winner);
  const backToTeams = isHost && state.teamSize && !state.tournament && (
    <button className="btn btn-secondary" disabled={state.saved === 'pending'}
      onClick={() => void command({ type: 'teamLobby', matchId: state.matchId })}>
      {ar ? 'تعديل الفرق' : 'Edit teams'}
    </button>
  );
  const requests = connected.filter((p) => !p.bot && p.id !== state.hostId && p.rematchRequested);
  const requested = requests.some((p) => p.id === identity?.id);
  const topScore = Math.max(0, ...playing.map((p) => p.score));
  const mvps = matchMVPs(state);
  const seed = state.matchId?.charCodeAt(0) || 0;
  const lineup = podiumOrder(playing).map((p, i) => {
    const dance = danceFor(p.flair);
    return { ...p, celebration: dance === 'auto' ? celebrations[(seed + i) % celebrations.length] : danceCrown[dance] };
  });
  const pushRounds = state.history.filter((r) => r.game === 'push');
  const tied = playing.filter((p) => p.score === topScore).length > 1;
  const finished = state.phase === 'finished';
  const matchXp = state.finalists?.find(p => p.id === identity?.id)?.matchXp;
  return (
    <main className={`results-page ${s.results}`} data-finished={finished}>
      <header>
        <Image src="/characters/trophy.webp" width={62} height={62} unoptimized alt="" />
        <div>
          <h1>
            {finished ? state.tournament ? ar ? 'نتيجة الماتش' : 'Match result' : t.finished : t.cancelled}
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
      {state.tournament && (
        <TournamentTable state={state} identity={identity} lang={lang} isHost={isHost} command={command} />
      )}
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
                {totals ? winner
                  ? ar ? `الفريق ${teamName(winner, lang)} كسب` : `${teamName(winner, lang)} team wins`
                  : ar ? 'تعادل الفريقين' : 'Team draw'
                : state.tournament ? ar ? 'ترتيب الماتش' : 'Match standings' : tied
                  ? ar
                    ? 'صدارة مشتركة'
                    : 'Joint champions'
                  : ar
                    ? 'الترتيب النهائي'
                    : 'Final standings'}
              </h2>
              {totals && <TeamScore totals={totals} lang={lang} />}
              {lineup
                .slice()
                .sort(totals ? (a, b) => teamOrder(a, b) || b.score - a.score : (a, b) => a.rank - b.rank)
                .map((p) => (
                  <div
                    key={p.id}
                    data-first={p.rank === 1}
                    style={{ '--player': p.team ? teamColors[p.team] : COLORS[p.color] } as CSSProperties}
                  >
                    <b dir="ltr">{p.team ? <TeamMark team={p.team} /> : '#' + p.rank}</b>
                    <Portrait skin={p.skin} size={43} />
                    <strong title={p.name}>
                      <bdi>{p.name}</bdi>
                    </strong>
                    {p.id === identity?.id && <small>{t.you}</small>}
                    {p.bot && <em>{t.botTag}</em>}
                    {pushRounds.length > 0 && (
                      <small className={s.knockouts} data-match-ko>
                        {ar ? 'طرد' : 'KO'} {num(pushRounds.reduce((total, r) =>
                          total + (r.standings.find((q) => q.id === p.id)?.knockouts ?? 0), 0), lang)}
                      </small>
                    )}
                    <span>
                      {num(p.score, lang)} <small>{t.points}</small>
                    </span>
                  </div>
                ))}
            </section>
          </div>
          <div className={s.moment}>
            <div className={extras.awards}>
              {mvps.map(p => (
                <div
                  className={extras.mvp}
                  data-mvp
                  data-celebration={lineup.find(a => a.id === p.id)?.celebration}
                  key={p.id}
                >
                  <Crown size={16} aria-hidden />
                  <strong>{ar ? 'نجم الماتش' : 'MVP'}</strong>
                  <bdi style={{ color: p.team ? teamColors[p.team] : COLORS[p.color] }}>{p.name}</bdi>
                  <span>{num(p.score, lang)} {t.points}</span>
                  <span>{state.teamSize ? ar ? 'مركز أول فردي' : 'Individual firsts'
                    : ar ? 'جولات كسبها' : 'Round wins'} {num(p.wins, lang)}</span>
                  {!!p.knockouts && <span>{ar ? 'طرد' : 'KOs'} {num(p.knockouts, lang)}</span>}
                  {!!p.passes && <span>{ar ? 'تمريرات' : 'Passes'} {num(p.passes, lang)}</span>}
                </div>
              ))}
              <p className="match-moment">{matchMoment(state, lang)}</p>
              {matchXp && (state.saved === 'saved' || state.saved === 'local') && (
                <button className={s.matchXp} onClick={onOpenStats} data-match-xp={matchXp}>
                  <bdi dir="ltr">+{num(matchXp, lang)} XP</bdi>
                  {ar ? 'خبرة الماتش · شوف التحديات' : 'Match XP · View challenges'}
                </button>
              )}
            </div>
            {clip && (
              <button className={extras.watch} data-watch-clip onClick={() => setReplaying(true)}>
                <Play size={16} fill="currentColor" />
                {ar ? 'شوف لقطة الماتش' : 'Watch highlight'}
              </button>
            )}
          </div>
          {replaying && clip && (
            <HighlightDialog ar={ar} clip={clip} title={games[clip.frames[0].game].title} onClose={() => setReplaying(false)} />
          )}
          {!state.tournament && (!isHost || alone || requests.length > 0) && (
            <p className={s.rematchHint} role="status">
              <RotateCcw size={16} aria-hidden="true" />
              {isHost ? (
                alone && state.teamSize ? (
                  ar ? 'كمّل الفريقين عشان تعيد الماتش.' : 'Fill both teams to play again.'
                ) : alone ? (
                  ar ? (
                    'محتاج لاعب تاني عشان تعيد الماتش.'
                  ) : (
                    'Invite another player for a rematch.'
                  )
                ) : (
                  <span>
                    {ar ? 'عايزين نعيدها معاك' : 'Ready for a rematch'} ·{' '}
                    {requests.map((p, i) => (
                      <bdi key={p.id}>
                        {i ? ' · ' : ''}
                        {p.name}
                      </bdi>
                    ))}
                  </span>
                )
              ) : requested ? (
                ar ? (
                  'طلبك وصل للمضيف. استنى هنا لحد ما يبدأ.'
                ) : (
                  'The host can see your request. Stay here to play again.'
                )
              ) : ar ? (
                'المضيف هو اللي يبدأ الماتش التاني.'
              ) : (
                'The host starts the next match.'
              )}
            </p>
          )}
          <div className={s.actions}>
            {backToTeams}
            {state.tournament ? null : isHost && alone ? (
              <button className="btn btn-lg btn-primary" onClick={() => void invite()}>
                {copied ? t.copied : t.invite}
              </button>
            ) : isHost ? (
              <button
                className="btn btn-lg btn-primary"
                onClick={() => void command({ type: 'rematch', matchId: state.matchId })}
              >
                <RotateCcw size={19} />
                {t.rematch}
              </button>
            ) : (
              <button
                className={`btn btn-lg ${requested ? 'btn-secondary' : 'btn-primary'}`}
                aria-pressed={requested}
                onClick={() =>
                  void command({
                    type: 'requestRematch',
                    matchId: state.matchId,
                    requested: !requested,
                  })
                }
              >
                {requested ? <Check size={18} /> : <RotateCcw size={18} />}
                {requested
                  ? ar
                    ? 'الغِ الطلب'
                    : 'Cancel request'
                  : ar
                    ? 'اطلب إعادة'
                    : 'Request rematch'}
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
                const scores = state.teamSize && teamTotals(r.standings);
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
                        {scores ? <TeamScore totals={scores} lang={lang} compact /> : <bdi>
                          {r.standings
                            .filter((p) => p.rank === 1)
                            .map((p) => p.name)
                            .join(' & ')}
                        </bdi>}
                      </p>
                      {entry && (
                        <span>
                          {t.you} <bdi dir="ltr">+{num(entry.points, lang)}</bdi> {t.points}
                          {r.game === 'coins' && <> · {ar ? 'ذهب' : 'Gold'} {num(entry.value, lang)}</>}
                          {(r.game === 'ice' || r.game === 'laser' || r.game === 'meteors') &&
                            <> · {(entry.value / 1000).toFixed(1)} {ar ? 'ث' : 's'}</>}
                          {r.game === 'racing' && <> · {ar ? 'لفات' : 'Laps'} {Math.floor(entry.value / 300000)}/3</>}
                          {entry.knockouts != null && (
                            <> · {ar ? 'طرد' : 'KO'} {num(entry.knockouts, lang)}</>
                          )}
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
            {backToTeams}
            {isHost && !state.tournament && !state.teamSize && (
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
