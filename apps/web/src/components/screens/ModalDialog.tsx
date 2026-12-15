import type { Dispatch, RefObject, SetStateAction } from 'react';
import PlayerPanel, { CharacterPreview } from './PlayerPanel';
import panel from './PlayerPanel.module.css';
import {
  Trophy,
  Hash,
  Plus,
  UserRound,
  Users,
  Zap,
  ArrowUpLeft,
  ArrowUpRight,
  Check,
  CircleUserRound,
  HelpCircle,
  LoaderCircle,
  ShieldCheck,
  Shirt,
  X,
} from 'lucide-react';
import type { Skin } from '@chaos/shared';
import type { Identity } from '../../lib/client';
import type { Lang } from '../../lib/i18n';
import type { Settings } from '../GameBoard';
import StatsView from './StatsView';
import type { Connection, Words } from './types';

function normalizeCode(value: string) {
  return value
    .replace(/[\s-]/g, '')
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .toUpperCase();
}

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
  const profile = modal === 'wardrobe' || modal === 'account';
  const entry = modal === 'quickMatch' || modal === 'create' || modal === 'join';
  const isPanel = profile || entry || modal === 'stats';
  const Icon =
    modal === 'quickMatch'
      ? Zap
      : modal === 'join'
        ? Hash
        : modal === 'create'
          ? Plus
          : modal === 'wardrobe'
            ? Shirt
            : modal === 'stats' ? Trophy : CircleUserRound;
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
        isPanel
          ? panel.shell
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
      <div className={isPanel ? panel.header : 'flex items-center justify-between'}>
        {isPanel ? (
          <h2 id="modal-title">
            <Icon />
            <span>
              {title}
              <b className="text-lime">.</b>
            </span>
          </h2>
        ) : (
          <span
            className="section-kicker font-mono text-[10px] font-semibold tracking-widest text-muted"
            dir="ltr"
          >
            CHAOS ROOM / {modal.toUpperCase()}
          </span>
        )}
        <button
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-muted hover:bg-white/10 hover:text-ink transition"
          aria-label={t.close}
          onClick={() => setModal(null)}
        >
          <X size={20} />
        </button>
      </div>
      {!isPanel && (
        <h2 id="modal-title" className="text-[26px] sm:text-[29px] font-bold mt-2 mb-5">
          {title}
          <span className="text-lime">.</span>
        </h2>
      )}

      {modal === 'leave' && (
        <>
          <p className="text-sm leading-relaxed text-muted">
            {ar
              ? 'لو رجعت للرئيسية هتخرج من الأوضة الحالية.'
              : 'Going home will leave your current room.'}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              className="btn btn-secondary flex-1"
              disabled={busy}
              onClick={() => setModal(null)}
            >
              {ar ? 'خليك في الأوضة' : 'Stay in room'}
            </button>
            <button
              className="btn btn-primary flex-1"
              disabled={busy || connection !== 'online'}
              onClick={() => void onLeave()}
            >
              {ar ? 'اخرج للرئيسية' : 'Leave room'}
            </button>
          </div>
        </>
      )}

      {entry && (
        <div className={`${panel.content} ${panel.entry}`}>
          <CharacterPreview skin={skin} color={color} lang={lang} />
          <form
            className={`${panel.tools} ${panel.entryForm}`}
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy && connection === 'online') void onEnter(modal);
            }}
          >
            <div className={panel.entryIntro}>
              <div className={panel.line}>
                <h3>
                  {modal === 'quickMatch'
                    ? t.publicRoom
                    : modal === 'join'
                      ? ar
                        ? 'العب مع صحابك'
                        : 'Join your friends'
                      : ar
                        ? 'أوضة خاصة'
                        : 'Private room'}
                </h3>
                <span>
                  <Users size={15} />
                  {ar ? '٢–٦ لاعبين' : '2–6 players'}
                </span>
              </div>
              <p className={panel.hint}>
                {modal === 'quickMatch'
                  ? ar
                    ? 'هندخّلك أوضة عامة مع لاعبين تانيين من غير كود.'
                    : 'Join other players in a public room. No code needed.'
                  : modal === 'create'
                    ? ar
                      ? 'اختار الألعاب وابعت كود الأوضة لصحابك.'
                      : 'Pick the games and share the room code with your friends.'
                    : ar
                      ? 'اكتب الكود اللي صاحبك بعتهولك أو الصقه هنا.'
                      : 'Enter or paste the six-character code from your friend.'}
              </p>
            </div>
            <label className={panel.field}>
              {t.name}
              <span>
                <UserRound size={18} />
                <input
                  autoFocus={
                    !name &&
                    modal !== 'join' &&
                    typeof window !== 'undefined' &&
                    !window.matchMedia('(pointer: coarse)').matches
                  }
                  value={name}
                  autoComplete="nickname"
                  onChange={(e) => setName(e.target.value)}
                  maxLength={18}
                  pattern="[\p{L}\p{N} _\.\-]+"
                  placeholder={ar ? 'هنناديك بإيه؟' : 'What should we call you?'}
                  required
                />
              </span>
            </label>
            {modal === 'join' && (
              <label className={panel.field}>
                {t.code}
                <span className={panel.codeField}>
                  <Hash size={18} />
                  <input
                    value={code}
                    dir="ltr"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    maxLength={6}
                    minLength={6}
                    pattern="[A-Z2-9]{6}"
                    placeholder="ABC234"
                    onChange={(e) => setCode(normalizeCode(e.target.value))}
                    onPaste={(e) => {
                      const pasted = normalizeCode(e.clipboardData.getData('text'));
                      if (/^[A-Z2-9]{6}$/.test(pasted)) {
                        e.preventDefault();
                        setCode(pasted);
                      }
                    }}
                    required
                  />
                </span>
              </label>
            )}
            <div className={panel.entryButtons}>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => setModal('wardrobe')}
              >
                <Shirt size={17} />
                {t.wardrobe}
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={busy || connection !== 'online'}
              >
                {busy ? (
                  <LoaderCircle size={18} className="spin" />
                ) : modal === 'quickMatch' ? (
                  <Zap size={18} />
                ) : (
                  <Arrow size={18} />
                )}
                {modal === 'quickMatch' ? t.quickMatch : modal === 'create' ? t.create : t.enter}
              </button>
            </div>
            {connection !== 'online' && showNetwork ? (
              <p role="status" className="text-center text-xs text-orange">
                {t[connection]}
              </p>
            ) : (
              <p className={`${panel.hint} justify-center`}>
                <ShieldCheck size={15} />
                {identity?.user ? t.linked : t.guest}
              </p>
            )}
            {error && (
              <p className="text-center text-xs text-orange" role="alert">
                {error}
              </p>
            )}
          </form>
        </div>
      )}

      {modal === 'settings' && (
        <div className="divide-y divide-white/10">
          {(['sound', 'music', 'motion', 'mute'] as const).map((key) => (
            <label
              className="flex items-center justify-between py-4 text-[13px] cursor-pointer"
              key={key}
            >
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

      {profile && (
        <PlayerPanel
          wardrobe={modal === 'wardrobe'}
          {...{ lang, t, skin, color, identity, name, saveSkin, setModal }}
        />
      )}

      {modal === 'stats' && <StatsView lang={lang} t={t} skin={skin} name={identity?.user?.name || name} />}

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

      {!entry && error && (
        <p className="mt-3 text-center text-xs text-orange" role="alert">
          {error}
        </p>
      )}
    </dialog>
  );
}
