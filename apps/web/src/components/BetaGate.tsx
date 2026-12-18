'use client';
import { useState } from 'react';
import { KeyRound, LoaderCircle, Ticket } from 'lucide-react';
import { serverUrl } from '../lib/client';
import type { Lang } from '../lib/i18n';
import Avatar from './Avatar';

export default function BetaGate({
  lang,
  setLang,
  checking,
  offline,
  retry,
}: {
  lang: Lang;
  setLang: (lang: Lang) => void;
  checking: boolean;
  offline: boolean;
  retry: () => void;
}) {
  const ar = lang === 'ar';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const inviteCode = String(new FormData(e.currentTarget).get('invite') || '').trim();
    setBusy(true);
    setError('');
    try {
      const response = await fetch(serverUrl() + '/api/session', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inviteCode }),
        signal: AbortSignal.timeout(12000),
      });
      if (response.ok) retry();
      else if (response.status === 429)
        setError(ar ? 'محاولات كتير. جرّب بعد دقيقة.' : 'Too many attempts. Try again in a minute.');
      else if (response.status === 403)
        setError(
          ar ? 'الكود مش صحيح. اتأكد إن معاك آخر دعوة.' : 'Check the code on your latest invite.',
        );
      else throw new Error();
    } catch {
      setError(ar ? 'الاتصال اتقطع. جرّب تاني.' : 'Connection failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main
      dir={ar ? 'rtl' : 'ltr'}
      className="min-h-dvh grid place-items-center px-4 py-6 bg-[radial-gradient(ellipse_at_50%_35%,#332755,transparent_65%)]"
    >
      <section className="w-full max-w-[440px] rounded-[32px] border border-white/15 bg-[#12141ef5] p-6 sm:p-9 text-center shadow-2xl">
        <div className="flex items-center justify-between">
          <strong dir="ltr" className="font-display tracking-widest">
            CHAOS ROOM<span className="text-lime">.</span>
          </strong>
          <button
            className="border border-white/15 rounded-xl px-4 py-2 text-sm"
            onClick={() => setLang(ar ? 'en' : 'ar')}
          >
            {ar ? 'EN' : 'عربي'}
          </button>
        </div>
        <div className="relative flex items-end justify-center mt-5 mb-3">
          <Avatar skin="headphones" color="#b8a3ff" size={64} className="-rotate-12 -me-2" />
          <Avatar
            skin="sprout"
            color="#c6fa6e"
            size={98}
            className="drop-shadow-[0_0_20px_#c6fa6e33]"
          />
          <Avatar skin="crown" color="#ffa27c" size={64} className="rotate-12 -ms-2" />
        </div>
        <span
          dir="ltr"
          className="inline-flex items-center gap-2 text-xs tracking-widest font-bold text-purple"
        >
          <Ticket size={17} /> CLOSED BETA
        </span>
        {checking ? (
          <div role="status" className="mt-5">
            {offline ? (
              <button onClick={retry} className="text-lime">
                {ar ? 'حاول تاني' : 'Retry connection'}
              </button>
            ) : (
              <LoaderCircle
                className="mx-auto animate-spin"
                aria-label={ar ? 'بنتأكد من الدعوة' : 'Checking invite'}
              />
            )}
          </div>
        ) : (
          <form onSubmit={submit}>
            <h1 className="text-3xl font-black my-3">{ar ? 'معاك دعوة؟' : 'Got an invite?'}</h1>
            <p className="text-sm text-muted leading-6 mb-6">
              {ar
                ? 'اكتب كود البيتا مرة واحدة على المتصفح ده. كود الأوضة هتدخله بعدين.'
                : 'Enter your beta invite once on this browser. Room codes come next.'}
            </p>
            <label className="block text-start font-bold text-sm" htmlFor="beta-invite">
              {ar ? 'كود دعوة البيتا' : 'Beta invite code'}
            </label>
            <input
              id="beta-invite"
              name="invite"
              dir="ltr"
              required
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={64}
              placeholder="XXXX-XXXX-XXXX"
              className="mt-2 w-full rounded-2xl border border-white/20 bg-black/30 px-3 py-4 text-center text-lg font-mono uppercase tracking-wider focus:outline-lime"
            />
            {error && (
              <p role="alert" className="mt-3 text-orange text-sm">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="flex items-center justify-center gap-2 rounded-2xl mt-4 w-full bg-lime py-4 font-black text-[#172309] shadow-[0_4px_0_#709534] active:translate-y-0.5"
            >
              {busy ? <LoaderCircle className="animate-spin" size={20} /> : <KeyRound size={20} />}
              {ar ? 'ادخل البيتا' : 'Enter beta'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
