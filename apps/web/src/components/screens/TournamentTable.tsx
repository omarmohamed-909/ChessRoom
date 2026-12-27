import { ArrowLeft, Check, Crown, DoorOpen, Hourglass, Trophy } from 'lucide-react';
import { TOURNAMENT_XP, leadingTeam, teamTotals } from '@chaos/shared';
import { TeamMark, teamName } from './TeamMark';
import { TeamScore } from './TeamScore';
import { byTeam } from '../../lib/teams';
import { num, type RoomProps } from './types';
import s from './TournamentTable.module.css';

type Props = Pick<RoomProps, 'state' | 'identity' | 'isHost' | 'lang' | 'command'>;

function Cup() {
  return (
    <svg
      className={s.cup}
      width="100"
      height="100"
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M27 23H10Q12 47 33 50M73 23H90Q88 47 67 50"
        stroke="#f7a737"
        strokeWidth="6"
        strokeLinejoin="round"
      />
      <path d="M45 55H55L57 72L68 78V84H32V78L43 72Z" fill="#ffb333" />
      <path d="M23 16H77V31Q77 56 50 65Q23 56 23 31Z" fill="#ffce56" />
      <path d="M50 16H77V31Q77 56 50 65Z" fill="#f39835" />
      <path d="M30 23V32Q30 46 41 53" stroke="#fff3b4" strokeWidth="4" strokeLinecap="round" />
      <rect x="19" y="12" width="62" height="8" rx="4" fill="#fff0a0" />
      <path d="M50 23L54 32L65 34L57 41L59 51L50 46L41 51L43 41L35 34L46 32Z" fill="#a54618" />
      <path d="M50 23L54 32L65 34L50 38L41 51L43 41L35 34L46 32Z" fill="#fffaaf" />
      <rect
        x="26"
        y="80"
        width="48"
        height="11"
        rx="3"
        fill="#7751c8"
        stroke="#e2c2ff"
        strokeWidth="2"
      />
      <path
        d="M10 51L13 60L20 63L13 66L10 75L7 66L0 63L7 60ZM87 1L89 8L95 10L89 12L87 19L85 12L79 10L85 8ZM83 55L86 64L94 67L86 70L83 79L80 70L72 67L80 64Z"
        fill="#fff8b5"
      />
    </svg>
  );
}

export default function TournamentTable({ state, identity, isHost, lang, command }: Props) {
  const cup = state.tournament!;
  const ar = lang === 'ar';
  const n = (x: number) => num(x, lang);
  const { standings, completed, total } = cup;
  const cancelled = cup.cancelled || state.phase === 'cancelled';
  const final = completed === total && !cancelled;
  const over = final || cancelled;
  const winners = standings.filter((row) => row.award === TOURNAMENT_XP.champion);
  const totals = state.teamSize && teamTotals(standings);
  const winner = totals ? leadingTeam(totals) : null;
  const me = standings.find((p) => p.id === identity?.id);
  const waiting =
    !over &&
    standings.some(
      (row) => !row.withdrawn && !state.players.some((p) => p.id === row.id && p.connected),
    );
  const requested = state.players.find((p) => p.id === identity?.id)?.rematchRequested;
  const ready = state.players.filter(
    (p) => p.connected && p.id !== state.hostId && p.rematchRequested,
  );
  const pending = state.saved === 'pending';
  const label = cancelled
    ? ar
      ? 'البطولة اتلغت'
      : 'Cup cancelled'
    : final
      ? winners.length > 1
        ? ar
          ? 'أبطال الشلة'
          : 'Joint cup champions'
        : ar
          ? 'بطل الشلة'
          : 'Cup champion'
      : ar
        ? 'ترتيب البطولة'
        : 'Cup standings';
  return (
    <section
      className={s.board}
      data-cup={cancelled ? 'cancelled' : final ? 'final' : 'active'}
      data-completed={completed}
    >
      <div className={s.hero}>
        {final ? <Cup /> : <Trophy size={34} aria-hidden="true" />}
        <div>
          <small>
            {ar ? 'بطولة الشلة' : 'Friends Cup'} ·{' '}
            <bdo dir="ltr">
              {n(completed)} / {n(total)}
            </bdo>
          </small>
          <h2>{final && totals
            ? winner ? ar ? `الكأس للفريق ${teamName(winner, lang)}` : `${teamName(winner, lang)} wins the cup`
              : ar ? 'الكأس مشتركة' : 'Shared cup'
            : label}</h2>
          {totals && <TeamScore totals={totals} lang={lang} compact />}
          {final && (
            <strong>
              {winners.map((w) => (
                <bdi key={w.id}>{w.name}</bdi>
              ))}
            </strong>
          )}
          <p>
            {cancelled
              ? ar
                ? 'مفيش لاعبين كفاية. نتايج الماتشات المكتملة محفوظة.'
                : 'Too few players. Finished matches still count.'
              : final
                ? ar
                  ? 'أعلى مجموع في كل الماتشات'
                  : 'Highest total across all matches'
                : ar
                  ? 'النقط بتتجمع بعد كل ماتش.'
                  : 'Scores add up after each match.'}
          </p>
        </div>
      </div>
      <ol aria-label={ar ? 'مجموع نقط البطولة' : 'Cup totals'}>
        {(totals ? [...standings].sort(byTeam(winner)) : standings).map((row) => {
          const rank =
            1 + standings.filter((other) => !other.withdrawn && other.points > row.points).length;
          const score = state.finalists?.find((p) => p.id === row.id)?.score;
          const first = !row.withdrawn && !cancelled && (totals ? !winner || row.team === winner : rank === 1);
          return (
            <li
              key={row.id}
              data-leading={first}
              data-points={row.points}
              data-out={!!row.withdrawn}
            >
              <b>
                {row.withdrawn ? (
                  '—'
                ) : row.team ? (
                  <TeamMark team={row.team} />
                ) : first ? (
                  <Crown size={18} aria-label={ar ? 'الأول' : 'First'} />
                ) : (
                  n(rank)
                )}
              </b>
              <span>
                <bdi>{row.name}</bdi>
                {row.id === identity?.id && <small>{ar ? 'إنت' : 'You'}</small>}
              </span>
              <small>
                {row.withdrawn
                  ? ar
                    ? 'انسحب'
                    : 'Out'
                  : score !== undefined && <bdi dir="ltr">+{n(score)}</bdi>}
              </small>
              <strong>
                {n(row.points)} <small>{ar ? 'نقط' : 'pts'}</small>
              </strong>
            </li>
          );
        })}
      </ol>
      <footer>
        <p role="status">
          {pending ? (
            ar ? (
              'بنحفظ النتيجة…'
            ) : (
              'Saving results…'
            )
          ) : waiting ? (
            ar ? (
              'مستنيين رجوع اللاعبين…'
            ) : (
              'Waiting for players to reconnect…'
            )
          ) : me?.award ? (
            <>
              <bdi data-cup-xp={me.award} dir="ltr">
                +{n(me.award)} XP
              </bdi>{' '}
              {ar ? 'مكافأة البطولة' : 'Cup bonus'}
            </>
          ) : !over && ready.length > 0 ? (
            <>
              {ar ? 'جاهزين' : 'Ready'} · {ready.map((p) => p.name).join(' · ')}
            </>
          ) : !isHost ? (
            ar ? (
              'مستنيين المضيف'
            ) : (
              'Waiting for the host'
            )
          ) : !over ? (
            ar ? (
              'ابدأ لما الشلة تكون جاهزة'
            ) : (
              'Start when everyone is ready'
            )
          ) : null}
        </p>
        {isHost ? (
          <button
            className="btn btn-primary"
            disabled={pending || waiting}
            onClick={() =>
              void command({ type: over ? 'tournamentLobby' : 'rematch', matchId: state.matchId })
            }
          >
            {over ? (
              <DoorOpen size={17} />
            ) : waiting ? (
              <Hourglass size={17} />
            ) : (
              <ArrowLeft size={17} />
            )}
            {over ? (ar ? 'ارجع للأوضة' : 'Back to lobby') : ar ? 'الماتش اللي بعده' : 'Next match'}
          </button>
        ) : (
          !over &&
          !me?.withdrawn && (
            <button
              className="btn btn-secondary"
              aria-pressed={!!requested}
              onClick={() =>
                void command({
                  type: 'requestRematch',
                  matchId: state.matchId,
                  requested: !requested,
                })
              }
            >
              <Check size={17} />
              {requested
                ? ar
                  ? 'الغِ الطلب'
                  : 'Cancel request'
                : ar
                  ? 'جاهز للي بعده'
                  : 'Ready for next match'}
            </button>
          )
        )}
      </footer>
    </section>
  );
}
