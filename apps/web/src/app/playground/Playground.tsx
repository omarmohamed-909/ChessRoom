'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, RotateCcw, Zap, ChevronsUp, Grid2X2 } from 'lucide-react';
import { CONFIG } from '@chaos/shared';
import { mountArena, cells } from './scene';
import s from './arena.module.css';

export default function Playground({ sky = false }: { sky?: boolean }) {
  const stage = useRef<HTMLDivElement>(null),
    game = useRef<ReturnType<typeof mountArena> | null>(null);
  const [fallen, setFallen] = useState(false),
    [rule, setRule] = useState<0 | 1>(0);
  const [count, score] = useState(sky ? CONFIG.rows * CONFIG.cols : 0),
    [time, clock] = useState(0),
    [cool, charge] = useState(0),
    [error, fail] = useState('');
  const won = !sky && count === cells.length;
  useEffect(() => {
    if (!stage.current) return;
    try {
      game.current = mountArena(
        stage.current,
        score,
        clock,
        charge,
        () => fail('تعذّر تحميل المجسمات. جرّب تحديث الصفحة.'),
        sky ? setFallen : undefined,
      );
    } catch (e) {
      console.error(e);
      fail('تعذّر تشغيل الساحة. جرّب متصفح بيدعم WebGL 2 مع تسريع الرسومات.');
    }
    return () => {
      game.current?.dispose();
      game.current = null;
    };
  }, [sky]);
  function steer(e: React.PointerEvent<HTMLDivElement>) {
    const pad = e.currentTarget;
    if (!pad.hasPointerCapture(e.pointerId) || !game.current) return;
    const box = pad.getBoundingClientRect(),
      r = box.width / 2;
    const x = e.clientX - box.left - r,
      y = e.clientY - box.top - r,
      k = Math.max(r * 0.55, Math.hypot(x, y));
    game.current.move(x / k, y / k);
    pad.style.setProperty('--x', (x / k) * 27 + 'px');
    pad.style.setProperty('--y', (y / k) * 27 + 'px');
  }
  return (
    <main className={sky ? s.lab + ' ' + s.sky : s.lab}>
      <header>
        <a href={sky ? '/playground' : '/'} aria-label="الرجوع للعبة">
          <ArrowRight />
        </a>
        <div>
          <small>{sky ? 'SKYFALL / 07' : 'CHAOS ROOM / 3D'}</small>
          <h1>{sky ? 'البلاط بيقع' : 'محطة السحاب'}</h1>
        </div>
        <div className={s.stats}>
          {sky ? <Grid2X2 size={19} /> : <Zap fill="currentColor" size={19} />}
          <b dir="ltr">{sky ? count : count + ' / ' + cells.length}</b>
          <time dir="ltr">{(time / 10).toFixed(1)}s</time>
        </div>
        <button aria-label="إعادة المحاولة" onClick={() => game.current?.reset()}>
          <RotateCcw size={20} />
        </button>
      </header>
      {sky ? (
        <nav aria-label="ترتيب سقوط البلاط">
          {([0, 1] as const).map((r) => (
            <button
              key={r}
              aria-pressed={r === rule}
              disabled={time > 0 && !fallen}
              onClick={(e) => {
                e.currentTarget.blur();
                setRule(r);
                game.current?.reset(r);
              }}
            >
              {r ? 'من النص' : 'من الأطراف'}
            </button>
          ))}
        </nav>
      ) : (
        <a className={s.link} href="/playground/tiles">
          <Grid2X2 size={16} /> جرّب البلاط بيقع
        </a>
      )}
      <div className={s.stage} ref={stage} role="img" aria-label="ساحة روبوت ثلاثية الأبعاد" />
      {error ? (
        <p role="alert">{error}</p>
      ) : won || fallen ? (
        <section role="status">
          <small>{sky ? 'SKYFALL / 07' : '100% CHARGED'}</small>
          <h2>{sky ? 'وقعت!' : 'شحنت المحطة!'}</h2>
          <p>
            {sky ? 'صمدت' : 'جمعت كل البطاريات في'} {(time / 10).toFixed(1)} ثانية
          </p>
          <button onClick={() => game.current?.reset()}>
            العب تاني <RotateCcw size={18} />
          </button>
        </section>
      ) : null}
      {!error && (
        <footer>
          <div
            className={s.pad}
            aria-label="عصاية الحركة"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              steer(e);
            }}
            onPointerMove={steer}
            onLostPointerCapture={(e) => {
              game.current?.move(0, 0);
              e.currentTarget.removeAttribute('style');
            }}
          >
            <i />
          </div>
          <div>
            <strong>
              {sky ? 'ابعد عن علامة × وعدّي الفراغ بالاندفاع' : 'اجمع البطاريات بأسرع وقت'}
            </strong>
            <p className={s.keys}>اتحرّك بالأسهم أو WASD واضغط Space للاندفاع</p>
            <p className={s.touch}>اسحب العصاية عشان تتحرك</p>
          </div>
          <button className={s.dash} disabled={cool > 0} onClick={() => game.current?.dash()}>
            <ChevronsUp />
            {cool ? (cool / 10).toFixed(1) + 's' : 'اندفاع'}
          </button>
        </footer>
      )}
    </main>
  );
}
