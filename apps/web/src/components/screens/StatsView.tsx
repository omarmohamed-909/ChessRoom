'use client';
import { useEffect, useState } from 'react';
import { Crown, Flame, LoaderCircle, RotateCcw, Sparkles, Trophy, Users } from 'lucide-react';
import { REWARDS, type GameKind, type LeaderboardEntry, type RewardSkin } from '@chaos/shared';
import { serverUrl } from '../../lib/client';
import { achievementText, gameText, type Lang } from '../../lib/i18n';
import { num, type Words } from './types';

type HistoryEntry = {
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

export default function StatsView({ lang, t }: { lang: Lang; t: Words }) {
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
    fetch(`${serverUrl()}/api/history?leaderboard=1`, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error('HISTORY_FAILED');
        return res.json() as Promise<PlayerHistory>;
      })
      .then((payload) => {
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

  return (
    <div>
      <section className="mb-5">
        <h3 className="flex items-center gap-2 font-semibold mb-2"><Trophy size={16} />{ar ? 'متصدرو السيرفر' : 'Server leaderboard'}</h3>
        <p className="text-xs text-muted mb-2">{ar ? 'الترتيب حسب عدد الفوز، وبعده النقاط. ماتشات اللاعبين الحقيقيين بس.' : 'Ranked by wins, then points, in human-only matches.'}</p>
        {leaderboard.length ? (
          <ol className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#0e1118]">
            {leaderboard.map((row, index) => (
              <li key={index} className={`flex gap-2 items-center px-3 py-2 text-xs ${row.you ? 'text-lime' : ''}`}>
                <b dir="ltr">#{num(index + 1, lang)}</b>
                <span className="flex-1 break-all"><bdi>{row.name}</bdi>{row.you && ` · ${t.you}`}</span>
                <span>{num(row.wins, lang)} {ar ? 'فوز' : 'wins'}</span>
                <span>{num(row.points, lang)} {t.points}</span>
              </li>
            ))}
          </ol>
        ) : <p className="text-sm text-muted">{ar ? 'لسه مفيش ماتشات اتحسبت.' : 'No ranked matches yet.'}</p>}
      </section>
      <section className="mb-5">
        <h3 className="font-semibold mb-2">{ar ? 'الإنجازات' : 'Achievements'}</h3>
        {(Object.keys(REWARDS) as RewardSkin[]).map((reward) => {
          const copy = achievementText[lang][reward];
          return (
            <article key={reward} className="mb-2 rounded-xl border border-white/10 p-3 text-xs">
              <div className="flex gap-2 justify-between">
                <strong>{copy.title}</strong>
                <span className={unlocked.includes(reward) ? 'text-lime' : 'text-muted'}>
                  {unlocked.includes(reward) ? (ar ? 'اتفتح' : 'Unlocked') : (ar ? 'مقفول' : 'Locked')}
                </span>
              </div>
              <p className="my-1 text-muted">{copy.goal}</p>
              <span style={{ color: REWARDS[reward].color }}>{copy.skin}</span>
            </article>
          );
        })}
      </section>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-white/10 bg-[#0e1118] p-3.5 flex flex-col gap-1">
          <span className="text-[11px] text-muted">{ar ? 'الماتشات' : 'Matches'}</span>
          <strong className="text-[26px] font-extrabold leading-tight tabular-nums">
            {num(stats.matches, lang)}
          </strong>
          <small className="text-[10px] text-[#8f96a8]">
            {ar ? `${num(stats.podiums, 'ar')} مراكز أولى` : `${stats.podiums} top-3 finishes`}
          </small>
        </div>

        <div className="rounded-xl border border-lime/40 bg-[radial-gradient(circle_at_80%_20%,#c6fa6e1a,#0e1118_75%)] p-3.5 flex flex-col gap-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-lime">
            <Crown size={13} />
            {ar ? 'الانتصارات' : 'Wins'}
          </span>
          <strong className="text-[26px] font-extrabold leading-tight tabular-nums">
            {num(stats.wins, lang)}
          </strong>
          <small dir="ltr" className="text-[10px] font-bold text-lime">
            {winRate}% WIN
          </small>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0e1118] p-3.5 flex flex-col gap-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
            <Flame size={13} />
            {ar ? 'إجمالي النقاط' : 'Total points'}
          </span>
          <strong className="text-[26px] font-extrabold leading-tight tabular-nums">
            {num(stats.points, lang)}
          </strong>
          <small className="text-[10px] text-[#8f96a8]">
            {ar ? `الأعلى: ${num(stats.bestScore, 'ar')}` : `Best: ${stats.bestScore} pts`}
          </small>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0e1118] p-3.5 flex flex-col gap-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
            <Sparkles size={13} />
            {ar ? 'فوز الجولات' : 'Round wins'}
          </span>
          <strong className="text-[26px] font-extrabold leading-tight tabular-nums">
            {num(stats.roundWins, lang)}
          </strong>
          <small className="text-[10px] text-[#8f96a8] truncate">
            {stats.favorite ? games[stats.favorite].title : ar ? 'متنوع' : 'All-rounder'}
          </small>
        </div>
      </div>

      <h3 className="flex items-center justify-between text-[13px] font-semibold mt-5 mb-2.5 text-[#cfd3df]">
        {ar ? 'آخر الماتشات' : 'Recent matches'}
        <span dir="ltr" className="font-display text-[11px] text-muted">
          {recent.length}
        </span>
      </h3>
      {recent.length === 0 && (
        <p className="text-xs text-muted">{ar ? 'لسه مفيش ماتشات مسجلة' : 'No matches recorded yet'}</p>
      )}

      <div className="flex flex-col gap-2 max-h-[260px] overflow-y-auto pe-0.5">
        {recent.map((m) => (
          <div
            className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
              m.rank === 1
                ? 'border-lime/40 bg-gradient-to-r from-lime/10 to-[#0e1118]'
                : 'border-white/10 bg-[#0e1118]'
            }`}
            key={m.matchId}
          >
            <b
              dir="ltr"
              className={`font-display text-xs min-w-[44px] text-center rounded-lg px-1.5 py-1 ${
                m.rank === 1 ? 'bg-lime/20 text-lime' : 'bg-white/8 text-[#d6dae4]'
              }`}
            >
              {m.rank === 1 ? '👑 #1' : `#${m.rank}`}
            </b>
            <div className="flex-1 min-w-0">
              <strong className="flex items-center gap-2 font-display text-xs tracking-wider">
                <span dir="ltr">{m.code}</span>
                <i className="inline-flex gap-1" aria-hidden="true">
                  {m.games.map((g, idx) => (
                    <em
                      key={idx}
                      title={games[g].title}
                      className={`w-[7px] h-[7px] rounded-full ${
                        g === 'batteries'
                          ? 'bg-cyan'
                          : g === 'doors'
                            ? 'bg-purple'
                            : 'bg-lime'
                      }`}
                    />
                  ))}
                </i>
              </strong>
              <small className="inline-flex items-center gap-1.5 text-[10px] text-muted mt-1">
                <Users size={11} />
                {num(m.players, lang)} · {formatTime(m.at, lang)}
              </small>
            </div>
            <strong className="font-display text-[15px] text-lime tabular-nums">
              {num(m.score, lang)}{' '}
              <small className="text-[10px] font-medium text-muted">{t.points}</small>
            </strong>
          </div>
        ))}
      </div>
    </div>
  );
}
