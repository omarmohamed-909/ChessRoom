import { ArrowUpLeft, ArrowUpRight, ChevronRight, Hash, Play, Plus, Shirt, Sparkles, Users, Zap } from 'lucide-react';
import { GAMES } from '@chaos/shared';
import DashScene from '../DashScene';
import Showcase from '../Showcase';
import type { GameKind, Skin } from '@chaos/shared';
import Image from 'next/image';
import tiles from '../../../../../art/previews/skyfall.webp';
import batteries from '../../../../../art/previews/batteries.webp';
import doors from '../../../../../art/previews/doors.webp';
import zone from '../../../../../art/previews/zone.webp';
import type { Connection, ScreenProps } from './types';
const previews = { tiles, batteries, doors, zone };

type Props = ScreenProps & {
  skin: Skin;
  onWardrobe: () => void;
  busy: boolean;
  connection: Connection;
  onCreate: () => void;
  onJoin: () => void;
  onQuickMatch: () => void;
  onTraining: (game?: GameKind) => void;
};

export default function HomeScreen({
  lang,
  t,
  games,
  busy,
  connection,
  onCreate,
  onJoin,
  onQuickMatch,
  onTraining,
  skin,
  onWardrobe,
}: Props) {
  const Arrow = lang === 'ar' ? ArrowUpLeft : ArrowUpRight;
  const ar = lang === 'ar';

  return (
    <main className="pt-5 sm:pt-[clamp(36px,4.2vw,72px)]">
      <section className="flex flex-col md:grid md:grid-cols-2 items-center gap-7 md:gap-[5%] lg:gap-[6%] md:min-h-[440px]">
        <div className="w-full min-w-0 relative z-[2] md:pb-4">
          <div className="eyebrow inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/6 px-3.5 py-1.5 text-[10px] sm:text-[11px] text-[#d7ded0] mb-5">
            <span className="w-1.5 h-1.5 rounded-full bg-lime shadow-[0_0_0_4px_#c6fa6e1f,0_0_10px_#c6fa6e99] shrink-0" />
            {ar ? 'لعبة واحدة. صحاب كتير. فوضى أكتر.' : 'ONE ROOM. YOUR CREW. TOTAL CHAOS.'}
          </div>

          <h1
            className={
              ar
                ? 'font-black text-[clamp(40px,10.5vw,56px)] sm:text-[clamp(44px,4.85vw,78px)] leading-[1.34]'
                : 'font-black text-[clamp(40px,10vw,52px)] sm:text-[clamp(42px,4.3vw,66px)] leading-[1.08] tracking-[-2.5px]'
            }
          >
            {ar ? (
              <>
                الفوضى أحلى
                <br />
                <span className="text-lime relative">
                  مع صحابك
                  <span
                    className="inline-block ms-3.5 text-[0.47em] text-[#c1a5ff] align-middle -rotate-12"
                    aria-hidden="true"
                  >
                    ✳
                  </span>
                </span>
              </>
            ) : (
              <>
                Chaos is better
                <br />
                <span className="text-lime relative">
                  with your crew
                  <span
                    className="inline-block ms-2 text-[0.47em] text-[#c1a5ff] align-middle -rotate-12"
                    aria-hidden="true"
                  >
                    ✳
                  </span>
                </span>
              </>
            )}
          </h1>

          <p className="mt-5 text-xs sm:text-[14px] leading-[1.95] text-[#c2c6d2]">
            {ar ? (
              <>
                اجمع صحابك، صوّت برجليك، واقلب قوانين اللعبة.
                <br />٤ جولات سريعة… ومفيش حد ضامن يكسب.
              </>
            ) : (
              <>
                Round up your friends. Vote with your feet. Rewrite the rules.
                <br />4 quick rounds. Absolutely no guarantees.
              </>
            )}
          </p>

          <div className="flex flex-wrap gap-2.5 sm:gap-3 mt-6 sm:mt-7">
            <button
              className="btn btn-lg btn-primary basis-full sm:basis-auto hover:enabled:-translate-y-0.5"
              disabled={busy || connection !== 'online'}
              onClick={onQuickMatch}
            >
              <Zap size={20} />
              {t.quickMatch}
            </button>
            <button
              className="btn btn-lg btn-secondary flex-1 sm:flex-none hover:enabled:-translate-y-0.5"
              onClick={onCreate}
            >
              <Plus size={21} />
              {t.play}
              <Arrow size={20} />
            </button>
            <button
              className="btn btn-lg btn-secondary flex-1 sm:flex-none hover:enabled:-translate-y-0.5"
              onClick={onJoin}
            >
              <Hash size={20} />
              {t.join}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[10px] text-[#aeb2bb] mt-5">
            <span className="inline-flex items-center gap-1.5">
              <Users size={15} />
              {ar ? '٢–٦ لاعبين' : '2–6 players'}
            </span>
            <i className="w-1 h-1 rounded-full bg-white/25" />
            <span>{ar ? 'ماتشات سريعة' : 'Quick matches'}</span>
            <i className="w-1 h-1 rounded-full bg-white/25" />
            <span>{ar ? 'من غير تحميل' : 'No downloads'}</span>
          </div>

          <button
            className="training-link mt-5 inline-flex flex-wrap items-center gap-2 rounded-full border border-purple/30 bg-purple/12 px-3.5 py-1.5 text-[11px] text-[#d8c7ff] hover:enabled:bg-purple/20 hover:enabled:border-purple/55 hover:enabled:text-[#f2ebff] max-w-full transition"
            onClick={() => onTraining()}
            disabled={busy || connection !== 'online'}
          >
            <Play size={13} />
            {t.training}
            <span className="text-[10px] text-[#b6b8c4] ms-1">
              {connection !== 'online'
                ? t[connection]
                : ar
                  ? 'خد لفة قبل ما تناديهم'
                  : 'Get a feel before inviting the crew'}
            </span>
            <Arrow size={14} />
          </button>
        </div>

        <div className="w-[96%] sm:w-full min-w-0 self-center" dir="ltr">
          <Showcase
            kind="home"
            ar={ar}
            actors={[
              { id: 'you', color: 0, skin },
              { id: 'dj', color: 1, skin: 'headphones' },
              { id: 'royal', color: 2, skin: 'crown' },
            ]}
          >
            <DashScene arabic={ar} />
          </Showcase>
          <div
            dir={ar ? 'rtl' : 'ltr'}
            className="relative mx-auto mt-1 flex w-fit max-w-full items-center gap-3 sm:gap-4"
          >
            <span aria-hidden="true" className="h-px w-8 bg-linear-to-r from-purple/60 to-transparent ltr:rotate-180 sm:w-14" />
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={onWardrobe}
              className="group inline-flex min-h-12 items-center gap-3 rounded-2xl border border-[#dfd0ff] bg-linear-to-b from-[#e0d4ff] to-[#b69aff] py-1.5 ps-2 pe-3.5 text-sm font-extrabold text-[#24183e] shadow-[0_3px_0_#7555bc,0_8px_28px_#8754ff36] transition motion-safe:hover:-translate-y-0.5 hover:brightness-110 active:shadow-none sm:text-[15px]"
            >
              <span aria-hidden="true" className="relative grid size-8 place-items-center rounded-[10px] bg-[#3b2568] text-[#f2ecff] shadow-[inset_0_1px_2px_#170b32]">
                <Shirt size={19} strokeWidth={2.2} />
                <Sparkles size={12} className="absolute -end-1 -top-1 rounded-full bg-[#3b2568] text-lime" />
              </span>
              {ar ? 'غيّر مظهرك' : 'Change your look'}
              <ChevronRight aria-hidden="true" size={17} strokeWidth={2.6} className="opacity-75 rtl:rotate-180 motion-safe:transition-transform motion-safe:ltr:group-hover:translate-x-0.5 motion-safe:rtl:group-hover:-translate-x-0.5" />
            </button>
            <span aria-hidden="true" className="h-px w-8 bg-linear-to-l from-purple/60 to-transparent ltr:rotate-180 sm:w-14" />
          </div>
        </div>
      </section>

      <section className="mt-10 sm:mt-14 pt-6 sm:pt-7 border-t border-white/10">
        <div className="flex items-start sm:items-end justify-between gap-4 mb-5">
          <div>
            <span className="section-kicker block text-[9px] font-semibold tracking-wider text-muted">
              {ar ? 'نفس الصحاب، تحديات مختلفة' : 'SAME CREW. DIFFERENT CHALLENGES.'}
            </span>
            <h2 className="mt-2 text-[22px] sm:text-[26px] font-bold tracking-tight">
              {ar ? '٤ ألعاب في ماتش واحد' : 'Four games in one match'}
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[10px] text-[#aeb2bb]">
            <Sparkles size={16} className="text-lime" />
            {ar ? 'اختار لعبة وجرّبها لوحدك' : 'Pick a game to try solo'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {GAMES.map((game, i) => {
            const hoverBorder =
              game === 'tiles'
                ? 'hover:border-lime/55 hover:shadow-[inset_0_1px_0_#ffffff1e,0_18px_40px_#c6fa6e14]'
                : game === 'batteries'
                  ? 'hover:border-cyan/55 hover:shadow-[inset_0_1px_0_#ffffff1e,0_18px_40px_#76e8d714]'
                  : 'hover:border-purple/55 hover:shadow-[inset_0_1px_0_#ffffff1e,0_18px_40px_#b8a3ff14]';
            const tagColor =
              game === 'doors'
                ? 'text-[#d6c4ee] border-[#77698f80]'
                : game === 'batteries'
                  ? 'text-[#e8dea3] border-[#60734b80]'
                  : 'text-[#d4e6b5] border-[#60734b80]';
            const arrowColor =
              game === 'doors'
                ? 'text-[#d1baff]'
                : game === 'batteries'
                  ? 'text-[#ffd696]'
                  : 'text-lime';

            return (
              <button
                key={game}
                className={`group text-start grid grid-cols-[135px_1fr] md:block overflow-hidden rounded-[18px] bg-gradient-to-br from-[#222633] to-[#151821] border border-white/10 shadow-[inset_0_1px_0_#ffffff14,0_14px_32px_#00000044] hover:-translate-y-1 transition duration-200 ${hoverBorder}`}
                type="button"
                disabled={busy || connection !== 'online'}
                onClick={() => onTraining(game)}
                aria-label={`${t.training} — ${games[game].title}`}
              >
                <div className="relative h-full min-h-[145px] md:h-[165px] xl:h-[185px] overflow-hidden border-e md:border-e-0 md:border-b border-white/10">
                  <Image
                    src={previews[game]}
                    alt=""
                    fill
                    loading="eager"
                    sizes="(max-width: 767px) 135px, (max-width: 1279px) 46vw, 24vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <span className="absolute top-3 start-3.5 z-[4] font-mono text-[10px] text-white/65">
                    0{i + 1}
                  </span>
                  <span
                    className={`absolute bottom-2.5 start-3 z-[4] rounded bg-[#111a14d9] border px-2 py-1 text-[9px] ${tagColor}`}
                  >
                    {games[game].tag}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 p-4 sm:p-[18px]">
                  <div className="min-w-0">
                    <h3 className="text-[15px] lg:text-[19px] font-bold">{games[game].title}</h3>
                    <p className="mt-2 text-[11px] sm:text-xs leading-relaxed text-[#aeb2bb]">
                      {games[game].desc}
                    </p>
                    <div className="hidden sm:flex flex-wrap gap-1.5 mt-3">
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] text-[#d6dae4]">
                        <b className="font-display text-[9px] rounded bg-lime/15 px-1.5 py-0.5 text-lime">
                          A
                        </b>
                        {games[game].rules[0]}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] text-[#d6dae4]">
                        <b className="font-display text-[9px] rounded bg-purple/15 px-1.5 py-0.5 text-purple">
                          B
                        </b>
                        {games[game].rules[1]}
                      </span>
                    </div>
                  </div>
                  <span className={`grid place-items-center w-8 h-8 rounded-full border border-white/15 shrink-0 transition-transform duration-200 group-hover:scale-110 ${arrowColor}`}>
                    <Play size={15} fill="currentColor" aria-hidden="true" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="glass-panel grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_1fr] items-center gap-5 rounded-2xl my-8 sm:my-10 p-5 sm:p-6">
        <div className="flex items-center gap-3 pb-4 sm:pb-0 border-b sm:border-b-0 border-white/10">
          <span className="grid place-items-center w-10 h-10 rounded-xl bg-lime/12 border border-lime/25 text-lime shrink-0">
            <Zap size={22} />
          </span>
          <strong className="text-xs sm:text-[13px]">
            {ar ? 'من اللينك للفوضى' : 'From link to chaos'}
            <small className="block font-normal text-[10px] text-muted mt-1">
              {ar ? 'أسرع من «هنلعب إيه؟»' : 'Faster than “what should we play?”'}
            </small>
          </strong>
        </div>
        {[
          ar ? 'افتح أوضة وابعث الرابط' : 'Create a room. Send the link.',
          ar ? 'اختاروا القاعدة برجليكم' : 'Vote on the rule with your feet.',
          ar ? 'اكسب… أو اطلب ريماتش' : 'Win. Or demand a rematch.',
        ].map((text, i) => (
          <div className="flex items-center gap-3" key={i}>
            <span className="grid place-items-center w-6 h-6 rounded-full border border-white/15 font-mono text-[10px] text-muted shrink-0">
              0{i + 1}
            </span>
            <p className="text-[11px] text-[#cfd4df] leading-relaxed">{text}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
