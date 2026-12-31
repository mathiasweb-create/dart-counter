import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ArrowLeft, Delete } from 'lucide-preact';
import { maxAttempts, minCheckoutDarts } from '../../core/checkout';
import { label } from '../../core/darts';
import { outRule } from '../../core/modes/x01';
import type { Ctx, Dart, InputSpec, Mode, Mult, PadChoice, Visit } from '../../core/types';
import { Segmented } from '../../ui/components';

const blocked = (e: KeyboardEvent) =>
  e.metaKey || e.ctrlKey || e.altKey || !!document.querySelector('dialog[open]') || (e.target as HTMLElement).matches?.('input, select, textarea');

/** Tastatureingabe am Desktop; Enter auf einer fokussierten Taste bleibt deren eigener Klick. */
function useKeys(handler: (key: string) => boolean | void) {
  const ref = useRef(handler);
  ref.current = handler;
  // Layout-Effekt: Beim Wechsel der Aufnahme darf kein schneller Tastendruck verloren gehen
  useLayoutEffect(() => {
    const l = (e: KeyboardEvent) => {
      if (blocked(e) || e.repeat) return;
      if (e.key === 'Enter' && document.activeElement?.matches('button:focus-visible, a:focus-visible')) return;
      if (ref.current(e.key)) e.preventDefault();
    };
    addEventListener('keydown', l);
    return () => removeEventListener('keydown', l);
  }, []);
}

/* ---------- Gesamte Aufnahme ---------- */

type Pending = { step: 'darts' | 'doubles'; total: number; bust?: boolean; n: number; counts: number[] };

export function ScorePad({ ctx, mode, typed, setTyped, askDoubles, onVisit }: {
  ctx: Ctx; mode: Mode; typed: string; setTyped: (v: string) => void; askDoubles: boolean;
  onVisit: (v: Omit<Visit, 'p'>) => void;
}) {
  const [ask, setAsk] = useState<Pending | null>(null);
  const isX01 = mode.id === 'x01';
  const out = outRule(ctx.cfg);
  const left: number = isX01 ? ctx.data[ctx.active].left : Infinity;
  const isIn = !isX01 || ctx.data[ctx.active].in;
  const wantsDoubles = isX01 && askDoubles && out !== 'single' && isIn;
  const min = isX01 && isIn ? minCheckoutDarts(left, out) : 0;

  const doubles = (total: number, n: number, max: number, from: number, bust?: boolean) => {
    if (max > from && wantsDoubles)
      setAsk({ step: 'doubles', total, n, bust, counts: Array.from({ length: max - from + 1 }, (_, i) => from + i) });
    else onVisit({ total, n, bust, dbl: max === from ? from : undefined });
  };

  const submit = (total: number, forceBust = false) => {
    if (forceBust) return doubles(0, 3, isIn ? maxAttempts(left, 0, true, out) : 0, 0, true);
    const check = mode.checkTotal!(ctx, total);
    if (!check.ok) return setTyped(String(total));
    if (check.kind === 'checkout') {
      if (min === 3) return onVisit({ total, n: 3, dbl: 1 });
      return setAsk({ step: 'darts', total, n: 3, counts: [1, 2, 3].filter((n) => n >= min) });
    }
    doubles(total, 3, isX01 && isIn ? maxAttempts(left, total, check.kind === 'bust', out) : 0, 0);
  };

  const pick = (v: number) => {
    if (!ask) return;
    if (ask.step === 'darts') {
      setAsk(null);
      doubles(ask.total, v, v - min + 1, 1);
    } else onVisit({ total: ask.total, n: ask.n, bust: ask.bust, dbl: v });
  };

  const digit = (d: string) => {
    const next = typed === '0' ? d : typed + d;
    if (next.length <= 3) setTyped(next);
  };
  const enter = () => typed && submit(Number(typed));

  useKeys((key) => {
    if (ask) {
      if (key === 'Escape') setAsk(null);
      else if (ask.counts.includes(Number(key)) && /^\d$/.test(key)) pick(Number(key));
      return true;
    }
    if (/^\d$/.test(key)) digit(key);
    else if (key === 'Backspace') setTyped(typed.slice(0, -1));
    else if (key === 'Enter') enter();
    else return false;
    return true;
  });

  if (ask)
    return (
      <div class="ask" role="group" aria-label="Rückfrage">
        <div class="ask-head">
          <button class="icon-btn" aria-label="Zurück zur Eingabe" onClick={() => setAsk(null)}><ArrowLeft /></button>
          {ask.step === 'darts' ? 'Checkout mit wie vielen Darts?' : 'Wie viele Darts auf Doppel?'}
        </div>
        <div class="ask-keys">
          {ask.counts.map((c) => <button key={c} class="key big" onClick={() => pick(c)}>{c}</button>)}
        </div>
      </div>
    );

  const check = typed ? mode.checkTotal!(ctx, Number(typed)) : null;
  const bust = check?.ok && check.kind === 'bust';
  // In Checkout-Nähe werden 100 und 180 durch Checkout und Bust ersetzt.
  const quick = (v: number) => (
    <button key={v} class="key quick" disabled={v > left || !!typed || !mode.checkTotal!(ctx, v).ok} onClick={() => submit(v)}>{v}</button>
  );
  const top = min ? <button class="key quick" disabled={!!typed} onClick={() => submit(left)}>Check</button> : quick(100);
  const third = left <= 181 ? <button class="key quick" disabled={!!typed} onClick={() => submit(0, true)}>Bust</button> : quick(180);
  const n = (d: number) => <button key={d} class="key" onClick={() => digit(String(d))}>{d}</button>;

  return (
    <div class="pad score-pad">
      {quick(26)}{n(1)}{n(2)}{n(3)}{top}
      {quick(41)}{n(4)}{n(5)}{n(6)}{quick(140)}
      {quick(45)}{n(7)}{n(8)}{n(9)}{third}
      {quick(60)}
      <button class="key" aria-label="Ziffer löschen" disabled={!typed} onClick={() => setTyped(typed.slice(0, -1))}><Delete /></button>
      {n(0)}
      <button class={`key ok ${bust ? 'isbust' : ''}`} style={{ gridColumn: 'span 2' }} disabled={!check?.ok} onClick={enter}>
        {bust ? 'Bust' : check?.ok && check.kind === 'checkout' ? 'Checkout' : 'OK'}
      </button>
    </div>
  );
}

/* ---------- Einzelne Darts ---------- */

const RINGS: { v: Mult; l: string }[] = [{ v: 1, l: 'Single' }, { v: 2, l: 'Double' }, { v: 3, l: 'Triple' }];

export function BoardPad({ spec, onDart }: { spec: Extract<InputSpec, { kind: 'board' }>; onDart: (d: Dart) => void }) {
  const [ring, setRing] = useState<Mult>(1);
  const [buffer, setBuffer] = useState('');
  const m = spec.mults?.length === 1 ? spec.mults[0] : ring;
  const nums = spec.numbers.filter((s) => s !== 25);
  const bull = spec.numbers.includes(25);
  const cols = nums.length > 10 ? 5 : 3;

  const hit = (s: number, mult: Mult = m) => {
    onDart({ s, m: mult });
    setRing(1);
    setBuffer('');
  };

  useKeys((key) => {
    const k = key.toLowerCase();
    if (!spec.mults && 'sdt'.includes(k) && k.length === 1) setRing((' sdt'.indexOf(k)) as Mult);
    else if (/^\d$/.test(key)) setBuffer((buffer + key).slice(-2));
    else if (key === 'Enter' && buffer) {
      const s = Number(buffer);
      if (s === 0) hit(0, 1);
      else if (spec.numbers.includes(s) && !(s === 25 && m === 3)) hit(s);
      else setBuffer('');
    } else return false;
    return true;
  });

  const missSpan = bull ? (cols === 5 ? 2 : 1) : cols - (nums.length % cols);
  return (
    <div class="pad board-pad" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {!spec.mults && <Segmented label="Ring" value={ring} choices={RINGS} onChange={setRing} />}
      {nums.map((s) => (
        <button key={s} class={`key ${spec.dead?.includes(s) ? 'dead' : ''}`} onClick={() => hit(s)}>
          {label({ s, m })}
          {spec.names?.[s] && <small>{spec.names[s]}</small>}
        </button>
      ))}
      {bull && (
        <>
          <button class={`key ${spec.dead?.includes(25) ? 'dead' : ''}`} disabled={m === 3 || spec.mults?.[0] === 2} onClick={() => hit(25, 1)}>25</button>
          <button class={`key ${spec.dead?.includes(25) ? 'dead' : ''}`} style={{ gridColumn: cols === 5 ? 'span 2' : undefined }} disabled={m === 3} onClick={() => hit(25, 2)}>Bull</button>
        </>
      )}
      <button class="key" style={{ gridColumn: `span ${missSpan}` }} onClick={() => hit(0, 1)}>
        <span style={{ fontSize: '1.125rem' }}>Daneben</span>
      </button>
    </div>
  );
}

/* ---------- Feste Ziele ---------- */

export function ChoicePad({ choices, onDart, onVisit }: {
  choices: PadChoice[]; onDart: (d: Dart) => void; onVisit: (v: Omit<Visit, 'p'>) => void;
}) {
  const visits = !!choices[0]?.visit;
  const choose = (c: PadChoice) => (c.visit ? onVisit({ darts: c.visit, whole: true }) : onDart(c.dart!));
  useKeys((key) => {
    if (!/^\d$/.test(key)) return false;
    const k = Number(key);
    if (visits) choices[k] && choose(choices[k]);
    else if (k === 0) onDart({ s: 0, m: 1 });
    else choices[k - 1] && choose(choices[k - 1]);
    return true;
  });
  const total = choices.length + (visits ? 0 : 1);
  const cols = total <= 4 ? 2 : 3;
  return (
    <div class="pad board-pad" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {choices.map((c) => (
        <button key={c.label} class="key big" onClick={() => choose(c)}>
          {c.label}
          {c.sub && <small>{c.sub}</small>}
        </button>
      ))}
      {!visits && (
        <button class="key" style={{ gridColumn: `span ${cols - (choices.length % cols)}` }} onClick={() => onDart({ s: 0, m: 1 })}>
          <span style={{ fontSize: '1.25rem' }}>Daneben</span>
        </button>
      )}
    </div>
  );
}
