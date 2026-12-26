import type { CSSProperties } from 'react';
import {
  Check,
  ChevronDown,
  Clock3,
  Crown,
  Dices,
  Flag,
  Gamepad2,
  Swords,
  Target,
  Trophy,
} from 'lucide-react';
import { TIERS, XP, type Competition, type DailyGoal, type Tier } from '@chaos/shared';
import { type Lang } from '../../lib/i18n';
import { Portrait } from './PlayerPanel';
import { num } from './types';
import s from './CompetitionPanel.module.css';

const tiers = {
  bronze: { ar: 'برونزي', en: 'Bronze', color: '#ffae77' },
  silver: { ar: 'فضي', en: 'Silver', color: '#cfdeff' },
  gold: { ar: 'ذهبي', en: 'Gold', color: '#ffda65' },
  platinum: { ar: 'بلاتيني', en: 'Platinum', color: '#76ffe3' },
  diamond: { ar: 'ماسي', en: 'Diamond', color: '#73d5ff' },
  master: { ar: 'ماستر', en: 'Master', color: '#e3a2ff' },
} satisfies Record<Tier, { ar: string; en: string; color: string }>;

const goals = {
  matches: { ar: 'كمّل ماتش', en: 'Finish a match', Icon: Gamepad2 },
  wins: { ar: 'اكسب ماتش', en: 'Win a match', Icon: Trophy },
  roundWins: { ar: 'اكسب جولتين', en: 'Win two rounds', Icon: Crown },
  games: { ar: 'العب ٣ ألعاب مختلفة', en: 'Play three different games', Icon: Dices },
  rounds: { ar: 'كمّل ٥ جولات', en: 'Finish five rounds', Icon: Flag },
} satisfies Record<DailyGoal, { ar: string; en: string; Icon: typeof Flag }>;

const accent = (tier: Tier) => ({ '--metal': tiers[tier].color }) as CSSProperties;
function Insignia({ tier }: { tier: Tier }) {
  const index = TIERS.findIndex((item) => item.id === tier);
  return (
    <svg
      className={s.crest}
      style={accent(tier)}
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
    >
      <path d="M6 31L22 39V60L10 50L14 46ZM94 31L78 39V60L90 50L86 46Z" fill="currentColor" />
      <path d="M50 4L85 20V50Q85 73 50 94Q15 73 15 50V20Z" fill="currentColor" />
      <path d="M50 4V94Q85 73 85 50V20Z" fill="#350d4b" opacity=".26" />
      <path d="M50 11L78 24V49Q78 67 50 86Q22 67 22 49V24Z" fill="#1b1630" />
      <path d="M50 16L73 27V49Q73 64 50 80Q27 64 27 49V27Z" fill="currentColor" opacity=".19" />
      <path d="M50 22L56 36L72 38L60 49L63 64L50 56L37 64L40 49L28 38L44 36Z" fill="currentColor" />
      <path d="M50 22V44L28 38L44 36Z" fill="#fff" opacity=".62" />
      <path d="M50 44L72 38L60 49L63 64Z" fill="#45184e" opacity=".26" />
      {Array.from({ length: index + 1 }, (_, i) => (
        <circle key={i} cx={50 + (i - index / 2) * 5} cy="68" r="1.8" fill="currentColor" />
      ))}
    </svg>
  );
}

export default function CompetitionPanel({
  progress,
  lang,
}: {
  progress: Competition;
  lang: Lang;
}) {
  const ar = lang === 'ar';
  const { xp, level, tier, daily, rivals } = progress;
  const current = xp % XP.perLevel;
  const next = TIERS.find((item) => item.level > level);
  const n = (value: number) => num(value, lang);
  const locale = ar ? 'ar-EG' : 'en-US';
  const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' });
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  const completed = daily.filter((goal) => goal.progress === goal.target).length;
  return (
    <div className={s.panel}>
      <section className={s.rank} style={accent(tier)} data-tier={tier}>
        <div className={s.intro}>
          <Insignia tier={tier} />
          <div>
            <small>
              {ar ? 'رتبتك' : 'Your rank'} · {ar ? 'المستوى' : 'Level'} {n(level)}
            </small>
            <h3>{tiers[tier][lang]}</h3>
            <bdi dir="ltr" data-total-xp={xp}>
              {n(xp)} XP
            </bdi>
          </div>
        </div>
        <div className={s.level}>
          <span>
            {ar ? 'المستوى' : 'Level'} {n(level)}
          </span>
          <bdo dir="ltr">
            {n(current)} / {n(XP.perLevel)} XP
          </bdo>
          <span>
            {ar ? 'المستوى' : 'Level'} {n(level + 1)}
          </span>
        </div>
        <progress
          value={current}
          max={XP.perLevel}
          aria-label={ar ? 'تقدّم المستوى' : 'Level progress'}
        />
        <details className={s.ladder}>
          <summary>
            {next ? (
              <span>
                {ar ? 'فاضل' : 'Next rank in'}{' '}
                <bdi dir="ltr">{n((next.level - 1) * XP.perLevel - xp)} XP</bdi>{' '}
                {ar ? 'على رتبة' : '·'} {tiers[next.id][lang]}
              </span>
            ) : (
              <span>{ar ? 'وصلت لأعلى رتبة!' : 'Highest rank reached!'}</span>
            )}
            <b>
              {ar ? 'كل الرتب' : 'All ranks'} <ChevronDown size={14} />
            </b>
          </summary>
          <ol>
            {TIERS.map((item) => (
              <li key={item.id} aria-current={item.id === tier} style={accent(item.id)}>
                <Insignia tier={item.id} />
                <strong>{tiers[item.id][lang]}</strong>
                <span>
                  {ar ? 'مستوى' : 'Lv.'} {n(item.level)}
                </span>
              </li>
            ))}
          </ol>
          <p>
            {ar
              ? `كل ماتش مكتمل بـ${n(XP.match)} نقطة خبرة، وكل جولة تكسبها بـ${n(XP.roundWin)}. المركز الأول بيزوّدك ${n(XP.win)} كمان، حتى في التعادل.`
              : `Earn ${XP.match} XP per finished match and ${XP.roundWin} per round won. First place adds ${XP.win} XP, including ties.`}
          </p>
        </details>
      </section>
      <section className={s.daily}>
        <h3>
          <Target size={19} />
          {ar ? 'تحديات النهارده' : 'Daily challenges'}
          <bdo dir="ltr">
            {n(completed)} / {n(daily.length)}
          </bdo>
        </h3>
        <ul>
          {daily.map((m) => {
            const goal = goals[m.goal];
            const done = m.progress >= m.target;
            const Icon = done ? Check : goal.Icon;
            return (
              <li key={m.goal} data-goal={m.goal} data-done={done}>
                <i>
                  <Icon size={17} strokeWidth={2.5} />
                </i>
                <div>
                  <div className={s.goal}>
                    <strong>{goal[lang]}</strong>
                    <bdo dir="ltr">
                      {n(m.progress)}/{n(m.target)}
                    </bdo>
                  </div>
                  <progress aria-label={goal[lang]} max={m.target} value={m.progress} />
                </div>
                <bdi dir="ltr">+{n(m.bonus)} XP</bdi>
              </li>
            );
          })}
        </ul>
        <small>
          <Clock3 size={13} />
          {ar ? 'بتتجدّد الساعة' : 'Resets at'} <bdi>{time.format(progress.resetAt)}</bdi> ·{' '}
          {ar ? 'المكافآت تلقائية' : 'Auto-awarded'}
        </small>
      </section>
      <p className={s.rule}>
        {ar
          ? 'كمّل ماتش سريع أو خاص من غير بوتات عشان تكسب خبرة وتحقّق التحديات.'
          : 'Finish a quick or private match without bots to earn XP and complete challenges.'}
      </p>
      <section className={s.friends}>
        <h3>
          <Swords size={19} />
          {ar ? 'مواجهات الصحاب' : 'Friends head-to-head'}
        </h3>
        {!rivals.length ? (
          <p>
            {ar
              ? 'افتح أوضة بكود وكمّل ماتش مع صحابك عشان تسجّلوا أول مواجهة.'
              : 'Finish a match with friends in a private room to start your record.'}
          </p>
        ) : (
          <>
            <p>
              {ar
                ? 'آخر ١٢ منافس في الأوض الخاصة. دوس على الاسم عشان تشوف آخر ٥ نتايج.'
                : 'Your 12 most recent private-room rivals. Select a name for the last five scores.'}
            </p>
            {rivals.map((r, i) => (
              <details key={i} className={s.rival}>
                <summary>
                  <Portrait skin={r.skin} size={40} />
                  <div>
                    <bdi>{r.name}</bdi>
                    <small>{date.format(r.recent[0].at)}</small>
                  </div>
                  <span>
                    <b>{n(r.wins)}</b>
                    {ar ? 'فوز' : 'Wins'}
                  </span>
                  <span>
                    <b>{n(r.draws)}</b>
                    {ar ? 'تعادل' : 'Draws'}
                  </span>
                  <span>
                    <b>{n(r.losses)}</b>
                    {ar ? 'خسارة' : 'Losses'}
                  </span>
                  <ChevronDown size={16} />
                </summary>
                {r.recent.map((score, j) => (
                  <div key={j} className={s.score}>
                    <small>
                      {date.format(score.at)} · {time.format(score.at)}
                    </small>
                    <span>
                      {ar ? 'إنت' : 'You'} <bdi>{n(score.mine)}</bdi> – <bdi>{n(score.theirs)}</bdi>
                    </span>
                    <strong data-result={Math.sign(score.mine - score.theirs)}>
                      {score.mine === score.theirs
                        ? ar
                          ? 'تعادل'
                          : 'Draw'
                        : score.mine > score.theirs
                          ? ar
                            ? 'كسبت'
                            : 'Won'
                          : ar
                            ? 'خسرت'
                            : 'Lost'}
                    </strong>
                  </div>
                ))}
              </details>
            ))}
          </>
        )}
      </section>
    </div>
  );
}
