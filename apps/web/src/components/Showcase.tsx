'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { RotateCcw, RotateCw } from 'lucide-react';
import type { StageKind, Actor, StageInput } from './studio';
import s from './Showcase.module.css';

export default function Showcase({
  kind,
  actors,
  ar,
  children,
}: {
  kind: StageKind;
  actors: Actor[];
  ar: boolean;
  children?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null),
    data = useRef<StageInput>({ actors, yaw: 0, pointer: 0, paused: false });
  data.current.actors = actors;
  const turn = kind === 'wardrobe';
  const last = useRef(0);
  useEffect(() => {
    const mount = host.current!;
    const controller = new AbortController();
    function fail() {
      controller.abort();
      mount.dataset.failed = 'true';
    }
    import('./studio')
      .then(({ mountStudio }) => {
        if (!controller.signal.aborted)
          return mountStudio(
            mount,
            kind,
            () => {
              data.current.paused = !turn && !!document.querySelector('dialog[open]');
              return data.current;
            },
            controller.signal,
            fail,
          );
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          console.warn('3D preview unavailable', e);
          fail();
        }
      });
    return () => controller.abort();
  }, [kind, turn]);
  return (
    <div className={s.stage + ' ' + s[kind]} dir="ltr" data-stage={kind}>
      <div
        ref={host}
        className={s.viewport}
        aria-hidden="true"
        onPointerDown={(e) => {
          if (turn) {
            last.current = e.clientX;
            e.currentTarget.setPointerCapture(e.pointerId);
          }
        }}
        onPointerMove={(e) => {
          if (turn && e.currentTarget.hasPointerCapture(e.pointerId)) {
            data.current.yaw += (e.clientX - last.current) * 0.018;
            last.current = e.clientX;
          } else if (!turn && e.pointerType === 'mouse') {
            const box = e.currentTarget.getBoundingClientRect();
            data.current.pointer = ((e.clientX - box.left) / box.width) * 2 - 1;
          }
        }}
        onPointerLeave={() => (data.current.pointer = 0)}
      />
      <div className={s.fallback}>{children}</div>
      {turn && (
        <div className={s.turn}>
          <button
            type="button"
            aria-label={ar ? 'لف لليسار' : 'Rotate left'}
            onClick={() => (data.current.yaw -= Math.PI / 3)}
          >
            <RotateCcw size={17} />
          </button>
          <button
            type="button"
            aria-label={ar ? 'لف لليمين' : 'Rotate right'}
            onClick={() => (data.current.yaw += Math.PI / 3)}
          >
            <RotateCw size={17} />
          </button>
        </div>
      )}
    </div>
  );
}
