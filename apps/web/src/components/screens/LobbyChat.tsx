import { useEffect, useRef } from 'react';
import { MessageCircle } from 'lucide-react';
import { LOBBY_MESSAGES, type LobbyChatEntry } from '@chaos/shared';
import type { Lang } from '../../lib/i18n';
import type { Command } from './types';

const phrases = {
  ar: { hello: 'أهلاً!', readyUp: 'يلا جهّزوا!', oneMinute: 'دقيقة واحدة', goodLuck: 'حظ حلو يا جماعة!' },
  en: { hello: 'Hey!', readyUp: 'Ready up!', oneMinute: 'One minute', goodLuck: 'Good luck!' },
};

export default function LobbyChat({ lang, messages, command }: {
  lang: Lang; messages: LobbyChatEntry[]; command: Command;
}) {
  const log = useRef<HTMLDivElement>(null);
  const latest = messages.at(-1)?.id;
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [latest]);
  const title = lang === 'ar' ? 'شات سريع' : 'Quick chat';
  const label = (message: LobbyChatEntry['message']) =>
    message in phrases[lang] ? phrases[lang][message as keyof typeof phrases.en] : message;

  return (
    <section aria-labelledby="lobby-chat-title" className="my-4 rounded-xl border border-white/10 bg-[#0e1118] p-3 sm:p-4">
      <h2 id="lobby-chat-title" className="flex items-center gap-2 text-sm font-semibold">
        <MessageCircle size={16} className="text-purple" /> {title}
      </h2>
      <div ref={log} role="log" aria-label={title} className="my-3 max-h-28 min-h-8 space-y-1 overflow-y-auto text-sm">
        {messages.length === 0 && (
          <p className="text-xs text-muted">{lang === 'ar' ? 'سلّم على اللي في الأوضة.' : 'Say hi to the room.'}</p>
        )}
        {messages.map((entry) => (
          <div key={entry.id} className="flex items-baseline gap-2 break-all">
            <bdi className="text-xs font-semibold text-purple">{entry.name}</bdi>
            <span>{label(entry.message)}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {LOBBY_MESSAGES.map((message) => (
          <button
            key={message}
            type="button"
            className="min-h-10 min-w-10 rounded-lg border border-white/15 px-2.5 text-xs hover:border-purple/60 hover:bg-purple/15"
            onClick={() => void command({ type: 'lobbyChat', message })}
          >
            {label(message)}
          </button>
        ))}
      </div>
    </section>
  );
}
