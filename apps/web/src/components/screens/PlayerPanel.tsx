import { useEffect, useState, type CSSProperties } from 'react';
import Image from 'next/image';
import {
  Asterisk,
  Check,
  CircleUserRound,
  Gamepad2,
  Medal,
  MoveHorizontal,
  ShieldCheck,
  Shirt,
  Star,
  Trophy,
} from 'lucide-react';
import { COLORS, REWARDS, SKINS, type RewardSkin, type Skin } from '@chaos/shared';
import { serverUrl, type Identity } from '../../lib/client';
import { achievementText, type Lang } from '../../lib/i18n';
import { cast, previewColor } from '../characters';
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
  saveSkin: (skin: Skin) => Promise<void>;
  setModal: (next: 'wardrobe' | 'stats' | null) => void;
};
type Summary = {
  stats: { matches: number; wins: number; points: number };
  unlocked: RewardSkin[];
};

export function Portrait({ skin, size }: { skin: Skin; size: number }) {
  return skin in REWARDS ? (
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

export function CharacterPreview({ skin, color, lang }: Pick<Props, 'skin' | 'color' | 'lang'>) {
  const ar = lang === 'ar';
  return (
    <div className={s.showroom} style={{ '--accent': COLORS[color] } as CSSProperties}>
      <Showcase kind="wardrobe" actors={[{ id: 'preview', color, skin }]} ar={ar}>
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
  const label = (id: Skin) => characterName(id, lang);
  const available = SKINS.filter(
    (id) => !(id in REWARDS) || summary?.unlocked.includes(id as RewardSkin),
  );
  const user = identity?.user;
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  async function logout() {
    setSigningOut(true);
    try {
      const response = await fetch(serverUrl() + '/api/logout', { method: 'POST', credentials: 'include' });
      if (!response.ok) throw new Error();
      localStorage.removeItem('chaos.skin');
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
  return (
    <div className={s.content}>
      <CharacterPreview {...{ skin, color, lang }} />
      {wardrobe ? (
        <div className={s.tools}>
          <div className={s.line}>
            <h3>{ar ? 'اختار شخصيتك' : 'Choose your character'}</h3>
            <span>
              {num(available.length, lang)} {ar ? 'متاحين' : 'available'}
            </span>
          </div>
          <div className={s.roster}>
            {available.map((id) => (
              <button
                key={id}
                style={{ '--accent': COLORS[previewColor(id)] } as CSSProperties}
                aria-pressed={id === skin}
                onClick={() => void saveSkin(id)}
              >
                <Portrait skin={id} size={92} />
                <strong>{label(id)}</strong>
                {id === skin && (
                  <i>
                    <Check size={13} strokeWidth={3.5} />
                  </i>
                )}
              </button>
            ))}
          </div>
          <p className={s.hint}>
            <Medal size={16} />
            {ar
              ? 'اكسب إنجازات عشان تفتح شخصيات إضافية.'
              : 'Earn achievements to unlock more characters.'}
          </p>
          <button className="btn btn-primary" onClick={() => setModal(null)}>
            <Check size={18} />
            {t.save}
          </button>
        </div>
      ) : (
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
          {user && <>
            <button className="btn btn-secondary" disabled={signingOut} onClick={logout}>
              {ar ? 'سجّل الخروج والعب كضيف' : 'Sign out and play as guest'}
            </button>
            {logoutError && <p role="alert">{ar ? 'تعذّر تسجيل الخروج. جرّب تاني.' : 'Could not sign out. Please retry.'}</p>}
          </>}
          {!user &&
            identity &&
            (identity.googleEnabled ? (
              <>
                <p className={s.hint}>{t.noAccount}</p>
                <a
                  className="btn btn-secondary"
                  href={`${serverUrl()}/auth/google`}
                >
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
      )}
    </div>
  );
}
