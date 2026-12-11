'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, FileText, Globe2, ShieldCheck } from 'lucide-react';
import type { Lang } from '../lib/i18n';

type Section = { title: string; items: string[] };

const content: Record<
  Lang,
  Record<
    'privacy' | 'terms',
    {
      kicker: string;
      title: string;
      updated: string;
      intro: string;
      sections: Section[];
    }
  >
> = {
  ar: {
    privacy: {
      kicker: 'CHAOS ROOM / PRIVACY POLICY',
      title: 'سياسة الخصوصية',
      updated: 'آخر تحديث: الإصدار التجريبي Beta 0.2',
      intro:
        'صمّمنا CHAOS ROOM (أوضة الفوضى) عشان تلعب مع صحابك بسرعة ومن غير تعقيد. تقدر تلعب كل الألعاب كضيف من غير إنشاء حساب، وبنحتفظ بس بالبيانات الضرورية لتشغيل الغرف وحفظ نتائج الماتشات.',
      sections: [
        {
          title: '١. البيانات اللي بنجمعها ونحفظها',
          items: [
            'جلسة الضيف (Guest Cookie): ملف تعريف ارتباط محمي (HttpOnly موقّع) بيحتوي على معرّف عشوائي مجهول (UUID) فقط ولمدة ٣٠ يوم عشان تقدر ترجع لنفس الجلسة لو الاتصال قطع.',
            'تفضيلات المتصفح المحلية (localStorage): اللغة المختارة، اسمك المستعار في الأوضة، مظهر شخصيتك المجاني، وإعدادات الصوت وتقليل الحركة، وبتتحفظ على جهازك إنت بس.',
            'نتائج الماتشات: كود الأوضة، معرّف الماتش، القواعد المختارة، أسماء اللاعبين في الماتش، والنقاط النهائية لمنع تكرار التسجيل وعرض ملخص النتيجة.',
            'بلاغات الأعطال الاختيارية: نص الرسالة اللي بتبعتها بنفسك من نافذة المساعدة مع معرّف الجلسة ومعرّف الماتش الحالي (إن وجد) لمساعدتنا في إصلاح المشاكل.',
            'ربط حساب Google الاختياري (عند تفعيله): عند اختيارك ربط حساب Google عبر OIDC، بنستلم المعرّف الفريد للحساب (sub) والاسم والبريد الإلكتروني لحفظ مظهر شخصيتك المختار عبر أجهزتك فقط.',
          ],
        },
        {
          title: '٢. حاجات مش بنجمعها أبداً',
          items: [
            'مفيش شات كتابي أو تسجيل صوتي أو وصول للكاميرا أو الميكروفون.',
            'مفيش إعلانات موجهة أو سكربتات تتبع إعلانية من أطراف خارجية.',
            'مفيش بيانات دفع أو بطاقات بنكية — كل مظاهر الشخصيات الحالية مجانية بالكامل والشراء غير مفعّل.',
          ],
        },
        {
          title: '٣. التحكم في بياناتك وحذفها',
          items: [
            'تقدر تمسح بيانات جهازك في أي وقت بمسح بيانات الموقع (Site Data / Cookies) من المتصفح.',
            'الغرف النشطة بتعيش في ذاكرة السيرفر المؤقتة وقت اللعب بس ومش بتتحفظ بعد انتهاء الجلسة إلا ملخص النتيجة النهائية.',
            'لو ربطت حساب Google أو بعتّ بلاغ مشكلة وحابب تحذف بياناتك المسجلة، تقدر تتواصل مع مشغّل النسخة أو عبر صفحة المشروع الرسمية لطلب الحذف.',
          ],
        },
      ],
    },
    terms: {
      kicker: 'CHAOS ROOM / TERMS OF USE',
      title: 'شروط الاستخدام',
      updated: 'آخر تحديث: الإصدار التجريبي Beta 0.2',
      intro:
        'باستخدامك للعبة CHAOS ROOM (أوضة الفوضى)، فإنت موافق على الشروط البسيطة دي لضمان تجربة لعب ممتعة وآمنة ليك ولصحابك.',
      sections: [
        {
          title: '١. طبيعة الخدمة (نسخة تجريبية Beta)',
          items: [
            'اللعبة مخصصة للعب الجماعي في غرف خاصة بالدعوة (٢–٦ لاعبين) أو التدريب الفردي عبر المتصفح.',
            'الخدمة مقدمة «كما هي» في مرحلة Beta 0.2؛ الغرف المباشرة تعمل في ذاكرة السيرفر، وبالتالي قد تتوقف الماتشات الجارية أثناء فترات الصيانة أو إعادة تشغيل السيرفر.',
          ],
        },
        {
          title: '٢. قواعد السلوك واللعب النظيف',
          items: [
            'اختار اسم مستعار لائق ومحترم (من ١ إلى ١٨ حرف) وماتنتحلش صفة غيرك.',
            'ممنوع استخدام بوتات آلية أو استغلال ثغرات أو محاولة تعطيل السيرفر أو التحايل على حدود الطلبات (Rate Limits).',
            'مضيف الأوضة ليه الحق يخرج أي لاعب من أوضته الخاصة، وإدارة السيرفر تقدر توقف قبول ماتشات جديدة أو تقفل غرف مخالفة وقت الصيانة أو إساءة الاستخدام.',
          ],
        },
        {
          title: '٣. المظاهر والعناصر التجميلية',
          items: [
            'كل مظاهر الشخصيات المتاحة حالياً هي مظاهر تجريبية مجانية بالكامل ولا تمنح أي ميزة تنافسية في السرعة أو التصادم (Hitbox).',
            'لا توجد أي عمليات شراء بأموال حقيقية أو عملات افتراضية في هذا الإصدار.',
          ],
        },
        {
          title: '٤. الملكية الفكرية والتراخيص مفتوحة المصدر',
          items: [
            'الرسومات المتجهة للشخصيات والساحات والمؤثرات الصوتية المولّدة مصممة خصيصاً للمشروع، والكود المصدري متاح وفق رخصة المستودع (MIT License).',
            'الخطوط المدمجة محلياً (Cairo و Space Grotesk) مرخصة بموجب SIL Open Font License 1.1 وموجودة في المسار /licenses/، وأيقونات الواجهة من مكتبة lucide-react بموجب رخصة ISC.',
          ],
        },
      ],
    },
  },
  en: {
    privacy: {
      kicker: 'CHAOS ROOM / PRIVACY POLICY',
      title: 'Privacy Policy',
      updated: 'Last updated: Beta 0.2',
      intro:
        'CHAOS ROOM is built so you and your friends can jump into a private match in seconds. Every game is playable as a guest without signing up, and we only store the minimum data required to run rooms and save match summaries.',
      sections: [
        {
          title: '1. Information we collect and store',
          items: [
            'Guest session cookie: A signed HttpOnly cookie storing only a random anonymous player UUID for 30 days so your browser can reconnect if your network drops.',
            'Local browser preferences (localStorage): Your chosen language, room nickname, free character skin, and audio/motion/reaction toggles, stored locally on your device.',
            'Match results: Room code, match ID, voted round rules, player nicknames, and final scores persisted to prevent duplicate writes and generate result cards.',
            'Optional issue reports: When you voluntarily submit a report in the Help dialog, we store your message alongside your session UUID and current match ID (if any) to diagnose bugs.',
            'Optional Google account linking (when enabled): If you choose to link Google via OIDC, we store your Google subject ID, display name, and email solely to sync your chosen character skin across devices.',
          ],
        },
        {
          title: '2. What we never collect',
          items: [
            'No text chat, voice chat, camera access, or microphone recording.',
            'No third-party advertising trackers or behavioral profiling scripts.',
            'No payment or billing details — all preview skins are completely free and purchases are disabled.',
          ],
        },
        {
          title: '3. Data retention and your choices',
          items: [
            'You can clear local preferences and your guest cookie at any time through your browser site settings.',
            'Live game rooms exist only in server process memory while active; only final match summaries and voluntary issue reports are persisted.',
            'If you linked a Google account or submitted feedback and want your stored records removed, contact the deployment operator or open a request on the project repository.',
          ],
        },
      ],
    },
    terms: {
      kicker: 'CHAOS ROOM / TERMS OF USE',
      title: 'Terms of Use',
      updated: 'Last updated: Beta 0.2',
      intro:
        'By accessing or playing CHAOS ROOM, you agree to these straightforward rules designed to keep matches fair, safe, and fun for everyone.',
      sections: [
        {
          title: '1. Beta service scope',
          items: [
            'CHAOS ROOM provides invite-only multiplayer browser party rooms (2–6 players) and solo practice.',
            'The service is provided “as is” during Beta 0.2. Because live rooms run in server memory, active matches may be interrupted during maintenance windows, restarts, or network outages.',
          ],
        },
        {
          title: '2. Fair play and acceptable conduct',
          items: [
            'Pick respectful nicknames (1–18 characters) and do not impersonate others.',
            'Do not automate bots against hosted servers, exploit protocol bugs, evade rate limits, or disrupt rooms.',
            'Room hosts can remove players from their private room at any time, and server operators may pause new matches or close rooms during maintenance or abuse.',
          ],
        },
        {
          title: '3. Cosmetics and disabled purchases',
          items: [
            'All character skins are free preview cosmetics and never alter movement speed or collision hitboxes.',
            'No real-money purchases, virtual currencies, or paid entitlements are enabled in this release.',
          ],
        },
        {
          title: '4. Intellectual property and open-source notices',
          items: [
            'Procedural character vectors, arenas, and synthesized audio were authored for CHAOS ROOM, and repository source code is licensed under the MIT License.',
            'Bundled fonts (Cairo and Space Grotesk) ship under the SIL Open Font License 1.1 (/licenses/), and UI icons use lucide-react under the ISC License.',
          ],
        },
      ],
    },
  },
};

export default function LegalPage({ kind }: { kind: 'privacy' | 'terms' }) {
  const [lang, setLang] = useState<Lang>('ar');

  useEffect(() => {
    try {
      if (localStorage.getItem('chaos.lang') === 'en') setLang('en');
    } catch {}
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem('chaos.lang', lang);
    } catch {}
  }, [lang]);

  const ar = lang === 'ar';
  const copy = content[lang][kind];
  const BackArrow = ar ? ArrowRight : ArrowLeft;

  return (
    <div className="min-h-screen max-w-[1600px] mx-auto px-[5%] sm:px-[5.4%] overflow-x-clip">
      <header className="h-[72px] sm:h-[clamp(74px,6.3vw,92px)] flex items-center justify-between gap-4 border-b border-white/10">
        <Link
          href="/"
          className="flex items-center gap-2.5 font-display text-[14px] sm:text-[16px] font-black leading-[1.05] tracking-wider"
          dir="ltr"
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
        </Link>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <button
            className="inline-flex items-center justify-center gap-1.5 h-[34px] px-2.5 rounded-lg border border-white/15 bg-white/5 text-xs text-[#cfd4e0] hover:bg-white/10 hover:text-white transition"
            onClick={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
            aria-label="Switch language"
          >
            <Globe2 size={17} />
            <span>{ar ? 'EN' : 'عربي'}</span>
          </button>
          <Link href="/" className="btn btn-secondary px-3.5 py-2 text-xs min-h-[38px]">
            <BackArrow size={16} />
            {ar ? 'ارجع للعبة' : 'Back to game'}
          </Link>
        </div>
      </header>

      <main className="max-w-[860px] mx-auto py-8 sm:py-14 min-h-[calc(100vh-190px)]">
        <div>
          <span className="section-kicker block font-mono text-[10px] font-semibold tracking-widest text-muted" dir="ltr">
            {copy.kicker}
          </span>
          <h1 className="mt-2.5 text-[32px] sm:text-[48px] font-extrabold tracking-tight">
            {copy.title}
            <span className="text-lime">.</span>
          </h1>
          <p className="mt-2 text-xs text-muted">{copy.updated}</p>

          <div className="flex flex-wrap gap-2.5 mt-6" role="navigation" aria-label="Legal pages">
            <Link
              href="/privacy"
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition ${
                kind === 'privacy'
                  ? 'border-lime/55 bg-lime/15 text-lime'
                  : 'border-white/12 bg-white/5 text-[#c2c6d2] hover:bg-white/10 hover:text-ink'
              }`}
              aria-current={kind === 'privacy' ? 'page' : undefined}
            >
              <ShieldCheck size={16} />
              {ar ? 'سياسة الخصوصية' : 'Privacy Policy'}
            </Link>
            <Link
              href="/terms"
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition ${
                kind === 'terms'
                  ? 'border-lime/55 bg-lime/15 text-lime'
                  : 'border-white/12 bg-white/5 text-[#c2c6d2] hover:bg-white/10 hover:text-ink'
              }`}
              aria-current={kind === 'terms' ? 'page' : undefined}
            >
              <FileText size={16} />
              {ar ? 'شروط الاستخدام' : 'Terms of Use'}
            </Link>
          </div>
        </div>

        <p className="mt-7 text-sm leading-[1.9] text-[#cfd3df]">{copy.intro}</p>

        <div className="flex flex-col gap-4 mt-6">
          {copy.sections.map((section, idx) => (
            <section className="glass-panel rounded-2xl p-5 sm:p-6" key={idx}>
              <h2 className="text-lg font-bold text-lime mb-3.5">{section.title}</h2>
              <ul className="list-disc ps-5 flex flex-col gap-2.5">
                {section.items.map((item, j) => (
                  <li key={j} className="text-[13px] leading-[1.85] text-[#c5c9d6]">
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-5 py-6 border-t border-white/10 text-[10px] text-muted">
        <span className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4">
          <span className="font-display font-extrabold text-[11px] tracking-wider text-[#c5ced8]" dir="ltr">
            CHAOS ROOM.
          </span>
          <span>
            {ar ? 'الخناقة الوحيدة اللي آخرها ريماتش.' : 'A little rivalry. A lot of rematches.'}
          </span>
        </span>
        <div className="flex flex-wrap items-center gap-4">
          <Link className="hover:text-ink transition" href="/privacy">
            {ar ? 'الخصوصية' : 'Privacy'}
          </Link>
          <Link className="hover:text-ink transition" href="/terms">
            {ar ? 'الشروط' : 'Terms'}
          </Link>
          <small className="font-mono text-[9px] text-[#6d7485]" dir="ltr">
            v0.2 · BETA
          </small>
        </div>
      </footer>
    </div>
  );
}
