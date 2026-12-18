'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import s from './LegalPage.module.css';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  List,
  Database,
  EyeOff,
  SlidersHorizontal,
  Gamepad2,
  Handshake,
  Shirt,
  Copyright,
  FileText,
  Globe2,
  ShieldCheck,
} from 'lucide-react';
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
          title: 'البيانات اللي بنجمعها ونحفظها',
          items: [
            'جلسة الضيف (Guest Cookie): ملف تعريف ارتباط محمي (HttpOnly موقّع) بيحتوي على معرّف عشوائي مجهول (UUID) فقط ولمدة ٣٠ يوم عشان تقدر ترجع لنفس الجلسة لو الاتصال قطع.',
            'تفضيلات المتصفح المحلية (localStorage): اللغة المختارة، اسمك المستعار في الأوضة، مظهر شخصيتك المجاني، وإعدادات الصوت وتقليل الحركة، وبتتحفظ على جهازك إنت بس.',
            'نتائج الماتشات: كود الأوضة، معرّف الماتش، القواعد المختارة، معرّفات اللاعبين وأسماؤهم وشخصياتهم، والنقاط النهائية لمنع تكرار التسجيل وعرض ملخص النتيجة.',
            'شات اللوبي: أعضاء الأوضة بيشوفوا آخر ١٢ رسالة جاهزة واسم كل لاعب بعت رسالة. السيرفر بيمسح الرسائل لما يبدأ الماتش.',
            'لوحة المتصدرين: في الماتشات من غير بوتات، لو وصلت لأول ١٠ على السيرفر، بيظهر اسمك المستعار وشخصيتك من آخر ماتش محسوب وعدد مرات الفوز ومجموع نقاطك.',
            'بلاغات الأعطال الاختيارية: نص الرسالة اللي بتبعتها بنفسك من نافذة المساعدة مع معرّف الجلسة ومعرّف الماتش الحالي (إن وجد) لمساعدتنا في إصلاح المشاكل.',
            'تسجيل Google اختياري. بنحفظ معرّف حسابك والاسم والبريد الإلكتروني لربط ملفك. بنضم سجل الضيف والنقط والمكافآت للحساب اللي تختاره عشان تلاقي تقدّمك وشخصيتك على أجهزتك. لو الحسابين شاركوا في نفس الماتش بنحسب نتيجة Google مرة واحدة. تسجيل الخروج ما بيلغيش الدمج.',
          ],
        },
        {
          title: 'حاجات مش بنجمعها أبداً',
          items: [
            'مفيش رسائل حرة في شات اللوبي، ولا تسجيل صوتي أو وصول للكاميرا أو الميكروفون.',
            'مفيش إعلانات موجهة أو سكربتات تتبع إعلانية من أطراف خارجية.',
            'مفيش بيانات دفع أو بطاقات بنكية — كل مظاهر الشخصيات الحالية مجانية بالكامل والشراء غير مفعّل.',
          ],
        },
        {
          title: 'التحكم في بياناتك وحذفها',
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
          title: 'طبيعة الخدمة (نسخة تجريبية Beta)',
          items: [
            'اللعبة مخصصة للعب الجماعي في غرف خاصة بالدعوة أو ماتش سريع مع لاعبين تانيين (٢–٦ لاعبين)، وكمان للتدريب الفردي عبر المتصفح.',
            'الخدمة مقدمة «كما هي» في مرحلة Beta 0.2؛ الغرف المباشرة تعمل في ذاكرة السيرفر، وبالتالي قد تتوقف الماتشات الجارية أثناء فترات الصيانة أو إعادة تشغيل السيرفر.',
          ],
        },
        {
          title: 'قواعد السلوك واللعب النظيف',
          items: [
            'اختار اسم مستعار لائق ومحترم (من ١ إلى ١٨ حرف) وماتنتحلش صفة غيرك.',
            'ممنوع استخدام بوتات آلية أو استغلال ثغرات أو محاولة تعطيل السيرفر أو التحايل على حدود الطلبات (Rate Limits).',
            'مضيف الأوضة ليه الحق يخرج أي لاعب من أوضته الخاصة، وإدارة السيرفر تقدر توقف قبول ماتشات جديدة أو تقفل غرف مخالفة وقت الصيانة أو إساءة الاستخدام.',
          ],
        },
        {
          title: 'المظاهر والعناصر التجميلية',
          items: [
            'كل مظاهر الشخصيات المتاحة حالياً هي مظاهر تجريبية مجانية بالكامل ولا تمنح أي ميزة تنافسية في السرعة أو التصادم (Hitbox).',
            'لا توجد أي عمليات شراء بأموال حقيقية أو عملات افتراضية في هذا الإصدار.',
          ],
        },
        {
          title: 'الملكية الفكرية والتراخيص مفتوحة المصدر',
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
        'CHAOS ROOM is built so you and your friends can jump into a match in seconds. Every game is playable as a guest without signing up, and we only store the minimum data required to run rooms and save match summaries.',
      sections: [
        {
          title: 'Information we collect and store',
          items: [
            'Guest session cookie: A signed HttpOnly cookie storing only a random anonymous player UUID for 30 days so your browser can reconnect if your network drops.',
            'Local browser preferences (localStorage): Your chosen language, room nickname, free character skin, and audio/motion/reaction toggles, stored locally on your device.',
            'Match results: Room code, match ID, voted round rules, player IDs, nicknames, characters and final scores persisted to prevent duplicate writes and generate result cards.',
            'Lobby chat: Room members can see the last 12 preset messages and the nicknames of their senders. The server clears these messages when the match starts.',
            'Server leaderboard: The top 10 players in matches without bots are shown with their latest qualifying nickname and character, win count and total points.',
            'Optional issue reports: When you voluntarily submit a report in the Help dialog, we store your message alongside your session UUID and current match ID (if any) to diagnose bugs.',
            'Google sign-in is optional. We store your Google subject ID, name and email to link your profile. Your guest matches, points and rewards merge into the chosen account so you can access your progress and character across devices. If both profiles played the same match, only the original Google result counts. Signing out does not reverse the merge.',
          ],
        },
        {
          title: 'What we never collect',
          items: [
            'No free-form lobby messages, voice chat, camera access, or microphone recording.',
            'No third-party advertising trackers or behavioral profiling scripts.',
            'No payment or billing details — all preview skins are completely free and purchases are disabled.',
          ],
        },
        {
          title: 'Data retention and your choices',
          items: [
            'You can clear local preferences and your guest cookie at any time through your browser site settings.',
            'Live game rooms exist only in server process memory while active. Saved match results are separate from live rooms.',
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
          title: 'Beta service scope',
          items: [
            'CHAOS ROOM offers private rooms by invitation, public Quick matches (2–6 players) and solo practice in the browser.',
            'The service is provided “as is” during Beta 0.2. Because live rooms run in server memory, active matches may be interrupted during maintenance windows, restarts, or network outages.',
          ],
        },
        {
          title: 'Fair play and acceptable conduct',
          items: [
            'Pick respectful nicknames (1–18 characters) and do not impersonate others.',
            'Do not automate bots against hosted servers, exploit protocol bugs, evade rate limits, or disrupt rooms.',
            'Room hosts can remove players from their private room at any time, and server operators may pause new matches or close rooms during maintenance or abuse.',
          ],
        },
        {
          title: 'Cosmetics and disabled purchases',
          items: [
            'All character skins are free preview cosmetics and never alter movement speed or collision hitboxes.',
            'No real-money purchases, virtual currencies, or paid entitlements are enabled in this release.',
          ],
        },
        {
          title: 'Intellectual property and open-source notices',
          items: [
            'Procedural character vectors, arenas, and synthesized audio were authored for CHAOS ROOM, and repository source code is licensed under the MIT License.',
            'Bundled fonts (Cairo and Space Grotesk) ship under the SIL Open Font License 1.1 (/licenses/), and UI icons use lucide-react under the ISC License.',
          ],
        },
      ],
    },
  },
};

const chapters = {
  privacy: { ids: ['data', 'exclusions', 'choices'], icons: [Database, EyeOff, SlidersHorizontal] },
  terms: {
    ids: ['service', 'fair-play', 'cosmetics', 'licenses'],
    icons: [Gamepad2, Handshake, Shirt, Copyright],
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
  }, [lang]);

  function switchLanguage() {
    const next = lang === 'ar' ? 'en' : 'ar';
    setLang(next);
    try {
      localStorage.setItem('chaos.lang', next);
    } catch {}
  }

  const ar = lang === 'ar';
  const copy = content[lang][kind];
  const { ids, icons } = chapters[kind];
  const [active, setActive] = useState(0);
  const number = new Intl.NumberFormat(ar ? 'ar-EG' : 'en', { minimumIntegerDigits: 2 });
  useEffect(() => {
    const sections = ids.map((id) => document.getElementById(id)!);
    function sync() {
      const bottom =
        window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      // The last two anchors may share the same scroll position on tall screens.
      const target = ids.indexOf(window.location.hash.slice(1));
      if (bottom && target >= 0 && sections[target].getBoundingClientRect().top >= 0) {
        setActive(target);
        return;
      }
      const next = sections.findIndex(
        (node) => node.getBoundingClientRect().top > window.innerHeight * 0.33,
      );
      setActive(bottom || next === -1 ? sections.length - 1 : Math.max(0, next - 1));
    }
    sync();
    window.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      window.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, [ids, lang]);
  const BackArrow = ar ? ArrowRight : ArrowLeft;

  return (
    <div id="top" className={s.page} data-kind={kind}>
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
            onClick={switchLanguage}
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

      <main>
        <section className={s.hero}>
          <div className={s.title}>
            <small dir="ltr">{copy.kicker}</small>
            <h1>
              {copy.title}
              <span>.</span>
            </h1>
            <div className={s.version}>{copy.updated}</div>
          </div>
          <p>{copy.intro}</p>
          <div className={s.visual} aria-hidden="true">
            <i />
            <i />
            <Image
              src={`/${kind}.webp`}
              alt=""
              width={270}
              height={270}
              unoptimized
              loading="eager"
            />
          </div>
        </section>
        <div className={s.layout}>
          <aside>
            <nav className={s.pages} aria-label={ar ? 'الخصوصية والشروط' : 'Legal pages'}>
              {(['privacy', 'terms'] as const).map((page) => {
                const Icon = page === 'privacy' ? ShieldCheck : FileText;
                return (
                  <Link
                    key={page}
                    href={'/' + page}
                    aria-current={kind === page ? 'page' : undefined}
                  >
                    <Icon size={17} />
                    {content[lang][page].title}
                  </Link>
                );
              })}
            </nav>
            <nav className={s.index} aria-label={ar ? 'فهرس الصفحة' : 'On this page'}>
              <strong>
                <List size={17} />
                {ar ? 'في الصفحة دي' : 'On this page'}
              </strong>
              {copy.sections.map((section, i) => (
                <a
                  key={ids[i]}
                  href={'#' + ids[i]}
                  aria-current={active === i ? 'location' : undefined}
                >
                  <b>{number.format(i + 1)}</b>
                  {section.title}
                </a>
              ))}
            </nav>
          </aside>
          <div className={s.sections}>
            {copy.sections.map((section, i) => {
              const Icon = icons[i];
              return (
                <section key={ids[i]} id={ids[i]} tabIndex={-1}>
                  <h2>
                    <span>
                      <Icon size={22} />
                    </span>
                    {section.title}
                    <small dir="ltr">{number.format(i + 1)}</small>
                  </h2>
                  <ul>
                    {section.items.map((item, j) => {
                      const split = item.indexOf(': ');
                      return (
                        <li key={j}>
                          {split > 0 && split < 60 ? (
                            <>
                              <strong>{item.slice(0, split)}</strong>
                              {item.slice(split + 2)}
                            </>
                          ) : (
                            item
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
            <a className={s.up} href="#top">
              <ArrowUp size={16} />
              {ar ? 'ارجع لفوق' : 'Back to top'}
            </a>
          </div>
        </div>
      </main>
      <footer className="flex flex-wrap items-center justify-between gap-5 py-6 border-t border-white/10 text-[10px] text-muted">
        <span className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4">
          <span
            className="font-display font-extrabold text-[11px] tracking-wider text-[#c5ced8]"
            dir="ltr"
          >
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
