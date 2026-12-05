'use client';
import { useEffect, useState } from 'react';
import { Crown, Flame, LoaderCircle, RotateCcw, Sparkles, Trophy, Users } from 'lucide-react';
import type { GameKind } from '@chaos/shared';
import { serverUrl } from '../../lib/client';
import { gameText, type Lang } from '../../lib/i18n';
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
    fetch(`${serverUrl()}/api/history`, {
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
      <div className="stats-empty">
        <LoaderCircle size={26} className="spin" />
        <p>{ar ? 'بنحمّل سجل ماتشاتك…' : 'Loading your match history…'}</p>
      </div>
    );
  }

  if (failed || !data) {
    return (
      <div className="stats-empty">
        <p>{ar ? 'تعذر تحميل الإحصائيات دلوقتي.' : 'Unable to load match history right now.'}</p>
        <button className="button secondary" onClick={() => setAttempt((n) => n + 1)}>
          <RotateCcw size={15} />
          {t.retry}
        </button>
      </div>
    );
  }

  const { stats, recent } = data;
  if (stats.matches === 0) {
    return (
      <div className="stats-empty">
        <span className="stats-empty-icon">
          <Trophy size={28} />
        </span>
        <strong>{ar ? 'لسه مفيش ماتشات مسجلة' : 'No matches recorded yet'}</strong>
        <p>
          {ar
            ? 'افتح أوضة وكمّل أول ماتش ليك عشان تظهر انتصاراتك ونقاطك وآخر ماتشاتك هنا!'
            : 'Finish your first match to track your wins, total points, and recent games here!'}
        </p>
      </div>
    );
  }

  const winRate = Math.round((stats.wins / stats.matches) * 100);

  return (
    <div className="stats-view">
      <div className="stats-grid">
        <div className="stat-card">
          <span>{ar ? 'الماتشات' : 'Matches'}</span>
          <strong>{num(stats.matches, lang)}</strong>
          <small>
            {ar
              ? `${num(stats.podiums, 'ar')} مراكز أولى`
              : `${stats.podiums} top-3 finishes`}
          </small>
        </div>
        <div className="stat-card highlight">
          <span>
            <Crown size={13} />
            {ar ? 'الانتصارات' : 'Wins'}
          </span>
          <strong>{num(stats.wins, lang)}</strong>
          <small dir="ltr">{winRate}% WIN</small>
        </div>
        <div className="stat-card">
          <span>
            <Flame size={13} />
            {ar ? 'إجمالي النقاط' : 'Total points'}
          </span>
          <strong>{num(stats.points, lang)}</strong>
          <small>
            {ar ? `الأعلى: ${num(stats.bestScore, 'ar')}` : `Best: ${stats.bestScore} pts`}
          </small>
        </div>
        <div className="stat-card">
          <span>
            <Sparkles size={13} />
            {ar ? 'فوز الجولات' : 'Round wins'}
          </span>
          <strong>{num(stats.roundWins, lang)}</strong>
          <small>
            {stats.favorite
              ? games[stats.favorite].title
              : ar
                ? 'متنوع'
                : 'All-rounder'}
          </small>
        </div>
      </div>

      <h3 className="history-heading">
        {ar ? 'آخر الماتشات' : 'Recent matches'}
        <span dir="ltr">{recent.length}</span>
      </h3>

      <div className="history-list">
        {recent.map((m) => (
          <div
            className={`history-row ${m.rank === 1 ? 'is-win' : ''}`}
            key={m.matchId}
          >
            <b className="history-rank" dir="ltr">
              {m.rank === 1 ? '👑 #1' : `#${m.rank}`}
            </b>
            <div className="history-meta">
              <strong>
                <span dir="ltr">{m.code}</span>
                <i className="history-games" aria-hidden="true">
                  {m.games.map((g, idx) => (
                    <em key={idx} data-game={g} title={games[g].title} />
                  ))}
                </i>
              </strong>
              <small>
                <Users size={11} />
                {num(m.players, lang)} · {formatTime(m.at, lang)}
              </small>
            </div>
            <strong className="history-score">
              {num(m.score, lang)} <small>{t.points}</small>
            </strong>
          </div>
        ))}
      </div>
    </div>
  );
}
