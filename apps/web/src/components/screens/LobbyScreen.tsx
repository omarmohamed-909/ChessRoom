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
import { COLORS, CONFIG, GAMES, type GameKind } from '@chaos/shared';
import Avatar from '../Avatar';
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
}: RoomProps) {
  const player = state.players.find((p) => p.id === identity?.id);
  const connected = state.players.filter((p) => p.connected).length;
  const allReady = !state.players.some((p) => p.connected && !p.ready);
  const ar = lang === 'ar';
  const readyCount = state.players.filter((p) => p.connected && p.ready).length;
  const playlist = state.playlist?.length ? state.playlist : GAMES;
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
      ? isHost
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
    <main className="room-page">
      <div className="room-title">
        <div>
          <span className="section-kicker">PRIVATE ROOM / {state.code}</span>
          <h1>
            {state.training ? t.training : t.waiting}
            <span className="accent">.</span>
          </h1>
          <p>{state.training ? t.trainingHint : t.lobbyHint}</p>
        </div>
        <button className="button secondary" onClick={() => void leave()}>
          <LogOut size={17} />
          {t.leave}
        </button>
      </div>
      <div className="lobby-grid">
        <section className="lobby-stage">
          <div className="room-code">
            <span>{t.code}</span>
            <strong dir="ltr">{state.code}</strong>
            <span className="room-count" dir="ltr">
              {connected}/6
            </span>
            <button className="button primary" onClick={() => void invite()}>
              {copied ? <Check size={18} /> : <Copy size={18} />} {copied ? t.copied : t.invite}
            </button>
          </div>
          <div className="lobby-crew">
            {Array.from({ length: 6 }, (_, i) => {
              const p = state.players[i];
              return (
                <div
                  className={`crew-slot ${p ? 'occupied' : ''} ${p?.ready ? 'is-ready' : ''}`}
                  style={p ? ({ '--slot-color': COLORS[p.color] } as CSSProperties) : undefined}
                  key={i}
                >
                  {p ? (
                    <>
                      <div className="crew-person">
                        <Avatar color={COLORS[p.color]} skin={p.skin} size={100} />
                        {p.ready && (
                          <span className="ready-check">
                            <Check size={13} />
                          </span>
                        )}
                      </div>
                      <strong>
                        {p.name} {p.id === identity?.id && <small>({t.you})</small>}
                        {p.bot && (
                          <b className="bot-badge">
                            <Bot size={11} />
                            {t.botTag}
                          </b>
                        )}
                      </strong>
                      <span>
                        {p.id === state.hostId ? (
                          <>
                            <Crown size={12} />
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
                          className="kick-button"
                          aria-label={`${t.kick}: ${p.name}`}
                          onClick={() => void command({ type: 'kick', playerId: p.id })}
                        >
                          <X size={12} />
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="empty-person">
                        <Plus size={28} />
                      </div>
                      <span>{ar ? 'مكان لصاحبك' : 'Room for a friend'}</span>
                      {isHost && !state.training && (
                        <button
                          type="button"
                          className="add-bot-slot"
                          onClick={() => void command({ type: 'addBot', lang })}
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
            <p className="ready-summary" role="status">
              <b>
                <Check size={15} /> {readyCount}/{connected}
              </b>
              {readyHint}
            </p>
          )}
          <div className="lobby-bottom">
            <button
              className={`button ${player?.ready ? 'secondary' : 'primary'}`}
              onClick={() => void command({ type: 'ready', ready: !player?.ready })}
            >
              <Check size={18} />
              {player?.ready ? t.unready : t.ready}
            </button>
            {isHost && (
              <button
                className="button primary"
                disabled={!state.training && (connected < 2 || !allReady)}
                onClick={() => void command({ type: 'start' })}
              >
                <Play size={18} />
                {t.start}
              </button>
            )}
          </div>
        </section>

        <aside className="lobby-sidebar">
          <div className="sidebar-heading">
            <h3>
              <Zap size={18} />
              {ar ? 'الماتش عامل إزاي؟' : 'The chaos ahead'}
            </h3>
            <span className="playlist-count" dir="ltr">
              {playlist.length}/{CONFIG.maxRounds}
            </span>
          </div>

          {canEditPlaylist && (
            <>
              <div className="playlist-presets">
                <button
                  type="button"
                  onClick={() => setPlaylist(['tiles', 'batteries', 'doors'])}
                >
                  {t.classic3}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPlaylist(['tiles', 'batteries', 'doors', 'tiles', 'batteries'])
                  }
                >
                  {t.marathon5}
                </button>
                <button type="button" onClick={shufflePlaylist}>
                  <Shuffle size={12} />
                  {t.shuffle}
                </button>
              </div>
              <small className="playlist-hint">{t.tapToSwap}</small>
            </>
          )}

          <div className="playlist-list">
            {playlist.map((g, i) => (
              <div
                className={`round-preview ${canEditPlaylist ? 'editable' : ''}`}
                data-game={g}
                key={`${i}-${g}`}
              >
                <b>0{i + 1}</b>
                {canEditPlaylist ? (
                  <button
                    type="button"
                    className="round-game-cycle"
                    onClick={() => cycleRoundGame(i)}
                    aria-label={`${ar ? 'تغيير لعبة الجولة' : 'Switch round game'} ${i + 1}: ${games[g].title}`}
                  >
                    <strong>{games[g].title}</strong>
                    <small>{games[g].tag} · 45s</small>
                  </button>
                ) : (
                  <div>
                    <strong>{games[g].title}</strong>
                    <small>{games[g].tag} · 45s</small>
                  </div>
                )}
                {canEditPlaylist && (
                  <div className="round-controls">
                    <button
                      type="button"
                      disabled={i === 0}
                      aria-label={`${ar ? 'طلع الجولة فوق' : 'Move round up'} ${i + 1}`}
                      onClick={() => moveRound(i, -1)}
                    >
                      <ChevronUp size={13} />
                    </button>
                    <button
                      type="button"
                      disabled={i === playlist.length - 1}
                      aria-label={`${ar ? 'نزل الجولة تحت' : 'Move round down'} ${i + 1}`}
                      onClick={() => moveRound(i, 1)}
                    >
                      <ChevronDown size={13} />
                    </button>
                    <button
                      type="button"
                      disabled={playlist.length <= 1}
                      aria-label={`${ar ? 'احذف الجولة' : 'Remove round'} ${i + 1}`}
                      onClick={() => removeRound(i)}
                    >
                      <X size={12} />
                    </button>
                  </div>
                )}
                <i className="round-dot" />
              </div>
            ))}
          </div>

          {canEditPlaylist && playlist.length < CONFIG.maxRounds && (
            <button
              type="button"
              className="add-round-button"
              onClick={() =>
                setPlaylist([...playlist, GAMES[playlist.length % GAMES.length]])
              }
            >
              <Plus size={14} />
              {t.addRound} ({playlist.length}/{CONFIG.maxRounds})
            </button>
          )}

          <div className="minority-note">
            <Sparkles size={20} />
            <strong>{t.minority}</strong>
            <p>
              {ar
                ? 'القاعدة بتاعة الأغلبية، بس اللي اختاروا التانية معاهم اندفاع إضافي. استخدمه صح.'
                : 'The majority makes the rule. The other side gets a bonus dash. Make it count.'}
            </p>
          </div>
          <span className="privacy-note">
            <ShieldCheck size={14} />
            {ar ? 'أوضة خاصة. بالرابط بس.' : 'Private room. Invite only.'}
          </span>
        </aside>
      </div>
    </main>
  );
}
