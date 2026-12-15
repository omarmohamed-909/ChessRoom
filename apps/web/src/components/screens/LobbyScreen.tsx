import {useEffect, useState} from 'react';
import Showcase from '../Showcase';
import type { CSSProperties } from 'react';
import {
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Crown,
  LogOut,
  Play,
  Plus,
  ShieldCheck,
  Shuffle,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  BOT_DIFFICULTIES, COLORS, CONFIG, DEFAULT_BOT_DIFFICULTY, GAMES, ZONE_DURATION,
  type BotDifficulty, type GameKind,
} from '@chaos/shared';
import Avatar from '../Avatar';
import LobbyChat from './LobbyChat';
import type { RoomProps } from './types';

export default function LobbyScreen({
  lang,
  t,
  games,
  state,
  identity,
  isHost,
  command,
  leave,
  invite,
  copied,
  mute,
  onWardrobe,
}: RoomProps & { mute: boolean; onWardrobe:()=>void }) {
  const player = state.players.find((p) => p.id === identity?.id);
  const connected = state.players.filter((p) => p.connected).length;
  const allReady = !state.players.some((p) => p.connected && !p.ready);
  const ar = lang === 'ar';
  const [difficulty, setDifficulty] = useState<BotDifficulty>(DEFAULT_BOT_DIFFICULTY);
  const readyCount = state.players.filter((p) => p.connected && p.ready).length;
  const playlist = state.playlist?.length ? state.playlist : GAMES;
  const first=playlist[0];
  useEffect(()=>{
    void Promise.all([import('../onlineArena'),import('../../lib/models')]).then(([,assets])=>assets.warmArena(first)).catch(()=>{});
  },[first]);
  const canEditPlaylist = isHost && !state.training;

  function setPlaylist(next: GameKind[]) {
    if (!canEditPlaylist || next.length < 1 || next.length > CONFIG.maxRounds) return;
    void command({ type: 'playlist', playlist: next });
  }

  function cycleRoundGame(index: number) {
    const current = playlist[index];
    const nextGame = GAMES[(GAMES.indexOf(current) + 1) % GAMES.length];
    const next = [...playlist];
    next[index] = nextGame;
    setPlaylist(next);
  }

  function moveRound(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= playlist.length) return;
    const next = [...playlist];
    [next[index], next[target]] = [next[target], next[index]];
    setPlaylist(next);
  }

  function removeRound(index: number) {
    if (playlist.length <= 1) return;
    setPlaylist(playlist.filter((_, i) => i !== index));
  }

  function shufflePlaylist() {
    const count = Math.max(2, playlist.length);
    const next: GameKind[] = Array.from(
      { length: count },
      () => GAMES[Math.floor(Math.random() * GAMES.length)],
    );
    setPlaylist(next);
  }

  const readyHint =
    connected < 2
      ? state.publicRoom ? t.publicWaiting : isHost
        ? ar
          ? 'ابعت الدعوة لصاحبك أو ضيف بوت عشان تبدأوا.'
          : 'Invite a friend or add a bot to start.'
        : ar
          ? 'ابعت الدعوة لصاحبك عشان تبدأوا.'
          : 'Invite a friend to start.'
      : !allReady
        ? ar
          ? 'مستنيين الكل يضغط «أنا جاهز».'
          : 'Everyone needs to ready up.'
        : isHost
          ? ar
            ? 'كلكم جاهزين. ابدأ الماتش!'
            : 'Everyone’s ready. Start the match!'
          : ar
            ? 'كلكم جاهزين. مستنيين المضيف يبدأ.'
            : 'Everyone’s ready. Waiting for the host.';

  return (
    <main className="py-5 sm:py-7 min-h-[calc(100vh-180px)]">
      <div className="flex items-start sm:items-center justify-between gap-4 mb-7 sm:mb-8">
        <div>
          <span className="section-kicker block font-mono text-[10px] font-semibold tracking-widest text-muted" dir="ltr">
            {state.publicRoom ? t.publicRoom : ar ? 'أوضة خاصة' : 'Private room'} / {state.code}
          </span>
          <h1 className="mt-2.5 text-[28px] sm:text-[38px] font-extrabold tracking-tight">
            {state.training ? t.training : t.waiting}
            <span className="text-lime">.</span>
          </h1>
          <p className="mt-2.5 text-xs text-muted leading-relaxed">
            {state.training ? t.trainingHint : t.lobbyHint}
          </p>
        </div>
        <button className="btn btn-secondary px-3.5 py-2 text-xs min-h-[38px]" onClick={() => void leave()}>
          <LogOut size={16} />
          {t.leave}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_295px] gap-5">
        <section className="rounded-2xl border border-white/10 bg-[radial-gradient(ellipse_at_50%_0%,#c6fa6e0e,transparent_62%),linear-gradient(165deg,#1d212c,#141720)] shadow-[inset_0_1px_0_#ffffff12,0_20px_52px_#00000044] p-4 sm:p-7">
          <div className="flex flex-wrap items-center gap-3 sm:gap-5 rounded-xl border border-white/10 bg-[#0e111899] px-4 py-3.5">
            <span className="text-[11px] text-muted">{t.code}</span>
            <strong dir="ltr" className="font-mono text-[22px] sm:text-[26px] tracking-[5px] text-lime">
              {state.code}
            </strong>
            <span
              dir="ltr"
              className="font-display text-[11px] text-[#d6dae4] rounded-full border border-white/12 bg-white/6 px-2.5 py-1"
            >
              {connected}/6
            </span>
            <button
              className="btn btn-primary ms-auto px-3.5 py-2 text-xs min-h-[38px]"
              onClick={() => void invite()}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? t.copied : t.invite}
            </button>
          </div>

          <Showcase kind="lobby" actors={state.players} ar={ar}>
            {state.players.map(p=><Avatar key={p.id} skin={p.skin} color={COLORS[p.color]} size={90}/>)}
          </Showcase>
          {isHost && !state.training && state.players.length < CONFIG.maxPlayers && (
            <div role="group" aria-label={t.newBotDifficulty}
              className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#d8c7ff]">
                <Bot size={16} /> {t.newBotDifficulty}
              </span>
              <div className="grid grid-cols-3 rounded-xl border border-white/10 bg-[#0e1118] p-1 w-full sm:w-auto">
                {BOT_DIFFICULTIES.map((level) => (
                  <button key={level} type="button" aria-pressed={difficulty === level}
                    onClick={() => setDifficulty(level)}
                    className="min-h-9 rounded-lg px-4 text-xs font-bold text-muted transition hover:text-white aria-pressed:bg-[#d8c7ff] aria-pressed:text-[#19112b]">
                    {t[level]}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 py-3">
            {Array.from({ length: 6 }, (_, i) => {
              const p = state.players[i];
              return (
                <div
                  className={`crew-slot ${p ? 'occupied' : ''} relative min-h-[74px] flex flex-col items-center justify-center rounded-xl px-2 py-2 transition ${
                    p
                      ? p.ready
                        ? 'border border-[color-mix(in_srgb,var(--slot-color)_58%,#ffffff22)] bg-[radial-gradient(ellipse_at_50%_85%,color-mix(in_srgb,var(--slot-color)_12%,transparent),#14172099_75%)] shadow-[inset_0_1px_0_#ffffff18,0_10px_26px_color-mix(in_srgb,var(--slot-color)_14%,transparent)]'
                        : 'border border-[color-mix(in_srgb,var(--slot-color)_28%,#ffffff10)] bg-[radial-gradient(ellipse_at_50%_85%,color-mix(in_srgb,var(--slot-color)_10%,transparent),#14172099_75%)] shadow-[inset_0_1px_0_#ffffff12]'
                      : 'border border-dashed border-white/12 bg-white/[0.02]'
                  }`}
                  style={p ? ({ '--slot-color': COLORS[p.color] } as CSSProperties) : undefined}
                  key={i}
                >
                  {p ? (
                    <>
                      <div className="flex items-center gap-1.5">
                        <span className="size-2.5 rounded-full bg-[var(--slot-color)]"/>
                        {p.ready&&<Check size={14} className="ready-check text-lime"/>}
                      </div>
                      <strong className="mt-1 text-xs text-center break-all">
                        {p.name}{' '}
                        {p.id === identity?.id && (
                          <small className="text-[10px] text-lime">({t.you})</small>
                        )}
                        {p.bot && (
                          <b className="bot-badge inline-flex items-center gap-1 ms-1.5 rounded-full border border-purple/40 bg-purple/15 px-1.5 py-0.5 text-[9px] font-bold text-purple align-middle">
                            <Bot size={11} />
                            {t.botTag}
                          </b>
                        )}
                      </strong>
                      <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] text-muted">
                        {p.bot ? (
                          isHost && !state.training ? (
                            <select
                              aria-label={`${t.botDifficulty} ${p.name}`}
                              className="rounded-lg border border-white/15 bg-[#151822] px-2 py-1.5 text-xs font-semibold text-[#d8c7ff] cursor-pointer hover:border-purple/60"
                              value={p.botDifficulty ?? DEFAULT_BOT_DIFFICULTY}
                              onChange={(event) => void command({
                                type: 'setBotDifficulty', playerId: p.id, difficulty: event.target.value,
                              })}
                            >
                              {BOT_DIFFICULTIES.map((level) => (
                                <option key={level} value={level}>{t[level]}</option>
                              ))}
                            </select>
                          ) : t[p.botDifficulty ?? DEFAULT_BOT_DIFFICULTY]
                        ) : p.id === state.hostId ? (
                          <>
                            <Crown size={12} className="text-[#ffd16a]" />
                            {t.host}
                          </>
                        ) : p.connected ? (
                          p.ready ? (
                            t.ready
                          ) : (
                            t.waiting
                          )
                        ) : (
                          t.disconnected
                        )}
                      </span>
                      {isHost && p.id !== identity?.id && (
                        <button
                          className="absolute top-2.5 end-2.5 w-6 h-6 rounded-full grid place-items-center bg-white/6 text-muted hover:bg-white/15 hover:text-ink transition"
                          aria-label={`${t.kick}: ${p.name}`}
                          onClick={() => void command({ type: 'kick', playerId: p.id })}
                        >
                          <X size={12} />
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <span className="text-[10px] text-muted">
                        {ar ? 'مكان لصاحبك' : 'Room for a friend'}
                      </span>
                      {isHost && !state.training && (
                        <button
                          type="button"
                          className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-full border border-purple/35 bg-purple/15 px-2.5 py-1 text-[10px] font-semibold text-[#d8c7ff] hover:bg-purple/25 hover:border-purple/60 hover:text-white transition"
                          onClick={() => void command({ type: 'addBot', lang, difficulty })}
                        >
                          <Bot size={13} />
                          {t.addBot}
                        </button>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {!state.training && (
            <p className="ready-summary flex items-center gap-2.5 my-3 text-[13px] text-[#cfd4df]" role="status">
              <b dir="ltr" className="inline-flex items-center gap-1 text-lime tabular-nums">
                <Check size={15} /> {readyCount}/{connected}
              </b>
              {readyHint}
            </p>
          )}

          <div className="pt-4 pb-3 border-t border-white/10 flex flex-wrap items-center justify-center gap-3.5">
            <button className="btn btn-secondary" onClick={onWardrobe}>
              <Sparkles size={16} />{ar?'غيّر مظهرك':'Change your look'}
            </button>
            <button
              className={`btn ${player?.ready ? 'btn-secondary' : 'btn-primary'}`}
              onClick={() => void command({ type: 'ready', ready: !player?.ready })}
            >
              <Check size={18} />
              {player?.ready ? t.unready : t.ready}
            </button>
            {isHost && (
              <button
                className="btn btn-primary"
                disabled={!state.training && (connected < 2 || !allReady)}
                onClick={() => void command({ type: 'start' })}
              >
                <Play size={18} />
                {t.start}
              </button>
            )}
          </div>
          {!state.training && !mute && (
            <LobbyChat lang={lang} messages={state.lobbyChat ?? []} command={command} />
          )}
        </section>

        <aside className="glass-panel rounded-2xl p-5 sm:p-6 self-start">
          <div className="flex items-center justify-between gap-2 mb-3.5">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <Zap size={18} className="text-lime" />
              {ar ? 'الماتش عامل إزاي؟' : 'The chaos ahead'}
            </h3>
            <span
              className="playlist-count font-display text-[11px] text-lime rounded-full border border-lime/35 bg-lime/12 px-2.5 py-0.5"
              dir="ltr"
            >
              {playlist.length}/{CONFIG.maxRounds}
            </span>
          </div>

          {canEditPlaylist && (
            <>
              <div className="flex flex-wrap gap-1.5 mb-2">
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/6 px-2.5 py-1 text-[10px] font-semibold text-[#cfd3df] hover:bg-white/12 hover:text-ink transition"
                  onClick={() => setPlaylist([...GAMES])}
                >
                  {lang === 'ar' ? 'كل الألعاب (٤)' : 'All games (4)'}
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/6 px-2.5 py-1 text-[10px] font-semibold text-[#cfd3df] hover:bg-white/12 hover:text-ink transition"
                  onClick={() => setPlaylist(['tiles', 'batteries', 'doors'])}
                >
                  {t.classic3}
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/6 px-2.5 py-1 text-[10px] font-semibold text-[#cfd3df] hover:bg-white/12 hover:text-ink transition"
                  onClick={() =>
                    setPlaylist([...GAMES, 'tiles'])
                  }
                >
                  {t.marathon5}
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/6 px-2.5 py-1 text-[10px] font-semibold text-[#cfd3df] hover:bg-white/12 hover:text-ink transition"
                  onClick={shufflePlaylist}
                >
                  <Shuffle size={12} />
                  {t.shuffle}
                </button>
              </div>
              <small className="block text-[10px] text-muted mb-1.5">{t.tapToSwap}</small>
            </>
          )}

          <div className="divide-y divide-white/10">
            {playlist.map((g, i) => {
              const dotColor =
                g === 'batteries'
                  ? 'bg-cyan text-cyan'
                  : g === 'doors'
                    ? 'bg-purple text-purple'
                    : 'bg-lime text-lime';
              return (
                <div className="flex items-center gap-2.5 py-3" key={`${i}-${g}`}>
                  <b className="font-mono text-xs text-muted">0{i + 1}</b>
                  {canEditPlaylist ? (
                    <button
                      type="button"
                      className="flex-1 min-w-0 text-start rounded-lg border border-transparent bg-white/[0.03] px-2 py-1.5 hover:bg-white/10 hover:border-white/15 transition"
                      onClick={() => cycleRoundGame(i)}
                      aria-label={`${ar ? 'تغيير لعبة الجولة' : 'Switch round game'} ${i + 1}: ${games[g].title}`}
                    >
                      <strong className="block text-xs">{games[g].title}</strong>
                      <small className="block text-[9px] text-muted mt-1">
                        {games[g].tag} · {(g === 'zone' ? ZONE_DURATION : CONFIG.roundMs) / 1000}s
                      </small>
                    </button>
                  ) : (
                    <div className="flex-1 min-w-0">
                      <strong className="block text-xs">{games[g].title}</strong>
                      <small className="block text-[9px] text-muted mt-1">
                        {games[g].tag} · {(g === 'zone' ? ZONE_DURATION : CONFIG.roundMs) / 1000}s
                      </small>
                    </div>
                  )}
                  {canEditPlaylist && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={i === 0}
                        className="w-[22px] h-[22px] rounded-md grid place-items-center border border-white/10 bg-white/6 text-[#b6bccb] hover:enabled:bg-white/15 hover:enabled:text-ink disabled:opacity-25"
                        aria-label={`${ar ? 'طلع الجولة فوق' : 'Move round up'} ${i + 1}`}
                        onClick={() => moveRound(i, -1)}
                      >
                        <ChevronUp size={13} />
                      </button>
                      <button
                        type="button"
                        disabled={i === playlist.length - 1}
                        className="w-[22px] h-[22px] rounded-md grid place-items-center border border-white/10 bg-white/6 text-[#b6bccb] hover:enabled:bg-white/15 hover:enabled:text-ink disabled:opacity-25"
                        aria-label={`${ar ? 'نزل الجولة تحت' : 'Move round down'} ${i + 1}`}
                        onClick={() => moveRound(i, 1)}
                      >
                        <ChevronDown size={13} />
                      </button>
                      <button
                        type="button"
                        disabled={playlist.length <= 1}
                        className="w-[22px] h-[22px] rounded-md grid place-items-center border border-white/10 bg-white/6 text-[#b6bccb] hover:enabled:bg-white/15 hover:enabled:text-ink disabled:opacity-25"
                        aria-label={`${ar ? 'احذف الجولة' : 'Remove round'} ${i + 1}`}
                        onClick={() => removeRound(i)}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  )}
                  <i className={`w-2 h-2 rounded-full ms-auto shrink-0 shadow-[0_0_10px_currentColor] ${dotColor}`} />
                </div>
              );
            })}
          </div>

          {canEditPlaylist && playlist.length < CONFIG.maxRounds && (
            <button
              type="button"
              className="w-full mt-3 py-2 px-3 rounded-xl border border-dashed border-lime/45 bg-lime/8 text-lime text-[11px] font-semibold flex items-center justify-center gap-1.5 hover:bg-lime/15 hover:border-lime/75 transition"
              onClick={() => setPlaylist([...playlist, GAMES[playlist.length % GAMES.length]])}
            >
              <Plus size={14} />
              {t.addRound} ({playlist.length}/{CONFIG.maxRounds})
            </button>
          )}

          <div className="rounded-xl border border-lime/30 bg-gradient-to-br from-lime/10 to-purple/8 p-4 my-5">
            <Sparkles size={19} className="text-lime mb-2" />
            <strong className="text-xs text-[#e2ecd4]">{t.minority}</strong>
            <p className="mt-2 text-[11px] leading-relaxed text-[#b4c1aa]">
              {ar
                ? 'القاعدة بتاعة الأغلبية، بس اللي اختاروا التانية معاهم اندفاع إضافي. استخدمه صح.'
                : 'The majority makes the rule. The other side gets a bonus dash. Make it count.'}
            </p>
          </div>

          <span className="flex items-center gap-1.5 text-[10px] text-muted">
            <ShieldCheck size={14} className="text-lime" />
            {state.publicRoom
              ? (ar ? 'أي لاعب يقدر يدخل من «ماتش سريع».' : 'Anyone can join through Quick match.')
              : (ar ? 'أوضة خاصة. بالرابط بس.' : 'Private room. Invite only.')}
          </span>
        </aside>
      </div>
    </main>
  );
}
