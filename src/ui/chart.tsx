import { useLayoutEffect, useRef, useState } from 'preact/hooks';

export interface LineChartProps {
  values: number[];
  /** Zweite Linie; null = kein Wert an dieser Stelle */
  mean: (number | null)[] | null;
  min: number;
  max: number;
  ticks: number[];
  format: (v: number) => string;
  xLabel: (i: number) => string;
  /** Sprachausgabe zum gewählten Punkt */
  describe: (i: number) => string;
  label: string;
  selected: number;
  onSelect: (i: number) => void;
  height: number;
}

const DURATION = 240;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad = { top: 12, right: 14, bottom: 26 };

/** Gleitet vom zuletzt gezeigten Verlauf zum neuen, auch wenn sich die Zahl der Punkte ändert (Höhe 0 bis 1). */
function useMorph(target: number[]): number[] {
  const shown = useRef(target);
  const [, tick] = useState(0);
  const key = target.map((v) => v.toFixed(4)).join();
  const last = useRef(key);
  // Schon beim ersten Bild nach dem Wechsel vom alten Verlauf ausgehen
  const from = useRef(target);
  if (last.current !== key) {
    const old = shown.current;
    from.current = target.map((_, i) => {
      const x = target.length > 1 ? (i / (target.length - 1)) * (old.length - 1) : old.length - 1;
      const k = Math.floor(x);
      return old[k] + ((old[k + 1] ?? old[k]) - old[k]) * (x - k);
    });
    shown.current = still() ? target : from.current;
    last.current = key;
  }
  // Vor dem nächsten Bild umschalten, sonst schreibt der alte Ablauf noch eine falsche Punktzahl
  useLayoutEffect(() => {
    if (still()) return;
    const start = performance.now();
    const origin = from.current;
    let raf = requestAnimationFrame(function step(now) {
      const t = Math.max(0, Math.min(1, (now - start) / DURATION));
      const e = 1 - (1 - t) ** 3;
      shown.current = target.map((v, i) => origin[i] + (v - origin[i]) * e);
      tick((n) => n + 1);
      if (t < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [key]);
  return shown.current;
}

/** Liniendiagramm mit einem wählbaren Punkt. Zeiger, Finger und Pfeiltasten wählen den nächstgelegenen Punkt. */
export function LineChart(p: LineChartProps) {
  const ref = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = p.values.length;
  const left = 10 + 7.5 * Math.max(...p.ticks.map((t) => p.format(t).length));
  const plotW = Math.max(0, width - left - pad.right);
  const plotH = p.height - pad.top - pad.bottom;
  const x = (i: number) => left + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2);
  const yn = (h: number) => pad.top + (1 - h) * plotH;
  const norm = (v: number) => (v - p.min) / (p.max - p.min);
  const heights = useMorph(p.values.map(norm));

  const path = heights.map((h, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${yn(h).toFixed(1)}`).join('');
  const meanPath = p.mean?.map((v, i) => (v === null ? '' : `${p.mean![i - 1] == null ? 'M' : 'L'}${x(i).toFixed(1)} ${yn(norm(v)).toFixed(1)}`)).join('');

  const nearest = (e: PointerEvent) => {
    const at = e.clientX - ref.current!.getBoundingClientRect().left;
    const i = n > 1 ? Math.round(((at - left) / plotW) * (n - 1)) : 0;
    p.onSelect(Math.max(0, Math.min(n - 1, i)));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const to = { ArrowLeft: p.selected - 1, ArrowRight: p.selected + 1, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    p.onSelect(Math.max(0, Math.min(n - 1, to)));
  };

  // Datumsangaben nur dort, wo sie Platz haben und sich unterscheiden
  const slots = Math.max(2, Math.min(n, Math.floor(plotW / 96)));
  const marks = n === 1 ? [0] : [...new Set(Array.from({ length: slots }, (_, k) => Math.round((k / (slots - 1)) * (n - 1))))];
  const labels = marks.map((i) => ({ i, text: p.xLabel(i) })).filter((l, k, a) => !k || l.text !== a[k - 1].text);
  const dots = n > 1 && plotW / (n - 1) >= 14;
  const sel = p.selected;

  return (
    <svg
      ref={ref} class="chart" height={p.height} role="slider" tabindex={0} aria-label={p.label}
      aria-valuemin={1} aria-valuemax={n} aria-valuenow={sel + 1} aria-valuetext={p.describe(sel)}
      onKeyDown={onKeyDown}
      onPointerDown={nearest}
      onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && nearest(e)}
    >
      {width > 0 && (
        <>
          {p.ticks.map((t) => (
            <g key={t}>
              <line class="grid" x1={left} x2={width - pad.right} y1={yn(norm(t))} y2={yn(norm(t))} />
              <text x={left - 8} y={yn(norm(t))} dy="0.35em" text-anchor="end">{p.format(t)}</text>
            </g>
          ))}
          {labels.map((l) => (
            <text key={l.i} x={x(l.i)} y={p.height - 6} text-anchor={n === 1 ? 'middle' : l.i === 0 ? 'start' : l.i === n - 1 ? 'end' : 'middle'}>{l.text}</text>
          ))}
          <line class="cross" x1={x(sel)} x2={x(sel)} y1={pad.top} y2={pad.top + plotH} />
          <path class={n > 1 && plotW / n < 3 ? 'line dense' : 'line'} d={path} />
          {meanPath && <path class="mean" d={meanPath} />}
          {dots && heights.map((h, i) => i !== sel && <circle key={i} class="dot" cx={x(i)} cy={yn(h)} r="4" />)}
          <circle class="dot on" cx={x(sel)} cy={yn(heights[sel])} r="6" />
        </>
      )}
    </svg>
  );
}
