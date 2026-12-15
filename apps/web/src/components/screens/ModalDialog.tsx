import type { Dispatch, RefObject, SetStateAction } from 'react';
import { useEffect, useState } from 'react';
import {
  ArrowUpLeft,
  ArrowUpRight,
  Check,
  CircleUserRound,
  HelpCircle,
  LoaderCircle,
  ShieldCheck,
  Shirt,
  Trophy,
  X,
} from 'lucide-react';
import { COLORS, REWARDS, SKINS, type RewardSkin, type Skin } from '@chaos/shared';
import { serverUrl, type Identity } from '../../lib/client';
import { achievementText, type Lang } from '../../lib/i18n';
import Avatar from '../Avatar';
import Showcase from '../Showcase';
import type { Settings } from '../GameBoard';
import StatsView from './StatsView';
import type { Connection, Words } from './types';

export type Modal =
  | 'create'
  | 'join'
  | 'quickMatch'
  | 'settings'
  | 'wardrobe'
  | 'account'
  | 'help'
  | 'leave'
  | 'stats'
  | null;

type Props = {
  dialog: RefObject<HTMLDialogElement | null>;
  modal: Exclude<Modal, null>;
  setModal: (m: Modal) => void;
  lang: Lang;
  t: Words;
  name: string;
  setName: (v: string) => void;
  code: string;
  setCode: (v: string) => void;
  skin: Skin;
  color: number;
  saveSkin: (value: Skin) => Promise<void>;
  settings: Settings;
  setSettings: Dispatch<SetStateAction<Settings>>;
  identity: Identity | null;
  connection: Connection;
  showNetwork: boolean;
  busy: boolean;
  error: string;
  feedback: string;
  setFeedback: (v: string) => void;
  sent: boolean;
  onEnter: (type: 'create' | 'join' | 'quickMatch') => Promise<void>;
  onReport: () => Promise<void>;
  onLeave: () => Promise<void>;
};

export default function ModalDialog({
  dialog,
  modal,
  setModal,
  lang,
  t,
  name,
  setName,
  code,
  setCode,
  skin,
  color,
  saveSkin,
  settings,
  setSettings,
  identity,
  connection,
  showNetwork,
  busy,
  error,
  feedback,
  setFeedback,
  sent,
  onEnter,
  onReport,
  onLeave,
}: Props) {
  const Arrow = lang === 'ar' ? ArrowUpLeft : ArrowUpRight;
  const ar = lang === 'ar';
  const [unlocked, setUnlocked] = useState<RewardSkin[] | null>(null);
  useEffect(() => {
    if (modal !== 'wardrobe') return;
    const controller = new AbortController();
    setUnlocked(null);
    fetch(`${serverUrl()}/api/history`, { credentials: 'include', signal: controller.signal })
      .then(async (res) => {
        if (res.ok) setUnlocked((await res.json()).unlocked ?? []);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [modal, identity?.id]);
  const title = {
    create: t.play,
    join: t.join,
    quickMatch: t.quickMatch,
    settings: t.settings,
    wardrobe: t.wardrobe,
    account: t.account,
    help: t.help,
    leave: ar ? 'الرجوع للرئيسية' : 'Back to home',
    stats: t.stats,
  }[modal];

  const inputClass =
    'w-full rounded-xl border border-white/15 bg-[#0e1118] px-3.5 py-3 text-sm text-ink placeholder:text-[#6e7688] focus:border-lime focus:shadow-[0_0_0_3px_#c6fa6e1a] transition';

  return (
    <dialog
      ref={dialog}
      className={`fixed inset-0 m-auto h-fit max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl border border-white/15 bg-gradient-to-br from-[#212532] to-[#151822] text-ink p-5 sm:p-7 shadow-[inset_0_1px_0_#ffffff1c,0_32px_96px_#000000b3] ${
        modal==='wardrobe'?'w-[min(680px,calc(100vw-24px))]':modal === 'stats'
          ? 'w-[min(520px,calc(100vw-30px))]'
          : 'w-[min(450px,calc(100vw-30px))]'
      }`}
      aria-labelledby="modal-title"
      onCancel={(event) => {
        event.preventDefault();
        setModal(null);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) setModal(null);
      }}
    >
      <div className="flex items-center justify-between">
        <span className="section-kicker font-mono text-[10px] font-semibold tracking-widest text-muted" dir="ltr">
          CHAOS ROOM / {modal.toUpperCase()}
        </span>
        <button
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-muted hover:bg-white/10 hover:text-ink transition"
          aria-label={t.close}
          onClick={() => setModal(null)}
        >
          <X size={20} />
        </button>
      </div>

      <h2 id="modal-title" className="text-[26px] sm:text-[29px] font-bold mt-2 mb-5">
        {title}
        <span className="text-lime">.</span>
      </h2>

      {modal === 'leave' && (
        <>
          <p className="text-sm leading-relaxed text-muted">
            {ar ? 'لو رجعت للرئيسية هتخرج من الأوضة الحالية.' : 'Going home will leave your current room.'}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button className="btn btn-secondary flex-1" disabled={busy} onClick={() => setModal(null)}>
              {ar ? 'خليك في الأوضة' : 'Stay in room'}
            </button>
            <button className="btn btn-primary flex-1" disabled={busy || connection !== 'online'} onClick={() => void onLeave()}>
              {ar ? 'اخرج للرئيسية' : 'Leave room'}
            </button>
          </div>
        </>
      )}

      {(modal === 'create' || modal === 'join' || modal === 'quickMatch') && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onEnter(modal);
          }}
        >
          <div className="flex items-center justify-center gap-4 rounded-xl bg-[#0e1118aa] border border-white/8 p-2.5">
            <Avatar skin={skin} size={90} />
            <button
              type="button"
              className="flex items-center gap-1.5 text-xs text-lime border-b border-dashed border-lime/50 pb-1 hover:text-white transition"
              onClick={() => setModal('wardrobe')}
            >
              <Shirt size={16} />
              {t.wardrobe}
            </button>
          </div>

          <label className="flex flex-col gap-2 text-xs text-[#cfd4e0] mt-5">
            {t.name}
            <input
              autoFocus
              className={inputClass}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={18}
              pattern="[\p{L}\p{N} _\.\-]+"
              placeholder={ar ? 'هنناديك بإيه؟' : 'What should we call you?'}
              required
            />
          </label>

          {modal === 'join' && (
            <label className="flex flex-col gap-2 text-xs text-[#cfd4e0] mt-4">
              {t.code}
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                dir="ltr"
                className={`${inputClass} font-mono text-[21px] tracking-[5px] text-center`}
                maxLength={6}
                minLength={6}
                pattern="[A-Z2-9]{6}"
                placeholder="ABC234"
                required
              />
            </label>
          )}

          <button
            className="btn btn-primary w-full mt-5"
            disabled={busy || connection !== 'online'}
          >
            {busy ? <LoaderCircle size={18} className="spin" /> : <Arrow size={18} />}{' '}
            {modal === 'quickMatch' ? t.quickMatch : modal === 'create' ? t.create : t.enter}
          </button>

          <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-muted">
            <ShieldCheck size={14} className="text-lime" />
            {t.guest}
          </p>

          {connection !== 'online' && showNetwork && (
            <p role="status" className="mt-3 text-center text-xs text-orange">
              {t[connection]}
            </p>
          )}
        </form>
      )}

      {modal === 'settings' && (
        <div className="divide-y divide-white/10">
          {(['sound', 'music', 'motion', 'mute'] as const).map((key) => (
            <label className="flex items-center justify-between py-4 text-[13px] cursor-pointer" key={key}>
              <span>{t[key]}</span>
              <input
                type="checkbox"
                role="switch"
                checked={settings[key]}
                onChange={(e) => setSettings((s) => ({ ...s, [key]: e.target.checked }))}
                className="appearance-none w-10 h-[23px] rounded-full bg-[#313646] checked:bg-lime relative cursor-pointer transition-colors after:content-[''] after:w-[17px] after:h-[17px] after:rounded-full after:bg-[#e9edf5] checked:after:bg-[#192810] after:absolute after:left-[3px] after:top-[3px] checked:after:translate-x-[17px] after:transition-transform"
              />
            </label>
          ))}
        </div>
      )}

      {modal === 'wardrobe' && (
        <>
          <Showcase kind="wardrobe" actors={[{id:'preview',color,skin}]} ar={ar}>
            <Avatar skin={skin} color={COLORS[color]} size={150}/>
          </Showcase>
          <p className="text-xs leading-relaxed text-muted mb-4">
            {ar?'اسحب عشان تلف الشخصية. اكسب إنجازات عشان تفتح المظاهر المقفولة.':'Drag to rotate. Earn achievements to unlock more looks.'}
          </p>
          <div className="grid grid-cols-3 min-[390px]:grid-cols-4 sm:grid-cols-6 gap-1.5">
            {SKINS.map((s, i) => {
              const achievement = achievementText[lang][s as RewardSkin];
              const locked = achievement && !unlocked?.includes(s as RewardSkin);
              return (
              <button
                key={s}
                className={`flex flex-col items-center rounded-xl border py-2 px-1 transition ${
                  s === skin
                    ? 'border-lime bg-[radial-gradient(circle_at_50%_35%,#c6fa6e1a,#0f1219)] shadow-[0_0_20px_#c6fa6e18]'
                    : 'border-white/12 bg-[#0f1219] hover:border-white/25'
                }`}
                onClick={() => void saveSkin(s)}
                aria-pressed={skin === s}
                disabled={Boolean(locked)}
              >
                <Avatar skin={s} color={COLORS[color]} size={54} />
                <strong className="mt-1.5 text-[10px] font-medium text-center">
                  {
                    achievement?.skin ?? (ar
                      ? ['الكلاسيكي', 'نبتة الفوضى', 'ملك الأوضة', 'دي جي', 'نينجا',
                         'مخلبش', 'شيف شطّة', 'توت عنخ بوت', 'زحلوقة', 'زنبرك']
                      : ['Classic', 'Little sprout', 'Room royalty', 'DJ chaos', 'Ninja',
                         'Clawzilla', 'Chef Chili', 'Tutankhabot', 'Ring Rush', 'Boing'])[i]
                  }
                </strong>
                <span className="mt-1.5 min-h-4 text-[9px] text-lime flex items-center">
                  {locked ? (unlocked ? achievement.title : (ar ? 'تعذّر التحقق بعد' : 'Checking unlock…')) :
                    s === skin ? <Check size={14} /> : achievement ? (ar ? 'اتفتح' : 'Unlocked') : t.free}
                </span>
              </button>
              );
            })}
          </div>
          <button className="btn btn-primary w-full mt-5" onClick={() => setModal(null)}>
            {t.save}
            <Check size={17} />
          </button>
        </>
      )}

      {modal === 'account' && (
        <div className="flex flex-col items-center">
          <Avatar skin={skin} size={110} />
          <p className="my-4 text-[13px] leading-relaxed text-[#c3c9d6] text-center">
            {identity?.user ? `${t.linked}: ${identity.user.name}` : t.noAccount}
          </p>
          {!identity?.user &&
            (identity?.googleEnabled ? (
              <a
                className="btn btn-secondary w-full mt-2"
                href={`${serverUrl()}/auth/google`}
                onClick={async (e) => {
                  e.preventDefault();
                  await saveSkin(skin);
                  window.location.assign(`${serverUrl()}/auth/google`);
                }}
              >
                <CircleUserRound size={18} />
                {t.google}
              </a>
            ) : (
              <div className="w-full rounded-xl border border-lime/30 bg-lime/8 p-3.5 text-[11px] leading-relaxed text-[#cfe0b8] text-center">
                {t.googleUnavailable}
              </div>
            ))}
          <button
            type="button"
            className="btn btn-secondary w-full mt-3"
            onClick={() => setModal('stats')}
          >
            <Trophy size={17} />
            {t.stats}
          </button>
        </div>
      )}

      {modal === 'stats' && <StatsView lang={lang} t={t} />}

      {modal === 'help' && (
        <div>
          <div className="divide-y divide-white/10">
            {[
              ar
                ? '٨ ثواني تختار فيهم القاعدة بالحركة.'
                : '8 seconds to vote by moving into a zone.',
              ar
                ? 'الأغلبية تختار، والأقلية تاخد اندفاع إضافي.'
                : 'The majority picks the rule. The minority gets a bonus dash.',
              ar ? 'اللي يجمع أعلى مجموع نقاط يكسب.' : 'Highest total score wins.',
            ].map((rule, i) => (
              <p key={i} className="flex items-center gap-3 py-3 text-xs leading-relaxed">
                <b className="font-mono text-[11px] text-lime">0{i + 1}</b>
                {rule}
              </p>
            ))}
          </div>
          <p className="my-3.5 rounded-xl bg-[#0e1118] border border-white/10 p-3 text-[11px] text-[#c2c8d6]">
            {t.controls}
          </p>
          <h3 className="text-sm font-bold mt-5 mb-3">{t.report}</h3>
          {sent ? (
            <p className="flex items-center gap-2 py-5 text-[13px] text-lime">
              <Check size={18} />
              {t.sent}
            </p>
          ) : (
            <>
              <textarea
                aria-label={t.report}
                className={`${inputClass} min-h-[104px] text-xs leading-relaxed resize-y`}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                minLength={5}
                maxLength={1000}
                placeholder={
                  ar
                    ? 'إيه اللي حصل؟ ولو فيه خطوات للمشكلة اكتبها.'
                    : 'What happened? Include steps if possible.'
                }
              />
              <button
                className="btn btn-secondary w-full mt-3"
                disabled={busy || feedback.trim().length < 5}
                onClick={() => void onReport()}
              >
                {busy ? <LoaderCircle className="spin" size={17} /> : <HelpCircle size={17} />}{' '}
                {t.send}
              </button>
            </>
          )}
          <p className="mt-4 text-center text-[10px] leading-relaxed text-muted">
            {ar
              ? 'بنحفظ اسمك ونتائج اللعب وبلاغات الأعطال. من غير شات أو تسجيل صوت.'
              : 'We store your profile, match results, and issue reports. No chat or voice recording.'}
          </p>
        </div>
      )}

      {error && (
        <p className="mt-3 text-center text-xs text-orange" role="alert">
          {error}
        </p>
      )}
    </dialog>
  );
}
