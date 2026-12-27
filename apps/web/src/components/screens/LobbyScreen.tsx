import Image from 'next/image';
import s from './LobbyScreen.module.css';
import { arenaCovers as covers } from './arenaCovers';
import { useEffect, useState } from 'react';
import Showcase from '../Showcase';
import type { CSSProperties } from 'react';
import {
  Globe2,
  LockKeyhole,
  Users,
  Shirt,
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
  Share2,
  Sparkles,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {
  BOT_DIFFICULTIES,
  COLORS,
  CONFIG,
  DEFAULT_BOT_DIFFICULTY,
  DEFAULT_GAMES,
  CLASSIC_GAMES,
  ARCADE_GAMES,
  GAMES,
  TOURNAMENT_LENGTHS,
  TOURNAMENT_XP,
  roundDuration,
  type BotDifficulty,
  type GameKind,
} from '@chaos/shared';
import Avatar from '../Avatar';
import LobbyChat from './LobbyChat';
import TeamLobby from './TeamLobby';
import { TeamMark } from './TeamMark';
import { num, type RoomProps } from './types';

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
}: RoomProps & { mute: boolean; onWardrobe: () => void }) {
  const player = state.players.find((p) => p.id === identity?.id);
  const connected = state.players.filter((p) => p.connected).length;
  const allReady = !state.players.some((p) => p.connected && !p.ready);
  const capacity = state.teamSize ? state.teamSize * 2 : CONFIG.maxPlayers;
  const enoughPlayers = state.teamSize ? connected === capacity : connected >= 2;
  const canStart = enoughPlayers && allReady;
  const ar = lang === 'ar';
  const [difficulty, setDifficulty] = useState<BotDifficulty>(DEFAULT_BOT_DIFFICULTY);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator.share === 'function'), []);
  async function shareRoom() {
    try {
      await navigator.share({
        title: 'CHAOS ROOM',
        url: new URL('/room/' + state.code, window.location.origin).href,
      });
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) await invite();
    }
  }
  const readyCount = state.players.filter((p) => p.connected && p.ready).length;
  const playlist = state.playlist?.length ? state.playlist : GAMES;
  const first = playlist[0];
  useEffect(() => {
    void Promise.all([import('../onlineArena'), import('../../lib/models')])
      .then(([, assets]) => assets.warmArena(first))
      .catch(() => {});
  }, [first]);
  const canEditPlaylist = isHost && !state.training;
  const cup = state.tournament;
  const bots = state.players.some(p => p.bot);
  const matchCount = (total: number) => ar
    ? total === 2 ? 'ماتشين' : num(total, lang) + ' ماتشات'
    : total + ' matches';
  const roundsPerMatch = ar
    ? playlist.length === 1 ? 'جولة واحدة' : playlist.length === 2 ? 'جولتين' : num(playlist.length, lang) + ' جولات'
    : playlist.length === 1 ? '1 round' : playlist.length + ' rounds';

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
    state.teamSize && !enoughPlayers
      ? state.players.length === capacity
        ? ar ? 'مستنيين اللاعبين يرجعوا للأوضة.' : 'Waiting for players to reconnect.'
        : isHost && !cup
          ? ar ? 'اعزم صحابك أو ضيف بوتات عشان تكمّل الفريقين.' : 'Invite friends or add bots to fill both teams.'
          : ar ? 'اعزم صحابك عشان تكمّلوا الفريقين.' : 'Invite friends to fill both teams.'
    : connected < 2
      ? state.publicRoom
        ? t.publicWaiting
        : isHost
          ? ar
            ? cup ? 'ابعت الدعوة لصاحبك عشان تبدأوا البطولة.' : 'ابعت الدعوة لصاحبك أو ضيف بوت عشان تبدأوا.'
            : cup ? 'Invite a friend to start the cup.' : 'Invite a friend or add a bot to start.'
          : ar
            ? 'ابعت الدعوة لصاحبك عشان تبدأوا.'
            : 'Invite a friend to start.'
      : !player?.ready
        ? ar ? 'دوس «أنا جاهز» عشان نبدأ.' : 'Press “I’m ready” to join the match.'
        : !allReady
          ? ar ? 'إنت جاهز. مستنيين باقي الشلة.' : 'You’re ready. Waiting for the others.'
        : isHost
          ? ar
            ? 'كلكم جاهزين. ابدأ الماتش!'
            : 'Everyone’s ready. Start the match!'
          : ar
            ? 'كلكم جاهزين. مستنيين المضيف يبدأ.'
            : 'Everyone’s ready. Waiting for the host.';

  return (
    <main className={s.page}>
      <header className={s.heading}>
        <div>
          <span className={`section-kicker ${s.privacy}`}>
            {state.publicRoom ? <Globe2 size={15} /> : <LockKeyhole size={14} />}
            {state.publicRoom ? t.publicRoom : ar ? 'أوضة خاصة' : 'Private room'}
          </span>
          <h1>
            {state.training ? t.training : canStart
              ? ar ? 'كلكم جاهزين' : 'Everyone’s ready'
              : connected === capacity ? ar ? 'الأوضة كاملة' : 'Room full'
              : t.waiting}
            <span className="text-lime">.</span>
          </h1>
        </div>
        <button className={s.exit} onClick={() => void leave()}>
          <LogOut size={16} />
          {t.leave}
        </button>
      </header>
      <div className={s.layout}>
        <div className={s.column}>
          <section className={s.stage}>
            <div className={s.ticket}>
              <div>
                <span>{t.code}</span>
                <strong dir="ltr">{state.code}</strong>
              </div>
              <div className={s.invites}>
                {canShare && (
                  <button type="button" className="btn btn-secondary" onClick={() => void shareRoom()}
                    aria-label={ar ? 'شارك لينك الأوضة' : 'Share room link'}>
                    <Share2 size={18} />
                  </button>
                )}
                <button className="btn btn-primary" onClick={() => void invite()} aria-live="polite">
                  {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? t.copied : t.invite}
                </button>
              </div>
            </div>
            <Showcase kind="lobby" actors={state.players} ar={ar}>
              {state.players.map((p) => (
                <Avatar key={p.id} skin={p.skin} color={COLORS[p.color]} size={90} />
              ))}
            </Showcase>
            <div className={s.controls}>
              {!state.training && !state.publicRoom && !state.smokeTest && (isHost || state.teamSize) && (
                <TeamLobby
                  key={state.teamSize ?? 0}
                  state={state}
                  identity={identity}
                  isHost={isHost}
                  command={command}
                  lang={lang}
                  t={t}
                />
              )}
              {!state.training && !state.publicRoom && !state.smokeTest && (isHost || cup) && (
                <div className={s.cup} data-cup-size={cup?.total ?? 0}>
                  <div>
                    <strong><Trophy size={17} />{ar ? 'بطولة الشلة' : 'Friends Cup'}</strong>
                    {isHost && (
                      <div role="group" aria-label={ar ? 'عدد ماتشات البطولة' : 'Cup match count'}>
                        {[0, ...TOURNAMENT_LENGTHS].map(total => (
                          <button key={total} disabled={!!total && bots}
                            aria-pressed={total === (cup?.total ?? 0)}
                            aria-label={total ? (ar ? 'بطولة من ' : '') + matchCount(total) : undefined}
                            onClick={() => void command({ type: 'tournament', total })}>
                            {total ? num(total, lang) : ar ? 'ماتش واحد' : 'Single'}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {cup ? (
                    <p>
                      {matchCount(cup.total)} × {roundsPerMatch}.{' '}
                      {state.teamSize
                        ? ar ? 'الفريق صاحب أعلى مجموع يكسب. لو اتعادلتم، الكأس مشتركة.' : 'The highest team total wins. Both teams share a tie.'
                        : ar ? 'أعلى مجموع يكسب، والتعادل يخلّي الكأس مشتركة.' : 'Highest total wins. Tied leaders share the cup.'}
                      {' '}{state.teamSize ? ar ? 'لكل فائز' : 'Each winner' : ar ? 'البطل' : 'Champion'} <bdi dir="ltr">+{num(TOURNAMENT_XP.champion, lang)} XP</bdi>
                      {' · '}{ar ? 'باقي اللي كمّلوا' : 'Other finishers'} <bdi dir="ltr">+{num(TOURNAMENT_XP.finisher, lang)} XP</bdi>
                    </p>
                  ) : bots ? <p>{ar ? 'شيل البوتات عشان تقدر تختار بطولة.' : 'Remove bots to enable a cup.'}</p> : null}
                </div>
              )}
              <div className={`ready-summary ${s.ready}`} role="status" data-ready={canStart}>
                <b dir="ltr">
                  {canStart ? <Check size={15} /> : <Users size={15} />}
                  {readyCount}/{state.teamSize ? capacity : connected}
                </b>
                <span>{state.training ? t.trainingHint : readyHint}</span>
              </div>
              <div className={s.actions}>
                <button className="btn btn-secondary" onClick={onWardrobe} aria-label={ar ? 'اختار شخصيتك' : 'Choose your character'}>
                  <Shirt size={18} />
                  <span>{t.wardrobe}</span>
                </button>
                <button
                  className={`btn ${player?.ready ? 'btn-secondary' : 'btn-primary'}`}
                  aria-pressed={!!player?.ready}
                  onClick={() => void command({ type: 'ready', ready: !player?.ready })}
                >
                  <Check size={17} />
                  {player?.ready ? t.unready : t.ready}
                </button>
                {isHost && (
                  <button
                    className="btn btn-primary"
                    disabled={!state.training && !canStart}
                    onClick={() => void command({ type: 'start' })}
                  >
                    <Play size={16} fill="currentColor" />
                    {cup ? ar ? 'ابدأ البطولة' : 'Start cup' : t.start}
                  </button>
                )}
              </div>
            </div>
          </section>
          <section className={s.people}>
            <div className={s.bar}>
              <h2>
                <Users size={18} />
                {t.players}{' '}
                <small dir="ltr">
                  {connected}/{capacity}
                </small>
              </h2>
              {isHost && !state.training && !cup && state.players.length < capacity && (
                <div className={s.add}>
                  <div role="group" aria-label={t.newBotDifficulty}>
                    {BOT_DIFFICULTIES.map((level) => (
                      <button
                        key={level}
                        aria-pressed={level === difficulty}
                        onClick={() => setDifficulty(level)}
                      >
                        {t[level]}
                      </button>
                    ))}
                  </div>
                  <button
                    className={s.addBot}
                    onClick={() => void command({ type: 'addBot', lang, difficulty })}
                  >
                    <Bot size={17} />
                    {t.addBot}
                  </button>
                </div>
              )}
            </div>
            <div className={s.roster}>
              {state.players.map((p) => (
                <div
                  key={p.id}
                  className={`crew-slot occupied ${s.member}`}
                  style={{ '--seat': COLORS[p.color] } as CSSProperties}
                >
                  <Avatar skin={p.skin} color={COLORS[p.color]} size={44} />
                  <div className={s.info}>
                    <strong>
                      <TeamMark team={p.team} />
                      <bdi title={p.name}>{p.name}</bdi>
                      {p.id === identity?.id && <small>{t.you}</small>}
                      {p.bot && <small className="bot-badge">{t.botTag}</small>}
                    </strong>
                    <div>
                      {p.id === state.hostId && (
                        <span className={s.crown}>
                          <Crown size={13} />
                          {t.host}
                        </span>
                      )}
                      {p.bot ? (
                        isHost && !state.training ? (
                          <select
                            aria-label={`${t.botDifficulty} ${p.name}`}
                            value={p.botDifficulty ?? DEFAULT_BOT_DIFFICULTY}
                            onChange={(e) =>
                              void command({
                                type: 'setBotDifficulty',
                                playerId: p.id,
                                difficulty: e.target.value,
                              })
                            }
                          >
                            {BOT_DIFFICULTIES.map((level) => (
                              <option key={level} value={level}>
                                {t[level]}
                              </option>
                            ))}
                          </select>
                        ) : (
                          t[p.botDifficulty ?? DEFAULT_BOT_DIFFICULTY]
                        )
                      ) : null}
                      <span className={p.connected && p.ready ? s.done : undefined}>
                        {p.connected ? (
                          p.ready ? (
                            <>
                              <Check size={13} />
                              {ar ? 'جاهز' : 'Ready'}
                            </>
                          ) : ar ? (
                            'بيجهّز'
                          ) : (
                            'Getting ready'
                          )
                        ) : (
                          t.disconnected
                        )}
                      </span>
                    </div>
                  </div>
                  {isHost && p.id !== identity?.id && (
                    <button
                      className={s.kick}
                      aria-label={`${t.kick}: ${p.name}`}
                      onClick={() => void command({ type: 'kick', playerId: p.id })}
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
          {!state.training && !mute && (
            <LobbyChat lang={lang} messages={state.lobbyChat ?? []} command={command} />
          )}
        </div>

        <aside className={s.rounds}>
          <div className="flex items-center justify-between gap-2 mb-3.5">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <Zap size={18} className="text-lime" />
              {ar ? 'جولات الماتش' : 'Match rounds'}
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
              <div className={s.presets}>
                <button
                  type="button"

                  onClick={() => setPlaylist([...CLASSIC_GAMES])}
                >
                  {ar ? 'الألعاب الأصلية (٦)' : 'Original six'}
                </button>
                <button type="button" className={s.newGames} onClick={() => setPlaylist([...ARCADE_GAMES])}>
                  {ar ? 'الألعاب الجديدة (٥)' : 'New games (5)'}
                </button>
                <button
                  type="button"

                  onClick={() => setPlaylist(['tiles', 'batteries', 'doors'])}
                >
                  {t.classic3}
                </button>
                <button
                  type="button"

                  onClick={() => setPlaylist([...DEFAULT_GAMES, 'tiles'])}
                >
                  {t.marathon5}
                </button>
                <button
                  type="button"

                  onClick={shufflePlaylist}
                >
                  <Shuffle size={12} />
                  {t.shuffle}
                </button>
                <button type="button" onClick={() => setPlaylist(['push'])}>
                  {games.push.title}
                </button>
                <button type="button" onClick={() => setPlaylist(['bomb'])}>
                  {games.bomb.title}
                </button>
                {ARCADE_GAMES.map(kind => (
                  <button type="button" key={kind} onClick={() => setPlaylist([kind])}>
                    {games[kind].title}
                  </button>
                ))}
              </div>
              <small className="block text-[10px] text-muted mb-1.5">{t.tapToSwap}</small>
            </>
          )}

          <div className="divide-y divide-white/10">
            {playlist.map((g, i) => {
              return (
                <div className={s.round} key={`${i}-${g}`}>
                  <div className={s.art}>
                    <Image src={covers[g]} alt="" fill sizes="60px" />
                    <b>0{i + 1}</b>
                  </div>
                  {canEditPlaylist ? (
                    <button
                      type="button"
                      className="flex-1 min-w-0 text-start rounded-lg border border-transparent bg-white/[0.03] px-2 py-1.5 hover:bg-white/10 hover:border-white/15 transition"
                      onClick={() => cycleRoundGame(i)}
                      aria-label={`${ar ? 'تغيير لعبة الجولة' : 'Switch round game'} ${i + 1}: ${games[g].title}`}
                    >
                      <strong className="block text-xs">{games[g].title}</strong>
                      <small className="block text-[9px] text-muted mt-1">
                        {games[g].tag} · {g === 'bomb' ? (ar ? '٥ أو ٨ ث لكل فتيل' : '5s or 8s per fuse') : roundDuration(g) / 1000 + 's'}
                      </small>
                    </button>
                  ) : (
                    <div className="flex-1 min-w-0">
                      <strong className="block text-xs">{games[g].title}</strong>
                      <small className="block text-[9px] text-muted mt-1">
                        {games[g].tag} · {g === 'bomb' ? (ar ? '٥ أو ٨ ث لكل فتيل' : '5s or 8s per fuse') : roundDuration(g) / 1000 + 's'}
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

          <div className={s.tip}>
            <Sparkles size={17} />
            <span>
              {ar
                ? 'لو اختيارك خسر في التصويت، ليك اندفاع إضافي.'
                : 'Vote on the losing side and you get a bonus dash.'}
            </span>
          </div>

          <span className="flex items-center gap-1.5 text-[10px] text-muted">
            <ShieldCheck size={14} className="text-lime" />
            {state.publicRoom
              ? ar
                ? 'أي لاعب يقدر يدخل من «ماتش سريع».'
                : 'Anyone can join through Quick match.'
              : ar
                ? 'أوضة خاصة. بالكود أو الرابط.'
                : 'Private room. Invite only.'}
          </span>
        </aside>
      </div>
    </main>
  );
}
