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
  Gamepad2,
  CircleUserRound,
  SlidersHorizontal,
  LoaderCircle,
  ShieldCheck,
  Shirt,
  X,
} from 'lucide-react';
import type { Skin } from '@chaos/shared';
import type { Identity } from '../../lib/client';
import type { Lang } from '../../lib/i18n';
import type { Settings } from '../GameBoard';
import { Guide, Preferences } from './GuidePanels';
import dynamic from 'next/dynamic';
import type { Connection, Words } from './types';

import { normalizeRoomCode } from '../../lib/roomCode';

const StatsView = dynamic(() => import('./StatsView'), {
  loading: () => <LoaderCircle className="spin mx-auto my-8 text-lime" size={26} />,
});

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

export type ModalProps = {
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
  inRoom: boolean;
  flair: number;
  saveSkin: (value: Skin, flair: number) => Promise<boolean>;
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
  inRoom,
  saveSkin,
  flair,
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
}: ModalProps) {
  const Arrow = lang === 'ar' ? ArrowUpLeft : ArrowUpRight;
  const ar = lang === 'ar';
  const profile = modal === 'wardrobe' || modal === 'account';
  const entry = modal === 'quickMatch' || modal === 'create' || modal === 'join';
  const isPanel = modal !== 'leave';
  const Icon = {
    quickMatch: Zap,
    join: Hash,
    create: Plus,
    wardrobe: Shirt,
    stats: Trophy,
    help: Gamepad2,
    settings: SlidersHorizontal,
    account: CircleUserRound,
    leave: Arrow,
  }[modal];
  const title = {
    create: t.play,
    join: t.join,
    quickMatch: t.quickMatch,
    settings: t.settings,
    wardrobe: t.wardrobe,
    account: t.account,
    help: ar ? 'إزاي تلعب' : 'How to play',
    leave: ar ? 'الرجوع للرئيسية' : 'Back to home',
    stats: t.stats,
  }[modal];

  return (
    <dialog
      ref={dialog}
      className={`fixed inset-0 m-auto h-fit max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl border border-white/15 bg-gradient-to-br from-[#212532] to-[#151822] text-ink p-5 sm:p-7 shadow-[inset_0_1px_0_#ffffff1c,0_32px_96px_#000000b3] ${
        isPanel ? panel.shell : 'w-[min(450px,calc(100vw-30px))]'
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
              <b className="text-lime">{modal === 'help' && ar ? '؟' : '.'}</b>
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
                    : /^[A-Z2-9]{6}$/.test(code)
                      ? ar ? 'الكود جاهز. اختار اسمك وادخل الأوضة.' : 'Code filled in. Pick a nickname and join.'
                      : ar ? 'اكتب الكود أو الصق لينك الدعوة كامل.' : 'Enter the room code or paste the invite link.'}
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
                  enterKeyHint={modal === 'join' && !code ? 'next' : 'go'}
                  onKeyDown={(e) => {
                    if (modal === 'join' && !code && e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      e.currentTarget.form?.querySelector<HTMLInputElement>('[name="room-code"]')?.focus();
                    }
                  }}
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
                    name="room-code"
                    dir="ltr"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    maxLength={6}
                    minLength={6}
                    pattern="[A-Z2-9]{6}"
                    placeholder="ABC234"
                    enterKeyHint="go"
                    onChange={(e) => setCode(normalizeRoomCode(e.target.value))}
                    onPaste={(e) => {
                      const pasted = normalizeRoomCode(e.clipboardData.getData('text'));
                      if (/^[A-Z2-9]{6}$/.test(pasted)) {
                        e.preventDefault();
                        e.currentTarget.setCustomValidity('');
                        setCode(pasted);
                      } else if (pasted.length > 6) {
                        e.preventDefault();
                        e.currentTarget.setCustomValidity(ar ? 'الصق لينك الأوضة أو كود من ٦ خانات.' : 'Paste a room link or a six-character code.');
                        e.currentTarget.reportValidity();
                      }
                    }}
                    onInput={(e) => e.currentTarget.setCustomValidity('')}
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

      {modal === 'settings' && <Preferences {...{ lang, t, settings, setSettings }} />}

      {profile && (
        <PlayerPanel
          wardrobe={modal === 'wardrobe'}
          {...{ lang, t, skin, flair, color, inRoom, identity, name, saveSkin, setModal }}
        />
      )}

      {modal === 'stats' && (
        <StatsView lang={lang} t={t} skin={skin} name={identity?.user?.name || name} />
      )}

      {modal === 'help' && <Guide {...{ lang, t, feedback, setFeedback, sent, busy, onReport }} />}

      {!entry && error && (
        <p className="mt-3 text-center text-xs text-orange" role="alert">
          {error}
        </p>
      )}
    </dialog>
  );
}
