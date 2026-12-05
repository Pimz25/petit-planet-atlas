// The 3D character on the stage, turnable 0–360°. The three.js code is
// loaded lazily; without WebGL the drawn SVG doll is shown instead.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Catalog } from '../lib/data';
import { t } from '../lib/i18n';
import type { Outfit } from '../lib/outfit';
import { Doll } from './Doll';

type StageModule = typeof import('../three/stage');
let mod: Promise<StageModule> | null = null;
const loadStage = () => (mod ??= import('../three/stage'));

const norm = (deg: number) => ((Math.round(deg) % 360) + 360) % 360;

export function Doll3D({ outfit, catalog }: { outfit: Outfit; catalog: Catalog }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<InstanceType<StageModule['Stage']> | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [angle, setAngle] = useState(0);
  const drag = useRef<{ x: number; start: number; id: number } | null>(null);

  useEffect(() => {
    let alive = true;
    loadStage()
      .then((m) => {
        if (!alive || !canvas.current) return;
        if (!m.webglAvailable()) throw new Error('no webgl');
        stage.current = new m.Stage(canvas.current);
        stage.current.setAngle(angle);
        return stage.current.setOutfit(outfit, catalog);
      })
      .then(() => alive && setLoading(false))
      .catch((e) => {
        console.warn('3D doll unavailable, using the drawn doll', e);
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);

  useEffect(() => {
    stage.current?.setOutfit(outfit, catalog);
  }, [outfit, catalog]);

  useEffect(() => {
    stage.current?.setAngle(angle);
  }, [angle]);

  if (failed) return <Doll outfit={outfit} catalog={catalog} />;

  const onDown = (e: PointerEvent) => {
    drag.current = { x: e.clientX, start: angle, id: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const w = (e.currentTarget as HTMLElement).clientWidth || 300;
    setAngle(norm(d.start + ((e.clientX - d.x) / w) * 360));
  };
  const onUp = () => (drag.current = null);
  const onKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 45 : 15;
    if (e.key === 'ArrowLeft') setAngle((a) => norm(a - step));
    else if (e.key === 'ArrowRight') setAngle((a) => norm(a + step));
    else if (e.key === 'Home') setAngle(0);
    else return;
    e.preventDefault();
  };

  return (
    <div class="doll3d">
      <canvas
        ref={canvas}
        class={`doll3d-canvas${loading ? ' loading' : ''}`}
        tabIndex={0}
        role="img"
        aria-label={`${t('rotateHint')} (${angle}°)`}
        title={t('rotateHint')}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
      />
      <div class="rotate-bar">
        <input
          type="range"
          min={0}
          max={359}
          step={1}
          value={angle}
          aria-label={t('rotate')}
          onInput={(e) => setAngle(Number((e.currentTarget as HTMLInputElement).value))}
        />
        <span class="rotate-deg">{angle}°</span>
        <button class="rotate-reset" onClick={() => setAngle(0)} aria-label={t('resetView')} title={t('resetView')} disabled={angle === 0}>
          <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 12a8 8 0 1 0 2.4-5.7" />
            <path d="M4 3.5v4.2h4.2" />
          </svg>
        </button>
      </div>
    </div>
  );
}

/** Small still render (saved outfits, compare); the drawn doll until it is ready. */
export function DollSnapshot({ outfit, catalog, class: cls }: { outfit: Outfit; catalog: Catalog; class?: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const key = JSON.stringify(outfit);
  useEffect(() => {
    let alive = true;
    loadStage()
      .then((m) => {
        if (!m.webglAvailable()) throw new Error('no webgl');
        return m.snapshot(outfit, catalog);
      })
      .then((url) => alive && setSrc(url))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [key, catalog]);
  if (failed || !src) return <Doll outfit={outfit} catalog={catalog} class={cls} />;
  return <img src={src} alt="" class={`${cls ?? 'doll'} doll-snap`} draggable={false} />;
}
