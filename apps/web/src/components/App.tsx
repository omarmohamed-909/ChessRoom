'use client';
import { startTransition, useEffect, useRef, useState } from 'react';
import { Globe2, LoaderCircle, Music, Shirt, Volume2, VolumeX, WifiOff, X } from 'lucide-react';
import { previewColor } from './characters';
import { COLORS, SKINS, flairSchema, type GameKind, type Skin } from '@chaos/shared';
import { playCrowd, playSfx, setAudioMix, startArcadeMusic, unlockAudio } from '../lib/audio';
import { useMatchHighlights } from './useMatchHighlights';
import { useConnection, serverUrl } from '../lib/client';
import { errorText, gameText, words, type Lang } from '../lib/i18n';
import { useMatchDisplay } from './useMatchDisplay';
import Avatar from './Avatar';
import { defaultSettings as defaults } from './screens/types';
import { preferLite } from './renderQuality';
import HomeScreen from './screens/HomeScreen';
import LobbyScreen from './screens/LobbyScreen';
import MatchScreen from './screens/MatchScreen';
import ResultsScreen from './screens/ResultsScreen';
import ModalDialog, { type Modal } from './screens/ModalDialog';
import InstallGame from './InstallGame';
import BetaGate from './BetaGate';


export default function App() {
  const connection = useConnection(),
    { state, identity } = connection;
  const [lang, setLang] = useState<Lang>('ar'),
    [name, setName] = useState(''),
    [skin, setSkin] = useState<Skin>('sprout'),
    [flair, setFlair] = useState(0),
    [modal, setModal] = useState<Modal>(null),
    [code, setCode] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [settings, setSettings] = useState(defaults),
    [copied, setCopied] = useState(false),
    [feedback, setFeedback] = useState(''),
    [sent, setSent] = useState(false),
    [now, setNow] = useState(Date.now()),
    [loaded, setLoaded] = useState(false);

  const t = words[lang],
    games = gameText[lang],
    dialog = useRef<HTMLDialogElement>(null),
    wardrobeReturn = useRef<Modal>(null),
    toast = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    lastPhase = useRef('');
  const finished = state?.phase === 'finished' || state?.phase === 'cancelled';
  const display = useMatchDisplay(!!state, !!state && state.phase !== 'lobby' && !finished, finished);
  const isHost = state?.hostId === identity?.id;
  const screen = !state ? 'home' : finished ? 'results' : state.phase === 'lobby' ? 'lobby' : 'match';
  useEffect(() => {
    // An invite, a long roster or the results list may leave the viewport below the controls.
    if (screen !== 'home') window.scrollTo(0, 0);
  }, [screen]);
  const [audioActive, setAudioActive] = useState(false);
  const highlights = useMatchHighlights(
    state,
    audioActive && settings.sound && settings.crowd,
    connection.subscribeSnapshots,
  );
  const previousSound = useRef(settings.sound);
  const online = connection.connection === 'online';
  const checking = process.env.NEXT_PUBLIC_BETA_GATE === '1' && !identity && !connection.locked;
  const gated = checking || connection.locked;
  const [showNetwork, setShowNetwork] = useState(false);
  const [pendingPractice, setPendingPractice] = useState<GameKind | 'all' | null>(null);
  const [authResult, setAuthResult] = useState('');

  // Allow the first session retry to complete quietly, without delaying in-room warnings.
  useEffect(() => {
    if (online) {
      setShowNetwork(false);
      return;
    }
    const show = () => setShowNetwork(true);
    if (!navigator.onLine) show();
    const timer = window.setTimeout(show, 4500);
    window.addEventListener('offline', show);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('offline', show);
    };
  }, [online]);

  useEffect(() => {
    const activate = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('[data-music-toggle]')) return;
      unlockAudio(setAudioActive);
    };
    const events = ['pointerdown', 'touchend', 'keydown', 'click'];
    for (const event of events) window.addEventListener(event, activate, true);
    return () => {
      for (const event of events) window.removeEventListener(event, activate, true);
    };
  }, []);

  const musicPlaying = audioActive && settings.music;
  const musicAction = musicPlaying
    ? (lang === 'ar' ? 'وقف الموسيقى' : 'Pause music')
    : (lang === 'ar' ? 'شغّل الموسيقى' : 'Play music');

  useEffect(() => {
    if (audioActive) {
      setAudioMix(settings.sound, settings.music);
      if (settings.sound && !previousSound.current) playSfx('ready');
    }
    previousSound.current = settings.sound;
  }, [audioActive, settings.sound, settings.music]);

  useEffect(() => {
    try {
      setLang(localStorage.getItem('chaos.lang') === 'en' ? 'en' : 'ar');
      setName(localStorage.getItem('chaos.name') || '');
      const savedSkin = localStorage.getItem('chaos.skin');
      if (SKINS.includes(savedSkin as Skin)) setSkin(savedSkin as Skin);
      const savedFlair = flairSchema.safeParse(Number(localStorage.getItem('chaos.flair')));
      if (savedFlair.success) setFlair(savedFlair.data);
      const saved = { ...defaults, ...JSON.parse(localStorage.getItem('chaos.settings') || '{}') };
      if (!['auto', 'lite', 'full'].includes(saved.graphics)) saved.graphics = 'auto';
      setSettings(saved);
    } catch {}
    setLoaded(true);
    const url = new URL(window.location.href);
    const auth = url.searchParams.get('auth');
    if (auth) {
      setAuthResult(auth);
      url.searchParams.delete('auth');
      history.replaceState(null, '', url);
    }
    const invite = window.location.pathname.match(/^\/room\/([A-Z2-9]{6})\/?$/i);
    if (invite) {
      setCode(invite[1].toUpperCase());
      setModal('join');
    }
    return () => clearTimeout(toast.current);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    if (loaded) localStorage.setItem('chaos.lang', lang);
  }, [lang, loaded]);

  useEffect(() => {
    if (identity?.user && SKINS.includes(identity.user.skin as Skin)) {
      setSkin(identity.user.skin as Skin);
      setFlair(identity.user.flair ?? 0);
    }
  }, [identity?.id, identity?.user?.skin, identity?.user?.flair]);

  useEffect(() => {
    if (loaded) {
      localStorage.setItem('chaos.name', name);
      localStorage.setItem('chaos.skin', skin);
      localStorage.setItem('chaos.flair', String(flair));
      localStorage.setItem('chaos.settings', JSON.stringify(settings));
      document.documentElement.dataset.motion = settings.motion ? 'reduced' : 'full';
      document.documentElement.dataset.graphics = preferLite(settings.graphics) ? 'lite' : 'full';
    }
  }, [name, skin, flair, settings, loaded]);

  useEffect(() => {
    if (state) {
      history.replaceState(null, '', `/room/${state.code}`);
      setModal((m) => (m === 'create' || m === 'join' || m === 'quickMatch' ? null : m));
    }
  }, [state?.code]);

  useEffect(() => {
    if (modal && !dialog.current?.open) dialog.current?.showModal();
    setError('');
    setSent(false);
  }, [modal, gated]);

  useEffect(() => {
    if (connection.notice) {
      setError(errorText(connection.notice, lang));
      toast.current = setTimeout(() => {
        setError('');
        connection.setNotice('');
      }, 6000);
    }
  }, [connection.notice]);

  const received = useRef({ server: 0, local: 0 });
  if (state && received.current.server !== state.serverTime)
    received.current = { server: state.serverTime, local: Date.now() };
  useEffect(() => {
    if (!state || !['vote', 'playing', 'reveal', 'roundResults'].includes(state.phase)) return;
    // Fresh snapshots already drive the clock. Interpolate only between slow updates.
    const timer = setInterval(() => {
      const time = Date.now();
      if (time - received.current.local >= 120) startTransition(() => setNow(time));
    }, 100);
    return () => clearInterval(timer);
  }, [state?.phase]);

  useEffect(() => {
    if (state?.phase !== lastPhase.current) {
      const prev = lastPhase.current;
      lastPhase.current = state?.phase || '';
      if (settings.sound && state && prev !== '') {
        if (state.phase === 'vote') playSfx('ready');
        else if (state.phase === 'reveal') playSfx('reveal');
        else if (state.phase === 'playing') playSfx('roundStart');
        else if (state.phase === 'roundResults' && state.bomb?.blastAt !== state.phaseStartedAt) playSfx('roundEnd');
        else if (state.phase === 'finished') {
          playSfx('fanfare');
          if (settings.crowd && prev === 'roundResults') playCrowd('cheer');
        }
      }
    }
  }, [state?.phase, settings.sound, settings.crowd]);

  useEffect(() => {
    if (!audioActive || !settings.music) return;
    const phase = state?.phase ?? 'home';
    if (!['home', 'lobby', 'vote', 'playing'].includes(phase)) return;
    return startArcadeMusic({ phase, game: state?.game ?? 'tiles' });
  }, [audioActive, settings.music, state?.phase, state?.game]);

  async function command(data: Record<string, unknown>, silent = false) {
    const starting =
      data.type === 'rematch' ||
      (data.type === 'start' && state?.phase === 'lobby') ||
      (data.type === 'create' && data.training === true) ||
      (data.type === 'ready' && data.ready === true && !isHost);
    if (starting) void display.enter();
    const ack = await connection.send(data);
    if ((!ack.ok && (starting || data.type === 'start')) ||
        (ack.ok && data.type === 'ready' && !data.ready)) display.exit();
    if (!ack.ok && !silent) setError(errorText(ack.error || '', lang));
    if (ack.ok && settings.sound) {
      if (data.type === 'ready') playSfx(data.ready ? 'ready' : 'click');
      else if (data.type === 'addBot' || data.type === 'playlist') playSfx('click');
      else if (data.type === 'emoji' && !settings.mute) playSfx('emoji');
    }
    return ack;
  }

  async function enter(type: 'create' | 'join' | 'quickMatch', training = false, practiceGame?: GameKind) {
    if (settings.sound) playSfx('click');
    setBusy(true);
    setError('');
    try {
      const player = { name: name.trim() || (lang === 'ar' ? 'لاعب' : 'Player'), skin, flair };
      const ack = await command({
        type,
        ...player,
        ...(type === 'join' && { code: code.trim().toUpperCase() }),
        ...(type === 'create' && { training, practiceGame }),
      });
      if (ack.ok) {
        setModal(null);
        if (training) await command({ type: 'start' });
      }
    } finally {
      setBusy(false);
    }
  }

  function practice(game?: GameKind) {
    if (!online) {
      void display.enter();
      setPendingPractice(game ?? 'all');
      return;
    }
    if (!name) setName(lang === 'ar' ? 'لاعب' : 'Player');
    window.scrollTo(0, 0);
    void enter('create', true, game);
  }

  useEffect(() => {
    if (!pendingPractice) return;
    // Never start a match later if the player moved on or the connection stalled.
    if (modal || state || showNetwork) {
      display.exit();
      setPendingPractice(null);
    }
    else if (online) {
      setPendingPractice(null);
      practice(pendingPractice === 'all' ? undefined : pendingPractice);
    }
  }, [online, pendingPractice, showNetwork, modal, state]);

  async function leave() {
    setBusy(true);
    try {
      const ack = await command({ type: 'leave' });
      if (ack.ok) {
        setModal(null);
        connection.setState(null);
        history.replaceState(null, '', '/');
        window.scrollTo(0, 0);
        setError('');
      }
    } finally {
      setBusy(false);
    }
  }

  async function invite() {
    const url = `${location.origin}/room/${state?.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(`${lang === 'ar' ? 'رابط الدعوة' : 'Invite link'}: ${url}`);
    }
  }

  async function saveSkin(value: Skin, nextFlair: number) {
    const appearance = { skin: value, flair: nextFlair };
    if (state && !(await command({ type: 'appearance', ...appearance })).ok) return false;
    setSkin(value);
    setFlair(nextFlair);
    if (identity?.storage === 'mongo') {
      try {
        const response = await fetch(`${serverUrl()}/api/skin`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(appearance),
        });
        if (!response.ok) throw new Error();
      } catch {
        setError(
          lang === 'ar'
            ? 'اتحفظت على الجهاز بس. تعذر الحفظ في الحساب'
            : 'Saved on this device. Account sync failed.',
        );
      }
    }
    return true;
  }

  async function report() {
    if (feedback.trim().length < 5) return;
    setBusy(true);
    try {
      const response = await fetch(`${serverUrl()}/api/feedback`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: feedback, matchId: state?.matchId || undefined }),
      });
      if (!response.ok) throw new Error();
      setSent(true);
      setFeedback('');
    } catch {
      setError(errorText('OFFLINE', lang));
    } finally {
      setBusy(false);
    }
  }

  const clock = received.current.server + Math.max(0, now - received.current.local),
    remaining = state ? Math.max(0, Math.ceil((state.endsAt - clock) / 1000)) : 0;
  const waiting = state && ['lobby'].includes(state.phase),
    results = finished;
  const lastTick = useRef(-1);

  useEffect(() => {
    if (
      !settings.sound ||
      !state ||
      !['vote', 'playing'].includes(state.phase) ||
      (state.phase === 'playing' && state.game === 'bomb') ||
      remaining < 1 ||
      remaining > 3
    ) {
      lastTick.current = -1;
      return;
    }
    if (lastTick.current !== remaining) {
      lastTick.current = remaining;
      playSfx(remaining === 1 ? 'countdownFinal' : 'countdown');
    }
  }, [remaining, state?.phase, state?.game, settings.sound]);

  if (gated) return <BetaGate lang={lang} setLang={setLang} checking={checking}
    offline={connection.connection === 'offline'} retry={connection.retry} />;
  return (
    <div data-landing={!state || undefined} className="app-shell min-h-screen max-w-[1600px] mx-auto px-[5%] sm:px-[5.4%] overflow-x-clip">
      <header className="header h-[72px] sm:h-[clamp(74px,6.3vw,92px)] flex items-center justify-between gap-4 sm:gap-6 border-b border-white/10">
        <a
          href="/"
          className="flex items-center gap-2.5 font-display text-[14px] sm:text-[16px] font-black leading-[1.05] tracking-wider"
          dir="ltr"
          onClick={(e) => {
            e.preventDefault();
            if (state) setModal('leave');
            else window.scrollTo(0, 0);
          }}
          aria-label="CHAOS ROOM"
        >
          <span className="grid grid-cols-2 gap-[3px] -rotate-9 drop-shadow-[0_0_12px_#c6fa6e33]">
            <i className="w-[11px] h-[11px] sm:w-[13px] sm:h-[13px] rounded-[5px_5px_2px_5px] bg-lime" />
            <i className="w-[11px] h-[11px] sm:w-[13px] sm:h-[13px] rounded-[5px_5px_2px_5px] bg-lime rotate-90" />
            <i className="w-[11px] h-[11px] sm:w-[13px] sm:h-[13px] rounded-[5px_5px_2px_5px] bg-lime -rotate-90" />
            <i className="w-[11px] h-[11px] sm:w-[13px] sm:h-[13px] rounded-[5px_5px_2px_5px] bg-lime rotate-180" />
          </span>
          <span>
            CHAOS
            <span className="block text-[16px] sm:text-[18px] tracking-[2px]">
              ROOM<span className="text-lime">.</span>
            </span>
          </span>
        </a>

        <nav
          className="nav-links hidden sm:flex items-center gap-2 text-[13px] text-[#b5bdae]"
          aria-label={lang === 'ar' ? 'القائمة الرئيسية' : 'Main navigation'}
        >
          <button
            className="px-3.5 py-1.5 rounded-full hover:bg-white/10 hover:text-ink transition"
            onClick={() => setModal('help')}
          >
            {lang === 'ar' ? 'إزاي تلعب؟' : 'How to play'}
          </button>
          <button
            className="px-3.5 py-1.5 rounded-full hover:bg-white/10 hover:text-ink transition"
            onClick={() => setModal('wardrobe')}
          >
            {t.wardrobe}
            <Shirt size={19} className="ms-2 inline text-purple" />
          </button>
          <button
            className="px-3.5 py-1.5 rounded-full hover:bg-white/10 hover:text-ink transition"
            onClick={() => setModal('stats')}
          >
            {t.stats}
          </button>
        </nav>

        <div className="flex items-center gap-1 min-[390px]:gap-2 sm:gap-3.5">
          {!state && (
            <button className="mobile-wardrobe" aria-label={t.wardrobe} onClick={() => setModal('wardrobe')}>
              <Shirt size={20} />
            </button>
          )}
          <button
            className="inline-flex items-center justify-center gap-1.5 h-[34px] px-2.5 rounded-lg border border-white/15 bg-white/5 text-xs text-[#cfd4e0] hover:bg-white/10 hover:text-white transition"
            onClick={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
            aria-label="Switch language"
          >
            <Globe2 size={17} />
            <span>{lang === 'ar' ? 'EN' : 'عربي'}</span>
          </button>
          <button
            data-music-toggle
            className={`inline-flex items-center gap-2 justify-center w-[34px] lg:w-[128px] h-[34px] rounded-lg border transition ${
              musicPlaying
                ? 'text-lime bg-lime/15 border-lime/40'
                : 'text-[#dfd1ff] bg-purple/10 border-purple/40 hover:bg-purple/20'
            }`}
            onClick={() => {
              unlockAudio(setAudioActive);
              setSettings((s) => ({ ...s, music: !musicPlaying }));
            }}
            aria-label={musicAction}
            title={musicAction}
            aria-pressed={musicPlaying}
          >
            <Music size={18} />
            <span className="hidden lg:inline text-xs font-bold">{musicAction}</span>
          </button>
          <button
            className="inline-flex items-center justify-center w-[34px] h-[34px] rounded-lg border border-transparent text-[#b9c1b3] hover:bg-white/10 hover:border-white/15 hover:text-white transition"
            onClick={() => setSettings((s) => ({ ...s, sound: !s.sound }))}
            aria-label={t.sound}
            title={t.sound}
            aria-pressed={settings.sound}
          >
            {settings.sound ? <Volume2 size={19} /> : <VolumeX size={19} />}
          </button>
          <button
            className="w-[38px] h-[38px] rounded-full border border-lime/45 bg-[radial-gradient(circle_at_50%_35%,#2b3526,#171c19)] shadow-[0_0_18px_#c6fa6e1c] flex items-center justify-center overflow-hidden [&_svg]:mt-0.5"
            onClick={() => setModal('account')}
            aria-label={t.account}
          >
            <Avatar color={COLORS[previewColor(skin)]} skin={skin} size={34} />
          </button>
        </div>
      </header>

      {authResult && identity && (
        <div role="status" className="fixed z-50 top-4 left-1/2 -translate-x-1/2 flex items-center gap-3 rounded-xl border border-purple/40 bg-panel px-4 py-3 text-sm shadow-xl w-max max-w-[92vw]">
          {authResult === 'linked' && identity.user
            ? lang === 'ar' ? 'تم تسجيل الدخول ودمج تقدّمك.' : 'Signed in. Your progress has been merged.'
            : authResult === 'cancelled'
              ? lang === 'ar' ? 'ألغيت تسجيل الدخول. تقدر تكمّل اللعب.' : 'Sign-in cancelled. Keep playing.'
              : lang === 'ar' ? 'تسجيل الدخول ما اكتملش. جرّب تاني من الحساب.' : 'Sign-in failed. Retry from Account.'}
          <button aria-label={t.close} onClick={() => setAuthResult('')}><X size={18}/></button>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="fixed z-50 top-4 left-1/2 -translate-x-1/2 flex items-center gap-4 rounded-xl border border-[#8d6546] bg-[#3b2e21] px-4 py-2.5 text-xs leading-relaxed shadow-2xl max-w-[min(600px,92vw)]"
        >
          <span className="break-words">{error}</span>
          <button
            className="inline-flex items-center justify-center w-7 h-7 rounded-lg hover:bg-white/10"
            aria-label={t.close}
            onClick={() => setError('')}
          >
            <X size={17} />
          </button>
        </div>
      )}

      {connection.connection !== 'online' && state && (
        <div
          role="status"
          className="room-network flex items-center justify-center gap-2.5 py-2.5 px-3 text-xs text-[#edc88a] bg-[#51401a50] rounded-b-xl"
        >
          <LoaderCircle size={16} className="spin" />
          {t[connection.connection]}
          <button className="underline font-semibold" onClick={connection.retry}>
            {t.retry}
          </button>
        </div>
      )}

      {!state && !modal && !online && (showNetwork || pendingPractice) && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 flex w-max max-w-[92vw] -translate-x-1/2 items-center gap-3 rounded-2xl border border-white/15 bg-[#191c28]/95 px-4 py-2 text-xs shadow-2xl backdrop-blur-md"
        >
          {showNetwork && connection.connection === 'offline' ? (
            <WifiOff size={17} className="text-orange" />
          ) : (
            <LoaderCircle size={17} className="animate-spin text-lime" />
          )}
          {showNetwork ? t[connection.connection] : t.connecting}
          <button
            className="min-h-9 shrink-0 rounded-lg bg-lime/10 px-3 font-bold text-lime"
            onClick={showNetwork ? connection.retry : () => { display.exit(); setPendingPractice(null); }}
          >
            {showNetwork ? t.retry : t.cancel}
          </button>
        </div>
      )}

      {!state && (
        <HomeScreen
          onCompetition={() => setModal('stats')}
          skin={skin}
          lang={lang}
          t={t}
          games={games}
          busy={busy || !!pendingPractice}
          unavailable={!online && showNetwork}
          onCreate={() => setModal('create')}
          onJoin={() => setModal('join')}
          onQuickMatch={() => setModal('quickMatch')}
          onTraining={practice}
        />
      )}

      {waiting && state && (
        <LobbyScreen
          onWardrobe={() => setModal('wardrobe')}
          lang={lang}
          t={t}
          games={games}
          state={state}
          identity={identity}
          isHost={isHost}
          command={command}
          leave={leave}
          invite={invite}
          copied={copied}
          mute={settings.mute}
        />
      )}

      {state && !waiting && !results && (
        <MatchScreen
          subscribeSnapshots={connection.subscribeSnapshots}
          feed={highlights.feed}
          lang={lang}
          t={t}
          games={games}
          state={state}
          identity={identity}
          isHost={isHost}
          command={command}
          leave={leave}
          invite={invite}
          copied={copied}
          socket={connection.socket.current}
          settings={settings}
          clock={clock}
          remaining={remaining}
          display={display}
          onOpenSettings={() => setModal('settings')}
        />
      )}

      {results && state && (
        <ResultsScreen
          clip={highlights.clip}
          lang={lang}
          t={t}
          games={games}
          state={state}
          identity={identity}
          isHost={isHost}
          command={command}
          leave={leave}
          invite={invite}
          copied={copied}
          onOpenStats={() => setModal('stats')}
        />
      )}

      <footer className="footer flex flex-wrap items-center justify-between gap-5 py-6 border-t border-white/10 text-[10px] text-muted">
        <InstallGame lang={lang} />
        <span className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4">
          <span className="font-display font-extrabold text-[11px] tracking-wider text-[#c5ced8]" dir="ltr">
            CHAOS ROOM.
          </span>
          <span>
            {lang === 'ar'
              ? 'الخناقة الوحيدة اللي آخرها ريماتش.'
              : 'A little rivalry. A lot of rematches.'}
          </span>
        </span>
        <div className="flex flex-wrap items-center gap-4">
          <button className="hover:text-ink transition" onClick={() => setModal('help')}>
            {t.help}
          </button>
          <button className="hover:text-ink transition" onClick={() => setModal('settings')}>
            {t.settings}
          </button>
          <a className="hover:text-ink transition" href="/privacy">
            {t.privacy}
          </a>
          <a className="hover:text-ink transition" href="/terms">
            {t.terms}
          </a>
          <button
            className={`server-status status-${connection.connection} inline-flex items-center gap-1.5 hover:text-ink transition ${!online && !state ? 'invisible' : ''}`}
            onClick={connection.retry}
          >
            <i
              className={`w-1.5 h-1.5 rounded-full ${
                connection.connection === 'online'
                  ? 'bg-lime'
                  : connection.connection === 'offline'
                    ? 'bg-orange'
                    : 'bg-[#f2b570]'
              }`}
            />
            {state ? t[connection.connection] : t.online}
          </button>
          <small className="font-mono text-[9px] text-[#6d7485]" dir="ltr">
            v0.2 · BETA{process.env.NEXT_PUBLIC_REVISION && ` · ${process.env.NEXT_PUBLIC_REVISION}`}
          </small>
        </div>
      </footer>

      {modal && (
        <ModalDialog
          inRoom={!!state}
          color={state?.players.find(p=>p.id===identity?.id)?.color??previewColor(skin)}
          dialog={dialog}
          modal={modal}
          setModal={(next) => {
            if (next === 'wardrobe') wardrobeReturn.current = modal;
            if (modal === 'wardrobe' && next === null) {
              setModal(wardrobeReturn.current);
              wardrobeReturn.current = null;
            } else {
              setModal(next);
            }
          }}
          lang={lang}
          t={t}
          name={name}
          setName={setName}
          code={code}
          setCode={setCode}
          skin={skin}
          flair={flair}
          saveSkin={saveSkin}
          settings={settings}
          setSettings={setSettings}
          identity={identity}
          connection={connection.connection}
          showNetwork={showNetwork}
          busy={busy}
          error={error}
          feedback={feedback}
          setFeedback={setFeedback}
          sent={sent}
          onEnter={(m) => enter(m)}
          onLeave={leave}
          onReport={report}
        />
      )}
    </div>
  );
}
