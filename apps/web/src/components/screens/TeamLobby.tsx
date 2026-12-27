import { useState, type CSSProperties } from 'react';
import { Bot, Check, Shuffle, Swords, UserRound } from 'lucide-react';
import { TEAMS, type Command, type PublicPlayer } from '@chaos/shared';
import { TeamMark, teamColors, teamName } from './TeamMark';
import type { RoomProps } from './types';
import s from './TeamLobby.module.css';

type Props = Pick<RoomProps, 'state' | 'identity' | 'isHost' | 'lang' | 't' | 'command'>;
type TeamAction = {
  [K in 'teams' | 'chooseTeam' | 'shuffleTeams' | 'swapTeams']: Omit<
    Extract<Command, { type: K }>,
    'id'
  >;
};

export default function TeamLobby({ state, identity, isHost, lang, t, command }: Props) {
  const ar = lang === 'ar';
  const { players, teamSize } = state;
  const mine = players.find((p) => p.id === identity?.id)?.team;
  const [selection, select] = useState<Pick<PublicPlayer, 'id' | 'team'> | null>(null);
  const [pending, setPending] = useState(false);
  const first = players.find((p) => p.id === selection?.id && p.team === selection.team);
  const canSwap = isHost && players.some((p) => p.team !== mine);
  const title = ar ? 'نظام اللعب' : 'Game mode';

  async function change(action: TeamAction[keyof TeamAction]) {
    select(null);
    setPending(true);
    try {
      await command(action);
    } finally {
      setPending(false);
    }
  }

  function pick(p: PublicPlayer) {
    if (!first || first.team === p.team) {
      select(first?.id === p.id ? null : { id: p.id, team: p.team });
    } else {
      void change({ type: 'swapTeams', playerId: first.id, otherId: p.id });
    }
  }

  return (
    <div className={s.panel} data-team-size={teamSize ?? 0}>
      <div className={s.header}>
        <strong>
          <Swords size={16} />
          {title}
        </strong>
        {isHost ? (
          <div className={s.options} role="group" aria-label={title}>
            {([0, 2, 3] as const).map((size) => (
              <button
                key={size}
                type="button"
                aria-pressed={size === (teamSize ?? 0)}
                disabled={pending || (size > 0 && players.length > size * 2)}
                onClick={() => void change({ type: 'teams', size })}
              >
                {size ? (
                  <bdi dir="ltr">
                    {size}v{size}
                  </bdi>
                ) : ar ? (
                  'فردي'
                ) : (
                  'Solo'
                )}
              </button>
            ))}
          </div>
        ) : (
          <strong dir="ltr">
            {teamSize}v{teamSize}
          </strong>
        )}
      </div>
      {teamSize && (
        <>
          <div className={s.teams}>
            {TEAMS.map((team) => {
              const members = players.filter((p) => p.team === team);
              const full = members.length >= teamSize;
              const hasBot = members.some((p) => p.bot);
              const chosen = mine === team;
              const name = teamName(team, lang);
              return (
                <div
                  key={team}
                  className={s.side}
                  data-side={team}
                  style={{ '--side': teamColors[team] } as CSSProperties}
                >
                  <button
                    type="button"
                    className={s.choose}
                    data-choose-team={team}
                    aria-pressed={chosen}
                    disabled={pending || chosen || (full && !hasBot)}
                    onClick={() => void change({ type: 'chooseTeam', team })}
                  >
                    <strong>
                      <TeamMark team={team} />
                      {name}
                    </strong>
                    <span>
                      {chosen ? (
                        <>
                          <Check size={13} />
                          {ar ? 'فريقك' : 'Your team'}
                        </>
                      ) : !full ? (
                        ar ? (
                          'انضم'
                        ) : (
                          'Join'
                        )
                      ) : hasBot ? (
                        ar ? (
                          'بدّل مع بوت'
                        ) : (
                          'Swap with bot'
                        )
                      ) : ar ? (
                        'مكتمل'
                      ) : (
                        'Full'
                      )}
                    </span>
                  </button>
                  {members.map((p) => {
                    const seat = (
                      <>
                        {p.bot ? <Bot size={14} /> : <UserRound size={13} />}
                        <bdi title={p.name}>{p.name}</bdi>
                        {p.id === identity?.id && <small>{t.you}</small>}
                      </>
                    );
                    return canSwap ? (
                      <button
                        key={p.id}
                        type="button"
                        data-team-seat={p.id}
                        className={s.seat}
                        aria-pressed={first?.id === p.id}
                        aria-label={
                          ar ? `تبديل ${p.name} من الفريق ${name}` : `Swap ${p.name} from ${name}`
                        }
                        disabled={pending}
                        onClick={() => pick(p)}
                      >
                        {seat}
                      </button>
                    ) : (
                      <div key={p.id} data-team-seat={p.id} className={s.seat}>
                        {seat}
                      </div>
                    );
                  })}
                  {Array.from({ length: teamSize - members.length }, (_, index) => (
                    <div key={index} className={s.empty}>
                      {ar ? 'مكان فاضي' : 'Open seat'}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
          <div className={s.hint}>
            <p role="status">
              {first
                ? ar
                  ? 'اختار اسم من الفريق التاني، أو دوس على نفس الاسم للإلغاء.'
                  : 'Pick an opponent or tap the same name to cancel.'
                : canSwap
                  ? ar
                    ? 'للتبديل، دوس على اسم من كل فريق.'
                    : 'Tap one name on each team to swap.'
                  : ar
                    ? 'نقط كل لاعب بتتحسب لفريقه.'
                    : 'Each player scores for their team.'}
            </p>
            {isHost && players.length > 1 && (
              <button
                type="button"
                disabled={pending}
                onClick={() => void change({ type: 'shuffleTeams' })}
              >
                <Shuffle size={14} />
                {ar ? 'توزيع عشوائي' : 'Shuffle teams'}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
