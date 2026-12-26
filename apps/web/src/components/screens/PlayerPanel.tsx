import { useEffect, useState, type CSSProperties } from 'react';
import Image from 'next/image';
import {
  Asterisk,
  Check,
  CircleUserRound,
  Gamepad2,
  Medal,
  LockKeyhole,
  Zap,
  Music2,
  Footprints,
  Orbit,
  ChevronsUp,
  Shuffle,
  MoveHorizontal,
  ShieldCheck,
  Shirt,
  Star,
  Trophy,
} from 'lucide-react';
import {
  COLORS,
  REWARDS,
  SKINS,
  DANCES,
  TRAILS,
  danceFor,
  trailFor,
  flairId,
  isHelmet,
  type RewardSkin,
  type Skin,
  type Trail,
} from '@chaos/shared';
import { serverUrl, type Identity } from '../../lib/client';
import { achievementText, type Lang } from '../../lib/i18n';
import { cast, previewColor, trailColors } from '../characters';
import Avatar from '../Avatar';
import Showcase from '../Showcase';
import { num, type Words } from './types';
import s from './PlayerPanel.module.css';

type Props = {
  wardrobe: boolean;
  identity: Identity | null;
  lang: Lang;
  t: Words;
  name: string;
  skin: Skin;
  color: number;
  flair: number;
  inRoom: boolean;
  saveSkin: (skin: Skin, flair: number) => Promise<boolean>;
  setModal: (next: 'wardrobe' | 'stats' | null) => void;
};
type Summary = {
  stats: { matches: number; wins: number; points: number };
  unlocked: RewardSkin[];
};

export function Portrait({ skin, size }: { skin: Skin; size: number }) {
  return skin in REWARDS || isHelmet(skin) ? (
    <Avatar skin={skin} color={COLORS[previewColor(skin)]} size={size} />
  ) : (
    <Image
      alt=""
      src={`/characters/${skin}.webp`}
      width={size}
      height={size}
      unoptimized
      draggable={false}
    />
  );
}

const characterName = (id: Skin, lang: Lang) =>
  id in REWARDS
    ? achievementText[lang][id as RewardSkin].skin
    : cast[id as keyof typeof cast][lang];

const moves = {
  auto: ['تلقائي', 'Auto', Shuffle, '#c6fa6e'],
  shuffle: ['خطوتين', 'Shuffle', Footprints, '#ffad78'],
  twirl: ['دوّامة', 'Twirl', Orbit, '#86eaff'],
  bounce: ['نطّة', 'Bounce', ChevronsUp, '#e8a1ff'],
} as const;
const trails = {
  classic: ['لونك', 'Player color'],
  comet: ['مذنّب', 'Comet'],
  polar: ['جليد', 'Polar'],
  pulse: ['نبض', 'Pulse'],
} as const;

function TrailPreview({ trail, color }: { trail: Trail; color: string }) {
  const [a, b] = trail === 'classic' ? [color, color] : trailColors[trail];
  return (
    <svg viewBox="0 0 126 56" fill="none" aria-hidden="true" strokeLinecap="round">
      <g transform="rotate(-12 63 28)">
        {trail === 'pulse' ? (
          <>
            <path d="M10 29 Q28 5 49 28T92 28" stroke={a} strokeWidth="5" />
            <path d="M24 28 Q39 48 58 28T94 28" stroke={b} strokeWidth="5" />
          </>
        ) : trail === 'comet' ? (
          <>
            <path d="M6 26L93 18L102 31L89 39Z" fill={a} />
            <path d="M37 23L95 22L96 35Z" fill={b} />
            <path d="M29 15H53M60 42H72" stroke={b} strokeWidth="3" />
          </>
        ) : (
          <>
            <path d="M20 19H91M34 37H91" stroke={a} strokeWidth="5" />
            {trail === 'polar' ? (
              <path d="M62 9L70 19L62 29L55 19ZM24 31L29 37L24 43L19 37Z" fill={b} />
            ) : (
              <path d="M8 28H79" stroke={a} strokeWidth="3" />
            )}
          </>
        )}
        <circle cx="95" cy="28" r="14" fill={a} />
        <circle cx="95" cy="28" r="9" fill={b} />
        <path d="M95 20L97 26L103 28L97 30L95 36L93 30L87 28L93 26Z" fill="white" />
      </g>
    </svg>
  );
}

export function CharacterPreview({
  skin,
  color,
  lang,
  flair,
  previewTrail,
}: Pick<Props, 'skin' | 'color' | 'lang'> & { flair?: number; previewTrail?: Trail }) {
  const ar = lang === 'ar';
  return (
    <div className={s.showroom} style={{ '--accent': COLORS[color] } as CSSProperties}>
      {previewTrail && (
        <div className={s.streak} data-trail={previewTrail}>
          <TrailPreview trail={previewTrail} color={COLORS[color]} />
        </div>
      )}
      <Showcase kind="wardrobe" actors={[{ id: 'preview', color, skin, flair }]} ar={ar}>
        <Portrait skin={skin} size={155} />
      </Showcase>
      <div className={s.caption}>
        <strong aria-live="polite">
          <Asterisk />
          {characterName(skin, lang)}
          <Asterisk />
        </strong>
        <span>
          <MoveHorizontal size={16} />
          {ar ? 'اسحب عشان تلف الشخصية' : 'Drag to rotate'}
        </span>
      </div>
    </div>
  );
}

export default function PlayerPanel({
  wardrobe,
  identity,
  lang,
  t,
  name,
  color,
  skin,
  flair,
  inRoom,
  saveSkin,
  setModal,
}: Props) {
  const ar = lang === 'ar';
  const [summary, setSummary] = useState<Summary | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setSummary(null);
    fetch(`${serverUrl()}/api/history`, { credentials: 'include', signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) return;
        const data: Summary = await res.json();
        if (!controller.signal.aborted) setSummary(data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [identity?.id]);
  const available = SKINS.filter(
    (id) => !(id in REWARDS) || summary?.unlocked.includes(id as RewardSkin),
  );
  const user = identity?.user;
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  async function logout() {
    setSigningOut(true);
    try {
      const response = await fetch(serverUrl() + '/api/logout', {
        method: 'POST',
        credentials: 'include',
      });
      if (!response.ok) throw new Error();
      localStorage.removeItem('chaos.skin');
      localStorage.removeItem('chaos.flair');
      localStorage.removeItem('chaos.name');
      window.location.replace('/');
    } catch {
      setSigningOut(false);
      setLogoutError(true);
    }
  }
  const metrics = [
    [Gamepad2, ar ? 'ماتشات' : 'Matches', summary?.stats.matches],
    [Trophy, ar ? 'انتصارات' : 'Wins', summary?.stats.wins],
    [Star, ar ? 'نقط' : 'Points', summary?.stats.points],
  ] as const;
  if (wardrobe)
    return <Wardrobe {...{ skin, flair, color, inRoom, available, lang, t, saveSkin, setModal }} />;
  return (
    <div className={s.content}>
      <CharacterPreview {...{ skin, color, lang }} />
      <div className={s.tools}>
        <div className={s.identity}>
          <span>
            <ShieldCheck size={15} />
            {user ? t.linked : ar ? 'حساب ضيف' : 'Guest profile'}
          </span>
          <h3 dir="auto">{user?.name || name.trim() || (ar ? 'لاعب جديد' : 'New player')}</h3>
        </div>
        <dl className={s.metrics}>
          {metrics.map(([Icon, title, value]) => (
            <div key={title}>
              <dt>
                <Icon size={18} />
                {title}
              </dt>
              <dd>{value == null ? '—' : num(value, lang)}</dd>
            </div>
          ))}
        </dl>
        {user && (
          <>
            <button className="btn btn-secondary" disabled={signingOut} onClick={logout}>
              {ar ? 'سجّل الخروج والعب كضيف' : 'Sign out and play as guest'}
            </button>
            {logoutError && (
              <p role="alert">
                {ar ? 'تعذّر تسجيل الخروج. جرّب تاني.' : 'Could not sign out. Please retry.'}
              </p>
            )}
          </>
        )}
        {!user &&
          identity &&
          (identity.googleEnabled ? (
            <>
              <p className={s.hint}>{t.noAccount}</p>
              <a className="btn btn-secondary" href={`${serverUrl()}/auth/google`}>
                <CircleUserRound size={18} />
                {t.google}
              </a>
            </>
          ) : (
            <p className={s.hint}>{t.googleUnavailable}</p>
          ))}
        <div className={s.actions}>
          <button className="btn btn-secondary" onClick={() => setModal('wardrobe')}>
            <Shirt size={17} />
            {t.wardrobe}
          </button>
          <button className="btn btn-primary" onClick={() => setModal('stats')}>
            <Trophy size={17} />
            {t.stats}
          </button>
        </div>
      </div>
    </div>
  );
}

function Wardrobe({
  skin,
  flair,
  color,
  inRoom,
  available,
  lang,
  t,
  saveSkin,
  setModal,
}: Pick<Props, 'skin' | 'flair' | 'color' | 'inRoom' | 'lang' | 't' | 'saveSkin' | 'setModal'> & {
  available: Skin[];
}) {
  const ar = lang === 'ar';
  const [tab, selectTab] = useState<'skins' | 'dance' | 'dash'>('skins');
  const [picked, pick] = useState(skin);
  const [lockedPreview, preview] = useState<RewardSkin | null>(null);
  const [dance, setDance] = useState(danceFor(flair));
  const [trail, setTrail] = useState(trailFor(flair));
  const [saving, setSaving] = useState(false);
  const shown = lockedPreview ?? picked;
  const locked = !available.includes(shown);
  const tint = inRoom ? color : previewColor(shown);
  const nextFlair = flairId(dance, trail);
  const tabs = [
    ['skins', Shirt, ar ? 'الشخصيات' : 'Characters'],
    ['dance', Music2, ar ? 'الرقصات' : 'Dances'],
    ['dash', Zap, ar ? 'الاندفاع' : 'Dash'],
  ] as const;
  const hints = {
    skins:
      available.length === SKINS.length
        ? ar
          ? 'فتحت كل الشخصيات!'
          : 'All characters unlocked!'
        : ar
          ? 'اضغط على أي قفل عشان تعرف إزاي تفتح الشخصية.'
          : 'Select a locked character to see how to unlock it.',
    dance: ar
      ? 'ارقص لما تجهز في الأوضة ولما تكسب الماتش.'
      : 'Dance when you ready up and when you win.',
    dash: ar
      ? 'اختار الأثر اللي بتسيبه وراك وقت الاندفاع.'
      : 'Choose the trail you leave behind when you dash.',
  };
  const hint = locked ? achievementText[lang][shown as RewardSkin].goal : hints[tab];
  async function save() {
    if (saving || locked) return;
    setSaving(true);
    try {
      if ((shown === skin && flair === nextFlair) || (await saveSkin(shown, nextFlair)))
        setModal(null);
    } finally {
      setSaving(false);
    }
  }
  function mark(selected: boolean, blocked = false) {
    return blocked || selected ? (
      <i>{blocked ? <LockKeyhole size={12} /> : <Check size={13} strokeWidth={3.5} />}</i>
    ) : null;
  }
  const HintIcon = locked ? LockKeyhole : tab === 'dance' ? Music2 : tab === 'dash' ? Zap : Medal;
  return (
    <div className={s.content + ' ' + s.wardrobe}>
      <CharacterPreview
        skin={shown}
        color={tint}
        lang={lang}
        flair={tab === 'dance' ? nextFlair : undefined}
        previewTrail={tab === 'dash' ? trail : undefined}
      />
      <div className={s.tools}>
        <div className={s.tabs}>
          {tabs.map(([id, Icon, title]) => (
            <button
              key={id}
              disabled={saving}
              aria-current={tab === id}
              onClick={() => {
                selectTab(id);
                preview(null);
              }}
            >
              <Icon size={16} />
              {title}
            </button>
          ))}
        </div>
        <div className={s.roster} data-section={tab}>
          {tab === 'skins'
            ? SKINS.map((id) => {
                const blocked = !available.includes(id);
                return (
                  <button
                    key={id}
                    disabled={saving}
                    style={{ '--accent': COLORS[previewColor(id)] } as CSSProperties}
                    aria-pressed={shown === id}
                    data-locked={blocked}
                    aria-label={
                      characterName(id, lang) + (blocked ? (ar ? ' مقفول' : ' locked') : '')
                    }
                    onClick={() => {
                      if (blocked) preview(id as RewardSkin);
                      else {
                        preview(null);
                        pick(id);
                      }
                    }}
                  >
                    <Portrait skin={id} size={80} />
                    <strong>
                      {id === 'champion'
                        ? ar
                          ? 'الذهبي'
                          : 'Gold'
                        : id === 'headphones' && ar
                          ? 'دي جي'
                          : characterName(id, lang)}
                    </strong>
                    {mark(id === shown, blocked)}
                  </button>
                );
              })
            : tab === 'dance'
              ? DANCES.map((id) => {
                  const [arabic, english, Icon, accent] = moves[id];
                  return (
                    <button
                      key={id}
                      disabled={saving}
                      aria-pressed={dance === id}
                      style={{ '--accent': accent } as CSSProperties}
                      onClick={() => setDance(id)}
                    >
                      <Icon strokeWidth={1.7} />
                      <strong>{ar ? arabic : english}</strong>
                      {mark(dance === id)}
                    </button>
                  );
                })
              : TRAILS.map((id) => (
                  <button
                    key={id}
                    disabled={saving}
                    aria-pressed={trail === id}
                    style={
                      {
                        '--accent': id === 'classic' ? COLORS[tint] : trailColors[id][0],
                      } as CSSProperties
                    }
                    onClick={() => setTrail(id)}
                  >
                    <TrailPreview trail={id} color={COLORS[tint]} />
                    <strong>{trails[id][ar ? 0 : 1]}</strong>
                    {mark(id === trail)}
                  </button>
                ))}
        </div>
        <p className={s.hint} aria-live="polite">
          <HintIcon size={16} />
          {hint}
        </p>
        <button className="btn btn-primary" disabled={saving || locked} onClick={save}>
          {locked ? <LockKeyhole size={16} /> : <Check size={18} />}
          {locked ? (ar ? 'مقفول' : 'Locked') : t.save}
        </button>
      </div>
    </div>
  );
}
