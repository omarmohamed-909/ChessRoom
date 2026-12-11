'use client';

import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import type { Lang } from '../lib/i18n';

type InstallPrompt = Event & { prompt: () => Promise<unknown> };

export default function InstallGame({ lang }: { lang: Lang }) {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [appleMobile, setAppleMobile] = useState(false);
  const [installed, setInstalled] = useState(false);
  const ar = lang === 'ar';
  const label = ar ? 'ثبّت اللعبة' : 'Install game';

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)');
    const mobileSafari = navigator as Navigator & { standalone?: boolean };
    const update = () => setInstalled(standalone.matches || mobileSafari.standalone === true);
    const installable = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPrompt(null);
    };
    update();
    setAppleMobile('standalone' in mobileSafari);
    standalone.addEventListener('change', update);
    window.addEventListener('beforeinstallprompt', installable);
    window.addEventListener('appinstalled', onInstalled);
    if ('serviceWorker' in navigator && window.isSecureContext) {
      void navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    return () => {
      standalone.removeEventListener('change', update);
      window.removeEventListener('beforeinstallprompt', installable);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed) return null;
  if (prompt) {
    return (
      <button
        className="btn btn-secondary min-h-10"
        onClick={() => {
          setPrompt(null);
          void prompt.prompt().catch(() => {});
        }}
      >
        <Download size={15} /> {label}
      </button>
    );
  }
  if (!appleMobile) return null;
  return (
    <details className="rounded-lg border border-white/15 px-3 py-2 text-xs">
      <summary className="cursor-pointer text-ink">{label}</summary>
      <p className="mt-2 max-w-72 leading-relaxed">
        {ar
          ? 'في Safari، افتح المشاركة، اختار «إضافة إلى الشاشة الرئيسية»، وفعّل «فتح كتطبيق ويب» لو ظهر.'
          : 'In Safari, open Share, choose Add to Home Screen, and enable Open as Web App if shown.'}
      </p>
    </details>
  );
}
