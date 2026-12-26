'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { Asterisk, ChevronRight, Hash, Play, Plus, Swords, Zap } from 'lucide-react';
import { GAMES, type GameKind, type Skin } from '@chaos/shared';
import hero from '../../../../../art/previews/sky-run.webp';
import crew from '../../../../../art/previews/home.webp';
import { arenaCovers as previews } from './arenaCovers';
import { previewColor } from '../characters';
import Showcase from '../Showcase';
import { preferLite } from '../renderQuality';
import type { ScreenProps } from './types';
import s from './HomeScreen.module.css';

type Props = ScreenProps & {
  skin: Skin;
  busy: boolean;
  unavailable: boolean;
  onCreate: () => void;
  onJoin: () => void;
  onQuickMatch: () => void;
  onCompetition: () => void;
  onTraining: (game?: GameKind) => void;
};

function SkyRun() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    const el = host.current!;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let effects: AbortController | undefined;

    function update() {
      const { motion: preference, graphics } = document.documentElement.dataset;
      if (motion.matches || preference === 'reduced' ||
          (graphics ? graphics === 'lite' : preferLite('auto'))) {
        effects?.abort();
        effects = undefined;
      } else if (!effects) {
        const run = new AbortController();
        effects = run;
        import('../skyEffects')
          .then(({ mountSkyEffects }) => {
            if (!run.signal.aborted) mountSkyEffects(el, run.signal);
          })
          .catch(() => run.abort());
      }
    }
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-motion', 'data-graphics'],
    });
    motion.addEventListener('change', update, { signal });
    update();
    return () => {
      observer.disconnect();
      effects?.abort();
      controller.abort();
    };
  }, []);
  return (
    <div ref={host} className={s.sky} data-sky-run="" aria-hidden="true">
      <Image src={hero} alt="" preload unoptimized />
    </div>
  );
}

function Crew({ skin, ar }: { skin: Skin; ar: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '140px' },
    );
    observer.observe(host.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={host} className={s.crew} dir="ltr">
      {visible && (
        <Showcase
          kind="home"
          ar={ar}
          actors={[
            { id: 'you', color: previewColor(skin), skin },
            { id: 'dj', color: skin === 'headphones' ? 5 : 1, skin: skin === 'headphones' ? 'bunny' : 'headphones' },
            { id: 'royal', color: skin === 'crown' ? 3 : 4, skin: skin === 'crown' ? 'classic' : 'crown' },
          ]}
        >
          <Image src={crew} alt="" unoptimized className="size-full object-cover" />
        </Showcase>
      )}
    </div>
  );
}

export default function HomeScreen({
  lang,
  t,
  games,
  busy,
  unavailable,
  onCreate,
  onJoin,
  onQuickMatch,
  onCompetition,
  onTraining,
  skin,
}: Props) {
  const ar = lang === 'ar';
  return (
    <main className={s.home} dir={ar ? 'rtl' : 'ltr'}>
      <SkyRun />
      <section className={s.hero}>
        <div className={s.copy}>
          <h1>
            {ar ? 'الفوضى أحلى' : 'Chaos is better'}
            <br />
            <span>
              {ar ? 'مع صحابك' : 'with your crew'}
              <Asterisk aria-hidden="true" strokeWidth={2.5} />
            </span>
          </h1>
          <p>
            {ar
              ? 'من ٢ لـ ٦ لاعبين، واختاروا من ١١ لعبة'
              : '2–6 friends. Eleven games to choose from.'}
          </p>
          <div className={s.actions}>
            <button className={s.quick} disabled={busy} onClick={onQuickMatch}>
              <Zap />
              {t.quickMatch}
            </button>
            <button disabled={busy} onClick={onCreate}>
              <Plus />
              {t.play}
            </button>
            <button disabled={busy} onClick={onJoin}>
              <Hash />
              {t.join}
            </button>
            <button
              className={`training-link ${s.solo}`}
              onClick={() => onTraining()}
              disabled={busy || unavailable}
            >
              <ChevronRight />
              {t.training}
            </button>
          </div>
        </div>
      </section>
      <section className={s.games} aria-labelledby="game-heading">
        <div className={s.gameHeader}>
          <h2 id="game-heading">
            <span>{GAMES.length.toLocaleString(ar ? 'ar-EG' : 'en')}</span>
            {ar ? ' لعبة للتجربة' : ' games to try'}
          </h2>
          <button onClick={onCompetition}>
            <Swords size={18} />{ar ? 'المنافسة' : 'Competition'}
          </button>
        </div>
        <div className={s.covers}>
          {GAMES.map((game) => (
            <button
              key={game}
              type="button"
              className={s.card}
              aria-label={`${t.training} — ${games[game].title}`}
              disabled={busy || unavailable}
              onClick={() => onTraining(game)}
            >
              <span className={s.cover}>
                <Image src={previews[game]} alt="" unoptimized />
              </span>
              <span className={s.info}>
                <strong>
                  {games[game].title}
                  <Play size={19} fill="currentColor" />
                </strong>
                <span>{games[game].desc}</span>
              </span>
            </button>
          ))}
        </div>
      </section>
      <section className={s.guide}>
        <div>
          <h2>{ar ? 'من اللينك للفوضى' : 'From link to chaos'}</h2>
          <ol>
            <li>{ar ? 'افتح أوضة وابعت اللينك لصحابك.' : 'Create a room and send the link.'}</li>
            <li>{ar ? 'صوّتوا برجليكم على قانون كل جولة.' : 'Vote on the rules with your feet.'}</li>
            <li>
              {ar
                ? 'اجمع أكبر عدد من النقط عشان تتوّج.'
                : 'Score the most points to take the crown.'}
            </li>
          </ol>
        </div>
        <Crew skin={skin} ar={ar} />
      </section>
    </main>
  );
}
