import { useState } from 'react';
import Image from 'next/image';
import { CONFIG, type GameKind } from '@chaos/shared';
import {
  Check,
  ChevronDown,
  CircleAlert,
  Gauge,
  Activity,
  Keyboard,
  LoaderCircle,
  MessageCircleOff,
  Music,
  RotateCcw,
  Smartphone,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  Zap,
} from 'lucide-react';
import { arenaCovers as covers } from './arenaCovers';
import { gameText } from '../../lib/i18n';
import type { ModalProps } from './ModalDialog';
import { Portrait } from './PlayerPanel';
import { defaultSettings, num } from './types';
import s from './GuidePanels.module.css';

type GuideProps = Pick<
  ModalProps,
  'lang' | 't' | 'feedback' | 'setFeedback' | 'sent' | 'busy' | 'onReport'
>;

export function Guide({ lang, t, feedback, setFeedback, sent, busy, onReport }: GuideProps) {
  const ar = lang === 'ar';
  const [game, setGame] = useState<GameKind>('tiles');
  const games = gameText[lang];
  const current = games[game];
  const seconds = num(CONFIG.voteMs / 1000, lang);
  return (
    <div className={s.body}>
      <div className={s.top}>
        <strong>{ar ? 'اختار ساحة وشوف إزاي تكسب' : 'Choose an arena to learn the rules'}</strong>
        <small dir="ltr">CHAOS ROOM / HELP</small>
      </div>
      <div className={s.choices}>
        {(Object.keys(covers) as GameKind[]).map((id) => (
          <button key={id} aria-pressed={game === id} onClick={() => setGame(id)}>
            <Image src={covers[id]} alt="" unoptimized />
            <span>{games[id].title}</span>
          </button>
        ))}
      </div>
      <section className={s.lesson} aria-live="polite">
        <div className={s.art} key={game}>
          <Image src={covers[game]} alt="" unoptimized />
          <div>
            <h3>{current.title}</h3>
            <p>{current.goal}</p>
          </div>
        </div>
        <div className={s.vote}>
          <h3>
            <Zap size={18} />
            {ar ? 'صوّت بحركتك' : 'Vote by moving'}
          </h3>
          <p>
            {ar
              ? `عندك ${seconds} ثواني تقف في منطقة A أو B قبل الجولة.`
              : `Stand in zone A or B within ${seconds} seconds before the round.`}
          </p>
          {current.rules.map((rule, i) => (
            <div key={i}>
              <b>{i ? 'B' : 'A'}</b>
              {rule}
            </div>
          ))}
          <p>
            {ar
              ? 'الأغلبية بتختار القاعدة، واللي صوّتوا للاختيار التاني بياخدوا اندفاع إضافي.'
              : 'The majority picks the rule. Players on the other side get an extra dash.'}
          </p>
        </div>
      </section>
      <div className={s.controls}>
        <div>
          <Keyboard />
          <div>
            <b>{ar ? 'الكيبورد' : 'Keyboard'}</b>
            <p>{t.controls}</p>
          </div>
        </div>
        <div>
          <Smartphone />
          <div>
            <b>{ar ? 'الموبايل' : 'Mobile'}</b>
            <p>
              {ar
                ? 'اسحب عصاية الحركة واضغط «اندفاع» عشان تسرّع.'
                : 'Drag the joystick to move and tap Dash for a burst of speed.'}
            </p>
          </div>
        </div>
      </div>
      <div className={s.win}>
        <Trophy size={17} />
        {ar
          ? 'صاحب أعلى مجموع نقاط في آخر الماتش هو اللي بيكسب.'
          : 'The highest total score across all rounds wins the match.'}
      </div>
      <details className={s.report}>
        <summary>
          <CircleAlert size={17} />
          {t.report}
          <ChevronDown size={17} />
        </summary>
        {sent ? (
          <p role="status">
            <Check size={17} />
            {t.sent}
          </p>
        ) : (
          <>
            <textarea
              aria-label={t.report}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              minLength={5}
              maxLength={1000}
              placeholder={
                ar
                  ? 'إيه اللي حصل؟ اكتب ٥ حروف على الأقل.'
                  : 'What happened? Enter at least 5 characters.'
              }
            />
            <div>
              <a href="/privacy" target="_blank" rel="noreferrer">
                {ar ? 'سياسة الخصوصية' : 'Privacy policy'}
              </a>
              <button
                className="btn btn-secondary"
                disabled={busy || feedback.trim().length < 5}
                onClick={() => void onReport()}
              >
                {busy && <LoaderCircle className="spin" size={17} />}
                {t.send}
              </button>
            </div>
          </>
        )}
      </details>
    </div>
  );
}

export function Preferences({
  lang,
  t,
  settings,
  setSettings,
}: Pick<ModalProps, 'lang' | 't' | 'settings' | 'setSettings'>) {
  const ar = lang === 'ar';
  const options = [
    [
      'sound',
      Volume2,
      ar ? 'أصوات الأزرار والعد التنازلي والاندفاع.' : 'Button clicks, countdowns and dashes.',
    ],
    [
      'crowd',
      Users,
      ar ? 'تشجيع وضحك الجمهور مع المؤثرات الصوتية.' : 'Cheers and laughter when sound effects are on.',
    ],
    [
      'music',
      Music,
      ar ? 'موسيقى الخلفية في القوائم والجولات.' : 'Background music in menus and rounds.',
    ],
    [
      'motion',
      Sparkles,
      ar ? 'قلّل حركة الخلفية واهتزاز الكاميرا.' : 'Limit background motion and camera shake.',
    ],
    [
      'haptics',
      Smartphone,
      ar ? 'اهتزاز خفيف عند التصادم أو تمرير القنبلة على الأجهزة الداعمة.' : 'Feel impacts and bomb passes on supported devices.',
    ],
    [
      'mute',
      MessageCircleOff,
      ar ? 'اخفي شات اللوبي وردود الفعل عندك.' : 'Hide lobby chat and reactions on your screen.',
    ],
    [
      'meter',
      Activity,
      ar ? 'اعرض الفريمات في الثانية وأطول فاصل بين تحديثات اللعب (Δ).' : 'Show FPS and the longest gap between game updates (Δ).',
    ],
  ] as const;
  return (
    <div className={s.prefs}>
      <div className={s.stage}>
        <div aria-hidden="true" className={s.wave} data-active={settings.music && !settings.motion}>
          {Array.from({ length: 29 }, (_, i) => (
            <i
              key={i}
              style={{ height: 10 + ((i * 37) % 78) + '%', animationDelay: -i * 0.13 + 's' }}
            />
          ))}
        </div>
        <Portrait skin="headphones" size={210} />
        <h3>{ar ? 'العب على مزاجك' : 'Play your way'}</h3>
        <p>
          {ar
            ? 'اختياراتك بتتحفظ تلقائيًا على الجهاز ده.'
            : 'Your preferences are saved automatically on this device.'}
        </p>
      </div>
      <div className={s.options}>
        <label className={s.quality}>
          <span><Gauge size={20} /></span>
          <div>
            <strong>{ar ? 'جودة الرسوم' : 'Graphics'}</strong>
            <p>{ar ? 'اختار خفيف لتقليل دقة الساحة والمؤثرات.' : 'Lite lowers arena resolution and effects.'}</p>
          </div>
          <select
            aria-label={ar ? 'جودة الرسوم' : 'Graphics'}
            value={settings.graphics}
            onChange={(e) => {
              const graphics = e.currentTarget.value;
              if (graphics === 'auto' || graphics === 'lite' || graphics === 'full')
                setSettings((previous) => ({ ...previous, graphics }));
            }}
          >
            <option value="auto">{ar ? 'تلقائي' : 'Auto'}</option>
            <option value="lite">{ar ? 'خفيف' : 'Lite'}</option>
            <option value="full">{ar ? 'عالي' : 'High'}</option>
          </select>
        </label>
        {options.map(([key, Icon, description]) => (
          <label key={key}>
            <span>
              <Icon size={20} />
            </span>
            <div>
              <strong>{t[key]}</strong>
              <p>{description}</p>
            </div>
            <input
              type="checkbox"
              role="switch"
              aria-label={t[key]}
              checked={settings[key]}
              onChange={(e) => {
                const checked = e.currentTarget.checked;
                setSettings((previous) => ({ ...previous, [key]: checked }));
              }}
            />
          </label>
        ))}
        <button
          disabled={settings.graphics === defaultSettings.graphics && options.every(([key]) => settings[key] === defaultSettings[key])}
          onClick={() => setSettings(defaultSettings)}
        >
          <RotateCcw size={15} />
          {ar ? 'رجّع الإعدادات الأصلية' : 'Restore defaults'}
        </button>
      </div>
    </div>
  );
}
