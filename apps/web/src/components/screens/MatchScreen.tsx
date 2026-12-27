'use client';
import type { useMatchDisplay } from '../useMatchDisplay';
import dynamic from 'next/dynamic';
import {
  Bomb,
  Copy,
  Keyboard,
  LoaderCircle,
  LogOut,
  Maximize,
  Minimize,
  RotateCw,
  Radio,
  Settings2,
  Smile,
  Users,
  Zap,
} from 'lucide-react';
import { BOMB_FUSES, COLORS, GAMES, pointsForRank, pushRadius, sameTeam, teamTotals, voteZone } from '@chaos/shared';
import { TeamMark, teamColors, teamName } from './TeamMark';
import { TeamScore } from './TeamScore';
import type { GameSocket, SubscribeSnapshots } from '../../lib/client';
import { useState, type CSSProperties } from 'react';
import Image from 'next/image';
import { Portrait } from './PlayerPanel';
import { arenaCovers } from './arenaCovers';
import s from './Match.module.css';
import type { Settings } from '../GameBoard';
import { useRoundClip } from '../pushPlayback';
import { BLAST_LIVE_MS } from '../bombEffects';
import { EventCaption } from './EventCaption';
import type { ArenaEvent } from '../../lib/matchHighlights';
import extras from './Highlights.module.css';
import type { RoomProps } from './types';

const GameBoard = dynamic(() => import('../GameBoard'), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 flex items-center justify-center gap-2.5 bg-[#111713] text-xs text-lime">
      <LoaderCircle className="spin" />
    </div>
  ),
});

type Props = RoomProps & {
  subscribeSnapshots: SubscribeSnapshots;
  feed: ArenaEvent[];
  socket: GameSocket | null;
  settings: Settings;
  clock: number;
  remaining: number;
  display: ReturnType<typeof useMatchDisplay>;
  onOpenSettings: () => void;
};

export default function MatchScreen({
  subscribeSnapshots,
  feed,
  lang,
  t,
  games,
  state,
  identity,
  command,
  leave,
  invite,
  socket,
  settings,
  clock,
  remaining,
  display,
  onOpenSettings,
}: Props) {
  const [reacting, setReacting] = useState(false);
  const clip = useRoundClip(state, clock, settings.motion, subscribeSnapshots);
  const reactionLabel = lang === 'ar' ? 'قولها بإيموجي' : 'Say it with a reaction';
  const player = state.players.find((p) => p.id === identity?.id);
  const fuse = state.phase === 'playing' && state.bomb ? BOMB_FUSES[state.vote!.selected] : 0;
  const carrier = fuse ? state.players.find(p => p.color === state.bomb?.holder) : undefined;
  const lastBlast = state.bomb?.blastAt && clock - state.bomb.blastAt < BLAST_LIVE_MS
    ? state.players.find(p => p.color === state.bomb?.blastColor) : undefined;
  const activePlayer = player?.playing && player.eligible && player.alive ? player : undefined;
  function arcadeScore(value: number) {
    if (state.game === 'ice') return (value / 1000).toFixed(1) + (ar ? ' ث' : ' s');
    if (state.game === 'coins') return (ar ? 'ذهب ' : 'Gold ') + value;
    if (state.game === 'racing') return (ar ? 'لفّة ' : 'Lap ') + Math.min(3, 1 + Math.floor(value / 3)) + '/3';
    return null;
  }
  const zone = state.phase === 'vote' && activePlayer ? voteZone(activePlayer) : null;
  const voters =
    state.phase === 'vote'
      ? state.players.filter((p) => p.playing && p.eligible && p.connected)
      : [];
  const fraction = Math.max(
    0,
    Math.min(1, (state.endsAt - clock) / Math.max(1, fuse || state.endsAt - state.phaseStartedAt)),
  );
  const phaseLabel = {
    vote: lang === 'ar' ? 'تصويت' : 'Vote',
    reveal: lang === 'ar' ? 'القاعدة' : 'Rule',
    playing: fuse ? (lang === 'ar' ? 'الفتيل' : 'Fuse') : lang === 'ar' ? 'ثانية' : 'Sec',
    roundResults: lang === 'ar' ? 'النتيجة' : 'Results',
  }[state.phase as 'vote' | 'playing' | 'reveal' | 'roundResults'];
  const playlist = state.playlist?.length ? state.playlist : GAMES;
  const totalRounds = playlist.length;
  const next = playlist[state.round + 1];
  const ar = lang === 'ar';
  const lastPass = lastBlast && feed.find(event =>
    event.kind === 'pass' && event.target?.id === lastBlast.id && clock - event.at < 1200,
  );
  const myRound = state.history.at(-1)?.standings.find((p) => p.id === player?.id);
  const bonus = !!activePlayer?.bonus && activePlayer.finishedAt === null;
  const spendingBonus = bonus && state.phase === 'playing' &&
    state.serverTime >= activePlayer.dashUntil && state.serverTime < activePlayer.dashReadyAt;
  function objective() {
    if (carrier) {
      if (player?.team && carrier.id === player.id)
        return ar ? 'القنبلة معاك! المس خصم بسرعة' : 'Tag an opponent with the bomb!';
      if (player && sameTeam(player, carrier))
        return ar ? 'القنبلة مع زميلك' : 'Your teammate has the bomb';
      if (carrier.id === player?.id) return ar ? 'القنبلة معاك! المس حد بسرعة' : 'You have the bomb! Tag someone!';
      return <>{ar ? 'القنبلة مع ' : 'Bomb on '}<bdi>{carrier.name}</bdi>{activePlayer && (ar ? ' · اهرب!' : ' · Run!')}</>;
    }
    if (!activePlayer) return player?.playing && player.eligible
      ? next ? t.spectating : ar ? 'بتتفرّج على آخر جولة' : 'Watching the final round'
      : t.nextMatch;
    if (state.game === 'doors' && activePlayer.finishedAt !== null) return t.doorsDone;
    if (state.game === 'racing' && activePlayer.finishedAt !== null)
      return ar ? 'وصلت! مستنيين باقي المتسابقين' : 'Finished! Waiting for the other racers';
    if (state.game === 'push' && state.phase === 'playing' &&
        Math.hypot(activePlayer.x-6,activePlayer.y-4) > pushRadius(clock-state.phaseStartedAt)-0.6)
      return ar ? 'قريب من الحافة! ارجع للنص' : 'Edge nearby! Move toward the center';
    if (state.game === 'zone' && activePlayer.outsideZoneSince !== undefined)
      return ar ? 'ارجع للمنطقة الآمنة بسرعة!' : 'Get back inside the safe zone!';
    if (state.practiceGapX !== undefined && clock - state.phaseStartedAt < 5000 &&
        activePlayer.x < state.practiceGapX && Math.abs(activePlayer.y - 3.5) < 0.6)
      return t.firstJump;
    if (state.game === 'batteries' && activePlayer.carried.length === 3)
      return ar ? 'كده تمام! سلّم في المحطة المنوّرة.' : 'Full load! Head to the lit dock.';
    if (spendingBonus) return t.bonusUse;
    if (state.teamSize && state.game === 'push')
      return ar ? 'طلّع الفريق التاني برّه الحلبة!' : 'Knock the other team out!';
    return games[state.game].goal;
  }

  return (
    <main
      className={`match-page ${s.match}`}
      data-match-phase={state.phase}
      data-teams={state.teamSize}
      data-arena={state.game}
    >
      <div className="match-top flex items-center justify-between gap-2.5 sm:gap-4 mb-4 sm:mb-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span className="section-kicker font-mono text-[9px] sm:text-[10px] font-semibold tracking-wider text-[var(--arena-accent)]">
              {t.round} <bdi dir="ltr">0{state.round + 1} / 0{totalRounds}</bdi>
            </span>
            {state.leg ? (
              <span data-cup-leg={state.leg[0]} className="text-[11px] text-[#ffdc89] font-bold">
                {ar ? 'ماتش' : 'Match'} <bdi dir="ltr">{state.leg.join('/')}</bdi>
              </span>
            ) : <span className="inline-flex gap-1" aria-hidden="true">
              {Array.from({ length: totalRounds }, (_, i) => (
                <i
                  key={i}
                  className={`h-1 rounded-full ${
                    i === state.round
                      ? 'w-5 bg-[var(--arena-accent)] shadow-[0_0_10px_var(--arena-accent)]'
                      : i < state.round
                        ? 'w-3.5 bg-[var(--arena-accent)] opacity-55'
                        : 'w-3.5 bg-white/20'
                  }`}
                />
              ))}
            </span>}
          </div>
          <h1 className="mt-1.5 text-[20px] sm:text-[28px] font-extrabold tracking-tight">
            {games[state.game].title}
          </h1>
          {state.phase === 'playing' && state.vote && (
            <p className="mt-1 text-[clamp(10px,1vw,13px)] leading-snug text-[var(--arena-accent)]">
              <span className={s.rulePrefix}>{t.roundRule} · </span>{games[state.game].rules[state.vote.selected]}
            </p>
          )}
        </div>

        <div
          className={s.clock}
          role="timer"
          data-fuse={fuse || undefined}
          aria-label={lang === 'ar' ? 'الوقت المتبقي' : 'Time remaining'}
          data-urgent={remaining <= (fuse ? 2 : 5) && (state.phase === 'playing' || state.phase === 'vote')}
        >
          <svg className={s.dial} aria-hidden="true" viewBox="0 0 72 72">
            <circle cx="36" cy="36" r="32" />
            <circle
              cx="36"
              cy="36"
              r="32"
              pathLength="100"
              strokeDasharray="100"
              strokeDashoffset={100 * (1 - fraction)}
            />
            <circle cx="36" cy="36" r="26" pathLength="120" strokeDasharray="1 4" />
          </svg>
          <b className={s.phaseLabel}>{phaseLabel}</b>
          <i aria-hidden="true" style={{ transform: `scaleX(${fraction})` }} />
          <span>{t[state.phase as 'vote' | 'playing' | 'reveal' | 'roundResults']}</span>
          <strong
            dir="ltr"
            key={state.phase === 'vote' && remaining <= 3 ? remaining : 'clock'}
            className={`font-display text-[21px] sm:text-[28px] min-w-[42px] sm:min-w-[52px] tabular-nums ${
              state.phase === 'vote' && remaining <= 3 ? 'final-tick text-[#ffbf86]' : ''
            }`}
          >
            {remaining.toString().padStart(2, '0')}
            <small className="text-xs text-muted ms-1">s</small>
          </strong>
        </div>

        <div className="flex items-center gap-1 sm:gap-2">
          {display.supported && (
            <button
              className={s.fullscreen}
              onClick={() => (display.full ? display.exit() : void display.enter())}
              aria-label={
                display.full
                  ? lang === 'ar'
                    ? 'الخروج من ملء الشاشة'
                    : 'Exit fullscreen'
                  : lang === 'ar'
                    ? 'ملء الشاشة'
                    : 'Enter fullscreen'
              }
            >
              {display.full ? <Minimize size={18} /> : <Maximize size={18} />}
            </button>
          )}
          <button
            className={s.reactionToggle}
            aria-label={reacting ? t.players : reactionLabel}
            aria-expanded={reacting}
            aria-controls="match-reactions"
            onClick={() => setReacting(!reacting)}
          >
            {reacting ? <Users size={18} /> : <Smile size={19} />}
          </button>
          <button
            className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg text-muted hover:bg-white/10 hover:text-ink transition"
            onClick={onOpenSettings}
            aria-label={t.settings}
          >
            <Settings2 size={20} />
          </button>
          <button
            className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg text-muted hover:bg-white/10 hover:text-ink transition"
            onClick={() => void leave()}
            aria-label={t.leave}
          >
            <LogOut size={19} />
          </button>
        </div>
      </div>

      <div className="match-layout grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_215px] lg:grid-cols-[minmax(0,1fr)_245px] gap-4">
        <section className="arena-panel relative overflow-hidden self-start rounded-[17px] border border-[color-mix(in_srgb,var(--arena-accent)_42%,#171721)] bg-[#151e17] shadow-[0_14px_44px_#00000055]">
          <div className="arena-message flex items-center justify-center gap-2 px-3 py-2.5 sm:py-3.5 min-h-[42px] sm:min-h-[47px] border-b border-white/10 bg-[linear-gradient(115deg,var(--arena-panel),#191c25)] text-[10px] sm:text-xs text-[#f3ebf7]">
            {state.phase === 'vote' ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-lime shadow-[0_0_0_4px_#c6fa6e1f,0_0_10px_#c6fa6e99] shrink-0" />
                {!activePlayer ? t.nextMatch : zone === null ? t.chooseZone
                  : ar ? 'خليك هنا لحد ما الوقت يخلص' : 'Stay here until time runs out'}
                {activePlayer && (
                  <b
                    className="vote-readout shrink-0 text-ink border-s border-white/15 ps-2.5"
                    data-choice={zone ?? 'neutral'}
                    role="status"
                  >
                    {t.yourVote} · {zone === null ? t.noVote : zone === 0 ? 'A' : 'B'}
                  </b>
                )}
              </>
            ) : state.phase === 'reveal' ? (
              <>
                <Zap size={17} className="text-lime" />
                {state.vote?.counts.every((count) => count === 0)
                  ? t.emptyVote
                  : state.vote?.tied
                    ? t.tie
                    : bonus ? t.bonusEarned : state.vote && games[state.game].rules[state.vote.selected]}
              </>
            ) : state.phase === 'roundResults' ? (
              <strong className={s.roundTotal}>
                {myRound ? <>{ar ? 'مجموعك' : 'Your total'} <bdi>{player?.score} {t.points}</bdi></> : t.roundResults}
              </strong>
            ) : (
              <>
                {carrier ? <Bomb size={17} className="text-orange" /> : <Radio size={16} className="text-[var(--arena-accent)]" />}
                {objective()}
                {activePlayer && arcadeScore(activePlayer.roundValue) && (
                  <b data-arcade-score={activePlayer.roundValue} className="vote-readout shrink-0 text-ink border-s border-white/15 ps-2.5">
                    {arcadeScore(activePlayer.roundValue)}
                  </b>
                )}
                {state.phase === 'playing' && state.game === 'batteries' && activePlayer && (
                  <b className="vote-readout shrink-0 text-ink border-s border-white/15 ps-2.5">
                    {t.carrying} {activePlayer.carried.length}/3
                  </b>
                )}
              </>
            )}
          </div>

          {state.phase === 'vote' && (
            <div
              className="vote-labels absolute top-[17%] sm:top-[18%] inset-x-[10%] z-[2] flex justify-around pointer-events-none"
              dir="ltr"
            >
              {([0, 1] as const).map((side) => {
                const count = voters.filter((p) => voteZone(p) === side).length;
                const selected = zone === side;
                return (
                  <div
                    key={side}
                    data-selected={selected}
                    data-side={side}
                    dir={lang === 'ar' ? 'rtl' : 'ltr'}
                    className={`relative overflow-hidden w-[43%] sm:w-[39%] rounded-xl border p-2 sm:p-2.5 flex items-center gap-2 text-[clamp(8px,1vw,13px)] backdrop-blur-md shadow-[0_10px_26px_#00000055] transition duration-200 ${
                      side === 0
                        ? 'text-[#d9ebbf] border-lime/45'
                        : 'text-[#d8cbee] border-purple/45'
                    } ${selected ? 'outline-2 outline-current bg-[#1a1e2bf5] scale-[1.03]' : 'bg-[#131620e0]'}`}
                  >
                    <span className="font-mono text-[10px] rounded border border-current/45 px-1.5 py-0.5 shrink-0">
                      {side === 0 ? 'A' : 'B'}
                      {selected ? ' ✓' : ''}
                    </span>
                    <span>{games[state.game].rules[side]}</span>
                    <b
                      className="vote-count ms-auto font-mono tabular-nums"
                      aria-label={lang === 'ar' ? `عدد الأصوات ${count}` : `Votes: ${count}`}
                    >
                      {count}
                    </b>
                    <i
                      aria-hidden="true"
                      className="absolute inset-s-0 bottom-0 h-[3px] bg-current transition-[width] duration-150"
                      style={{ width: `${(100 * count) / Math.max(1, voters.length)}%` }}
                    />
                  </div>
                );
              })}
            </div>
          )}

          <GameBoard
            clip={clip}
            state={state}
            playerId={identity?.id || ''}
            socket={socket}
            lang={lang}
            settings={settings}
            onDash={async () => {
              const ack = await command(
                {
                  type: 'dash',
                  matchId: state.matchId,
                  round: state.round,
                  phase: state.phase,
                },
                true,
              );
              return ack.ok;
            }}
          />

          {state.phase === 'reveal' && (
            <div
              className={`reveal-overlay absolute inset-x-[20%] top-[50%] -translate-y-1/2 pointer-events-none rounded-2xl border border-white/20 z-[4] isolate overflow-hidden flex flex-col items-center justify-center p-2 sm:p-4 text-center shadow-xl ${
                state.vote!.selected === 1 ? 'bg-[#211b36eb]' : 'bg-[#16241deb]'
              }`}
              data-choice={state.vote!.selected}
            >
              <i
                aria-hidden="true"
                className="reveal-ring absolute -z-10 w-[48%] aspect-square rounded-full border-2 border-[#eee9ff30]"
              />
              <span className={s.winningRule}>
                {t.reveal} · {state.vote!.selected === 0 ? 'A' : 'B'}
              </span>
              <h2
                className={`text-[15px] sm:text-[24px] font-bold my-1.5 ${
                  state.vote!.selected === 1 ? 'text-[#d6bcff]' : 'text-lime'
                }`}
              >
                {games[state.game].rules[state.vote!.selected]}
              </h2>
              <div className="flex gap-4 font-mono" dir="ltr">
                <b
                  className={`rounded-lg px-4 py-2 text-lime ${
                    state.vote!.selected === 0
                      ? 'border-2 border-lime bg-white/12'
                      : 'border border-lime/40'
                  }`}
                >
                  A {state.vote!.counts[0]}
                </b>
                <b
                  className={`rounded-lg px-4 py-2 text-purple ${
                    state.vote!.selected === 1
                      ? 'border-2 border-purple bg-white/12'
                      : 'border border-purple/40'
                  }`}
                >
                  B {state.vote!.counts[1]}
                </b>
              </div>
              {bonus ? (
                <p className={s.earned} role="status">
                  <Zap size={16} fill="currentColor" />
                  {t.bonusEarned}
                </p>
              ) : null}
            </div>
          )}

          {!clip && !lastBlast && (state.phase === 'playing' || state.phase === 'roundResults') && (
            <div className={extras.feed} role="log" aria-label={ar ? 'أحداث الجولة' : 'Round events'}>
              {feed.filter(event => clock - event.at < 2400).map(event => (
                <EventCaption key={event.at + event.actor.id + event.kind + event.target?.id} event={event} ar={ar} />
              ))}
            </div>
          )}
          {clip?.attacker && (
            <div className={s.replay} data-push-replay role="status">
              <span>{ar ? 'إعادة بطيئة' : 'SLOW MOTION'}</span>
              <bdi>{clip.attacker.name}</bdi>
              {ar ? 'طرد' : 'knocked out'}
              <bdi>{clip.victim.name}</bdi>
            </div>
          )}
          {clip?.game === 'bomb' && !lastBlast && (
            <div className={s.replay} data-bomb-replay role="status">
              <Bomb size={16} className="text-orange" />
              <span>{ar ? 'إعادة بطيئة' : 'SLOW MOTION'} · <bdi dir="ltr">½×</bdi></span>
              <bdi>{clip.victim.name}</bdi>
            </div>
          )}
          {lastBlast && (
            <div className={s.replay} role="status" data-blast>
              {lastPass ? <EventCaption event={lastPass} ar={ar} /> : (
                <>
                  <Bomb size={16} className="text-orange" />
                  <bdi>{lastBlast.name}</bdi>{ar ? 'خرج من الجولة' : 'is out'}
                </>
              )}
            </div>
          )}
          {state.phase === 'roundResults' && !clip && !lastBlast && (
            <div className="round-overlay absolute inset-x-0 top-[42px] sm:top-[47px] bottom-[38px] sm:bottom-[45px] z-[4] flex flex-col items-center justify-center bg-[#101b14ee] backdrop-blur-sm p-4" data-count={state.history.at(-1)?.standings.length}>
              <Image src="/characters/trophy.webp" width={82} height={82} unoptimized alt="" />
              <h2 className="text-xl sm:text-2xl font-bold mb-3 sm:mb-4">
                {state.teamSize ? <TeamScore totals={teamTotals(state.players.map((p) => ({
                  team: p.team, points: p.rank ? pointsForRank(p.rank) : 0,
                })))}
                  lang={lang} compact mine={player?.team} /> : t.roundResults}
              </h2>
              {player?.feedback?.kind === 'fellThrough' && (
                <small className="mb-2 text-xs text-orange">{t.fellThrough}</small>
              )}
              {state.history.at(-1)?.standings.map((p) => {
                const actor = state.players.find((a) => a.id === p.id);
                return (
                  <div key={p.id} className={s.roundRow} data-first={p.rank === 1} data-me={player?.id === p.id}>
                    <b dir="ltr">#{p.rank}</b>
                    {actor && <Portrait skin={actor.skin} size={34} />}
                    <bdi><TeamMark team={actor?.team} /> {p.name}</bdi>
                    {player?.id === p.id && <small className="text-lime">{t.you}</small>}
                    {p.knockouts != null && (
                      <span className={s.knockouts} data-ko={p.knockouts}>
                        {ar ? 'طرد' : 'KO'} {p.knockouts}
                      </span>
                    )}
                    {p.passes != null && (
                      <span className={s.knockouts} data-passes={p.passes}>
                        {ar ? 'تمرير' : 'Passes'} {p.passes}
                      </span>
                    )}
                    <strong dir="ltr" className="ms-auto font-mono text-lime">
                      +{p.points}
                    </strong>
                  </div>
                );
              })}
              <div className={s.nextRound} data-next={next ?? 'final'}>
                <Image src={next ? arenaCovers[next] : '/characters/trophy.webp'} alt="" width={76} height={48} unoptimized />
                <div>
                  <small>{next ? t.upNext : t.finalStandings}</small>
                  <strong>{next ? games[next].title : t.finished}</strong>
                </div>
                <b dir="ltr">{remaining}{ar ? 'ث' : 's'}</b>
              </div>
            </div>
          )}

          <div className={s.rotate} role="status">
            <RotateCw size={17} />
            {display.supported && !display.full ? (
              <button onClick={() => void display.enter()}>
                {lang === 'ar' ? 'ملء الشاشة بالعرض' : 'Play fullscreen'}
              </button>
            ) : (
              <span>{lang === 'ar' ? 'لفّ الموبايل بالعرض' : 'Rotate your phone'}</span>
            )}
          </div>
          <div className="arena-footer flex items-center justify-between gap-2.5 min-h-[36px] sm:min-h-[45px] px-3 sm:px-4 py-2 border-t border-white/10 bg-[linear-gradient(115deg,var(--arena-panel),#191c25)] text-[9px] sm:text-[10px] text-[#f3ebf7]">
            <span className="controls-hint flex items-center gap-1.5 text-muted">
              <Keyboard size={15} />
              {t.controls}
            </span>
            <div className="dash-status ms-auto flex items-center gap-1.5 text-[10px] text-[#d6e5c3]">
              <Zap size={15} className="text-lime" />
              {t.dash}
              <b className="font-mono rounded border border-lime/35 px-2 py-0.5 text-lime">
                {player && (clock >= player.dashReadyAt || player.bonus > 0)
                  ? t.dashReady
                  : Math.max(0, Math.ceil(((player?.dashReadyAt || 0) - clock) / 1000)) + 's'}
              </b>
              {bonus && state.phase === 'playing' && <span className={s.earned}><bdi dir="ltr">+1</bdi> {t.bonus}</span>}
            </div>
          </div>
        </section>

        <aside
          aria-label={t.players}
          data-reacting={reacting}
          data-compact={state.players.length > 3}
          className="score-panel glass-panel rounded-[17px] p-3 sm:p-4 self-start flex flex-wrap md:block items-center gap-2"
        >
          <h3 className="w-full flex items-center justify-between text-[13px] font-bold mb-1 md:mb-3.5">
            {state.teamSize ? (
              <TeamScore totals={teamTotals(state.players)} lang={lang} compact mine={player?.team} />
            ) : (
              <>
                <Users className={s.crewIcon} size={14} aria-hidden="true" />
                <span>{t.players}</span>
                <span dir="ltr" className="font-mono text-[10px] text-muted">{state.players.length}/6</span>
              </>
            )}
          </h3>

          {[...state.players]
            .sort((a, b) => a.team !== b.team ? (a.team === player?.team ? -1 : 1) : b.score - a.score)
            .map((p) => (
              <div
                key={p.id}
                data-me={p.id === identity?.id}
                data-connected={p.connected}
                style={{ '--player': p.team ? teamColors[p.team] : COLORS[p.color] } as CSSProperties}
                className={`score-row flex-1 min-w-[105px] md:min-w-0 flex items-center gap-2 py-1.5 md:py-2 px-1.5 md:border-b md:border-white/10 ${
                  p.id === identity?.id
                    ? 'rounded-lg bg-gradient-to-r from-lime/12 to-transparent border-s-2 border-s-lime ps-2'
                    : ''
                } ${!p.alive ? 'opacity-55' : ''}`}
              >
                <div className={s.face}>
                  <Portrait skin={p.skin} size={44} />
                </div>
                <div className="flex-1 min-w-0">
                  <strong className={`${s.nickname} flex items-center gap-1 text-[10px]`}>
                    {p.team && (
                      <span title={teamName(p.team, lang)} role="img" aria-label={teamName(p.team, lang)}>
                        <TeamMark team={p.team} />
                      </span>
                    )}
                    <bdi className="truncate" title={p.name} dir="auto">
                      {p.name}
                    </bdi>
                    {p.id === identity?.id && (
                      <small className="shrink-0 text-[9px] text-lime"> {t.you}</small>
                    )}
                    {p.bot && (
                      <em className="not-italic ms-1 rounded-full border border-purple/40 bg-purple/15 px-1.5 py-0.5 text-[8px] font-bold text-purple">
                        {t.botTag}
                      </em>
                    )}
                  </strong>
                  <span className="block text-[8px] text-muted mt-1">
                    {!p.connected
                      ? t.disconnected
                      : state.game === 'bomb' && state.phase === 'playing'
                        ? carrier?.id === p.id ? (ar ? 'معاه القنبلة' : 'Carrying') :
                          p.alive ? (ar ? 'آمن' : 'Safe') : (ar ? 'خرج' : 'Out')
                      : state.game === 'push' && state.phase === 'playing'
                        ? `${p.alive ? '●' : '—'} ${ar ? 'طرد' : 'KO'} ${p.roundValue}`
                      : arcadeScore(p.roundValue) && state.phase === 'playing'
                        ? p.finishedAt !== null ? (ar ? 'وصل' : 'Finished') : arcadeScore(p.roundValue)
                      : state.game === 'batteries'
                        ? `${t.carrying} ${p.carried.length}/3 · ${p.roundValue}`
                        : state.game === 'doors'
                          ? `${t.stage} ${p.doorStage}/3`
                          : p.alive
                            ? '●'
                            : '—'}
                    {!p.connected &&
                      (() => {
                        const timer = (p as { reconnectTimer?: { remainingMs: number } })
                          .reconnectTimer;
                        if (!timer) return null;
                        const seconds = Math.ceil(timer.remainingMs / 1000);
                        return (
                          <span className="ms-1.5 rounded-full bg-orange/20 px-1.5 py-0.5 text-orange">
                            {seconds === 1
                              ? lang === 'ar'
                                ? 'ثانية واحدة'
                                : '1s left'
                              : lang === 'ar'
                                ? `${seconds} ثانية`
                                : `${seconds}s`}
                          </span>
                        );
                      })()}
                  </span>
                </div>
                <b className="font-mono text-[15px] md:text-[17px] font-normal text-[#d8e6c8] tabular-nums">
                  {p.score}
                </b>
              </div>
            ))}

          <div
            id="match-reactions"
            className="w-full md:w-auto pt-2 md:pt-5 border-t md:border-t-0 border-white/10 flex md:block justify-center"
          >
            <span className="hidden md:block text-[9px] text-muted mb-2.5">{reactionLabel}</span>
            <div className="flex md:grid md:grid-cols-3 gap-2">
              {['🔥', '😂', '💚', '👀', '😎', '💀'].map((emoji) => (
                <button
                  key={emoji}
                  aria-label={emoji}
                  className="text-lg sm:text-xl rounded-xl border border-white/12 bg-[#0f1219] p-1.5 sm:p-2 hover:bg-[#252b3b] hover:border-white/25 transition"
                  onClick={() => {
                    setReacting(false);
                    void command({ type: 'emoji', emoji }, true);
                  }}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          <div className="hidden md:flex items-center justify-between gap-2 mt-5 pt-3.5 border-t border-white/10 text-[9px] text-muted">
            <span>{t.code}</span>
            <b className="font-mono text-[11px] tracking-[2px] text-[#cfd8c4]" dir="ltr">
              {state.code}
            </b>
            <button
              className="text-muted hover:text-ink transition"
              aria-label={t.invite}
              onClick={() => void invite()}
            >
              <Copy size={14} />
            </button>
          </div>
        </aside>
      </div>
    </main>
  );
}
