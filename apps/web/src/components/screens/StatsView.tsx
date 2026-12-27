'use client';
import { useEffect, useState } from 'react';
import {
  Crown,
  CircleCheck,
  Flag,
  Gamepad2,
  History,
  LoaderCircle,
  LockKeyhole,
  Medal,
  RotateCcw,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import {
  REWARDS,
  type Competition,
  type Team,
  type GameKind,
  type LeaderboardEntry,
  type Skin,
  type RewardSkin,
} from '@chaos/shared';
import Image from 'next/image';
import { Portrait } from './PlayerPanel';
import { TeamMark, teamName } from './TeamMark';
import CompetitionPanel from './CompetitionPanel';
import s from './StatsView.module.css';
import { serverUrl } from '../../lib/client';
import { achievementText, gameText, type Lang } from '../../lib/i18n';
import { num, type Words } from './types';

type HistoryEntry = {
  team?: Team;
  teamScore?: number;
  xp?: { match: number; bonus: number; tournament?: number };
  matchId: string;
  at: number;
  code: string;
  rank: number;
  score: number;
  players: number;
  bots: number;
  games: GameKind[];
  roundWins: number;
  winners: string[];
};

type PlayerHistory = {
  competition?: Competition;
  stats: {
    matches: number;
    wins: number;
    podiums: number;
    points: number;
    bestScore: number;
    roundWins: number;
    favorite: GameKind | null;
  };
  recent: HistoryEntry[];
  unlocked: RewardSkin[];
  leaderboard: LeaderboardEntry[];
};

function formatTime(at: number, lang: Lang) {
  if (!at) return '';
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(at));
  } catch {
    return '';
  }
}

export default function StatsView({
  lang,
  t,
  name,
  skin,
}: {
  lang: Lang;
  t: Words;
  name: string;
  skin: Skin;
}) {
  const [data, setData] = useState<PlayerHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const ar = lang === 'ar';
  const games = gameText[lang];

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    fetch(`${serverUrl()}/api/history?leaderboard=1&competition=1`, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error('HISTORY_FAILED');
        return res.json() as Promise<PlayerHistory>;
      })
      .then((payload) => {
        if (controller.signal.aborted) return;
        setData(payload);
        setLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        void err;
        setFailed(true);
        setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  // One timer while the dialog is open. Use the server clock even if the phone's
  // timezone or clock changes. Progress is computed from saved results only.
  useEffect(() => {
    const progress = data?.competition;
    if (!progress) return;
    const timer = setTimeout(
      () => setAttempt((value) => value + 1),
      Math.max(1000, progress.resetAt - progress.serverTime + 250),
    );
    return () => clearTimeout(timer);
  }, [data]);

  if (loading) {
    return (
      <div className="flex flex-col items-center text-center gap-3 py-7 px-3 text-[13px] text-muted">
        <LoaderCircle size={26} className="spin text-lime" />
        <p>{ar ? 'بنحمّل سجل ماتشاتك…' : 'Loading your match history…'}</p>
      </div>
    );
  }

  if (failed || !data) {
    return (
      <div className="flex flex-col items-center text-center gap-3 py-7 px-3 text-[13px] text-muted">
        <p>{ar ? 'تعذر تحميل الإحصائيات دلوقتي.' : 'Unable to load match history right now.'}</p>
        <button className="btn btn-secondary" onClick={() => setAttempt((n) => n + 1)}>
          <RotateCcw size={15} />
          {t.retry}
        </button>
      </div>
    );
  }

  const { stats, recent, unlocked = [], leaderboard = [] } = data;
  const winRate = stats.matches ? Math.round((stats.wins / stats.matches) * 100) : 0;

  const n = (value: number) => num(value, lang);
  const rank = leaderboard.findIndex((row) => row.you) + 1;
  const metrics = [
    { label: ar ? 'الماتشات' : 'Matches', value: stats.matches, Icon: Gamepad2 },
    { label: ar ? 'الانتصارات' : 'Wins', value: stats.wins, Icon: Crown },
    { label: ar ? 'إجمالي النقاط' : 'Total points', value: stats.points, Icon: Zap },
    { label: ar ? 'جولات كسبتها' : 'Round wins', value: stats.roundWins, Icon: Flag },
  ];
  const rewards = Object.keys(REWARDS) as RewardSkin[];

  return (
    <div className={s.content}>
      {data.competition && <CompetitionPanel progress={data.competition} lang={lang} />}
      <section className={s.summary}>
        <div className={s.player}>
          <Portrait skin={skin} size={90} />
          <div>
            <bdi>{name.trim() || leaderboard[rank - 1]?.name || (ar ? 'لاعب' : 'Player')}</bdi>
            {rank > 0 && (
              <small>
                {ar ? 'ترتيبك على السيرفر' : 'Server rank'} <b dir="ltr">#{n(rank)}</b>
              </small>
            )}
          </div>
        </div>
        <div
          className={s.rate}
          style={{ backgroundImage: `conic-gradient(#c6fa6e ${winRate}%, #ffffff18 0)` }}
        >
          <strong dir="ltr">{n(winRate)}%</strong>
          {ar ? 'نسبة الفوز' : 'Win rate'}
        </div>
        <dl className={s.metrics}>
          {metrics.map(({ label, value, Icon }) => (
            <div key={label}>
              <dt>
                <Icon size={16} />
                {label}
              </dt>
              <dd>{n(value)}</dd>
            </div>
          ))}
        </dl>
        <div className={s.details}>
          <span>
            {ar ? 'ضمن أول ٣' : 'Top 3 finishes'} <b>{n(stats.podiums)}</b>
          </span>
          <span>
            {ar ? 'أعلى نتيجة' : 'Best score'} <b>{n(stats.bestScore)}</b>
          </span>
          {stats.favorite && (
            <span>
              {ar ? 'أكتر لعبة لعبتها' : 'Most played'} <b>{games[stats.favorite].title}</b>
            </span>
          )}
        </div>
      </section>
      <section className={s.card}>
        <h3>
          <Trophy size={19} color="#ffd383" />
          {ar ? 'متصدرو السيرفر' : 'Server leaderboard'}
        </h3>
        <p>
          {ar
            ? 'الترتيب بعدد مرات الفوز، وبعدها النقاط. الماتشات من غير بوتات بس.'
            : 'Ranked by wins, then points. Only matches without bots count.'}
        </p>
        {leaderboard.length ? (
          <ol className={s.board}>
            {leaderboard.map((row, i) => (
              <li key={i} className={i < 3 ? s.medal : s.row} data-you={row.you}>
                <div className={s.portrait}>
                  {i === 0 && <Crown size={23} fill="currentColor" />}
                  <Portrait skin={row.skin || 'classic'} size={i === 0 ? 88 : i < 3 ? 66 : 34} />
                </div>
                <strong dir="ltr">#{n(i + 1)}</strong>
                <div className={s.nick}>
                  <bdi title={row.name}>{row.name}</bdi>
                  {row.you && <small>{t.you}</small>}
                </div>
                <b>
                  {n(row.wins)} {ar ? 'فوز' : 'wins'}
                </b>
                <span>
                  {n(row.points)} {t.points}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <div className={s.empty}>
            <Image alt="" src="/characters/trophy.webp" unoptimized width={154} height={154} />
            <strong>{ar ? 'مين هيرفع الكاس الأول؟' : 'Who will lift the first cup?'}</strong>
            <p>
              {ar
                ? 'كمّل ماتش مع صحابك عشان تظهروا هنا.'
                : 'Finish a match with friends to get on the board.'}
            </p>
          </div>
        )}
      </section>
      <div className={s.side}>
        <section className={s.card}>
          <h3>
            <Medal size={20} />
            {ar ? 'الإنجازات' : 'Achievements'}
            <small dir="ltr">
              <bdi>{n(unlocked.length)}</bdi> / <bdi>{n(rewards.length)}</bdi>
            </small>
          </h3>
          {rewards.map((reward) => {
            const copy = achievementText[lang][reward];
            const earned = unlocked.includes(reward);
            const Icon = earned ? CircleCheck : LockKeyhole;
            return (
              <article key={reward} data-earned={earned}>
                <div className={s.badge} style={{ color: REWARDS[reward].color }}>
                  <Portrait skin={reward} size={48} />
                </div>
                <div>
                  <strong>{copy.title}</strong>
                  <p>{copy.goal}</p>
                  <b style={{ color: REWARDS[reward].color }}>{copy.skin}</b>
                </div>
                <small>
                  <Icon size={13} />
                  {earned ? (ar ? 'اتفتح' : 'Unlocked') : ar ? 'مقفول' : 'Locked'}
                </small>
              </article>
            );
          })}
        </section>
        <section className={s.card}>
          <h3>
            <History size={18} />
            {ar ? 'آخر الماتشات' : 'Recent matches'}
            <small>{n(recent.length)}</small>
          </h3>
          {!recent.length && (
            <p className={s.noGames}>{ar ? 'لسه مفيش ماتشات مسجلة' : 'No matches recorded yet'}</p>
          )}
          {recent.map((m) => (
            <div className={s.match} key={m.matchId} data-win={m.rank === 1}>
              <b dir="ltr">#{n(m.rank)}</b>
              <div>
                <strong>
                  <span dir="ltr">{m.code}</span>
                  <Users size={12} />
                  {n(m.players)}
                </strong>
                <p>{formatTime(m.at, lang)}</p>
                {m.team && m.teamScore !== undefined && (
                  <p><TeamMark team={m.team} /> {teamName(m.team, lang)} · {n(m.teamScore)} {t.points}</p>
                )}
                <p>{m.games.map((g) => games[g].title).join(' · ')}</p>
                {m.xp && (
                  <p className={s.matchXp}>
                    <bdi dir="ltr">+{n(m.xp.match + m.xp.bonus + (m.xp.tournament ?? 0))} XP</bdi>
                    {m.xp.tournament && (
                      <span>{' · '}{ar ? 'البطولة' : 'Cup'} <bdi dir="ltr">+{n(m.xp.tournament)} XP</bdi></span>
                    )}
                    {m.xp.bonus > 0 && (
                      <span>
                        {' · '}{ar ? 'منهم' : 'includes'} <bdi dir="ltr">{n(m.xp.bonus)} XP</bdi>{' '}
                        {ar ? 'تحديات' : 'daily bonus'}
                      </span>
                    )}
                  </p>
                )}
              </div>
              <strong>
                {n(m.score)} {t.points}
              </strong>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
