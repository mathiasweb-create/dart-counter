import { useEffect, useRef } from 'preact/hooks';
import { label } from '../../core/darts';
import { CRICKET_NUMBERS, deadNumbers } from '../../core/modes/cricket';
import { outRule, suggestion } from '../../core/modes/x01';
import type { Ctx, Dart, Mode } from '../../core/types';
import { nameOf } from '../../data/store';

export function wins(ctx: Ctx, i: number): string {
  const parts = [];
  if (Number(ctx.cfg.sets ?? 1) > 1) parts.push(`Sätze ${ctx.sets[i]}`);
  if (Number(ctx.cfg.legs ?? 1) > 1) parts.push(`Legs ${ctx.legs[i]}`);
  return parts.join(' · ');
}

/** Kennzahl unter dem Namen; vor dem ersten Dart gibt es noch keine. */
const info = (ctx: Ctx, mode: Mode, i: number) =>
  [wins(ctx, i), mode.view(ctx, i).sub].filter((t) => t && !t.includes('–')).join(' · ');

const Slots = ({ darts }: { darts: Dart[] }) => (
  <div class="slots" aria-label={`Darts: ${darts.map(label).join(', ') || 'keine'}`}>
    {[0, 1, 2].map((i) => <span key={i} class={`slot ${darts[i] ? 'set' : ''}`}>{darts[i] ? label(darts[i]) : ''}</span>)}
  </div>
);

interface Props { ctx: Ctx; mode: Mode; typed: string; perDart: boolean }

/** Unterste Zeile des aktiven Felds: Rückmeldung zur Eingabe, Checkout-Weg oder Rundenhinweis */
function Foot({ ctx, mode, typed }: Omit<Props, 'perDart'>) {
  const p = ctx.data[ctx.active];
  if (typed) {
    const total = Number(typed);
    const c = mode.checkTotal!(ctx, total);
    if (!c.ok) return <span class="err" role="alert" key={typed}>{c.reason}</span>;
    if (mode.id !== 'x01') return <span class="way num">Neu {p.pts !== undefined ? p.pts + total : p.score + total}</span>;
    if (c.kind === 'bust') return <span class="bust">Überworfen, Rest bleibt {p.left}</span>;
    return <span class="way num">{c.kind === 'checkout' ? 'Checkout' : `Rest ${p.left - total}`}</span>;
  }
  if (mode.id === 'x01' || (mode.id === 'training' && ctx.cfg.drill === 'checkout')) {
    const out = mode.id === 'x01' ? outRule(ctx.cfg) : 'double';
    const isIn = mode.id !== 'x01' || p.in;
    if (!isIn) return <span class="way">{ctx.cfg.in === 'double' ? 'Double In' : 'Master In'}</span>;
    const way = suggestion(p.left, 3 - ctx.darts.length, out, true);
    if (way) return <span class="way num" aria-label={`Vorschlag: ${way.map(label).join(', ')}`}>{way.map((d, i) => <span key={i}>{label(d)}</span>)}</span>;
  }
  const hint = mode.target?.(ctx)?.hint;
  return <span class="muted ellipsis">{hint}</span>;
}

export function Scoreboard({ ctx, mode, typed, perDart }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector('.p-active')?.scrollIntoView({ block: 'nearest' });
  }, [ctx.active]);
  const spec = mode.input(ctx);
  const visitWise = spec.kind === 'choices' && !!spec.choices[0]?.visit;

  return (
    <div class="board" ref={ref}>
      {ctx.game.players.map((pl, i) => {
        const v = mode.view(ctx, i);
        if (i !== ctx.active || ctx.winners) {
          const last = ctx.log.findLast((l) => l.p === i);
          return (
            <div class={`p-row ${v.out ? 'out' : ''}`} key={pl.id}>
              <div class="ellipsis">
                <div class="name ellipsis">{nameOf(pl)}</div>
                <div class="small muted ellipsis">{info(ctx, mode, i)}</div>
              </div>
              <span class="last num">{last && !v.out && (last.bust && mode.id === 'x01' ? 'Bust' : last.note ?? `zuletzt ${last.points}`)}</span>
              <span class="score num">{v.main}</span>
            </div>
          );
        }
        const goal = mode.target?.(ctx)?.label;
        return (
          <section class="p-active" key={`${pl.id}-${ctx.log.length}`} aria-label={`Am Zug: ${nameOf(pl)}`}>
            <div class="row">
              <span class="name grow ellipsis">{nameOf(pl)}</span>
              <span class="wins num">{info(ctx, mode, i)}</span>
            </div>
            <div class="mid">
              <div class="big" style={{ '--len': Math.max(3, v.main.length) }}>{v.main}</div>
              <div class="side">
                {typed ? <div class="typed" aria-hidden="true">{typed}</div> : goal ? <div class="goal" style={{ '--len': goal.length }}><span class="sr">Ziel </span>{goal}</div> : null}
              </div>
            </div>
            <div class="foot">
              <Foot ctx={ctx} mode={mode} typed={typed} />
              {perDart && !visitWise && <Slots darts={ctx.darts} />}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/* ---------- Cricket ---------- */

function Mark({ n }: { n: number }) {
  if (!n) return <span class="sr">kein Treffer</span>;
  return (
    <svg class="mark" viewBox="0 0 24 24" role="img" aria-label={n === 3 ? 'geschlossen' : `${n} Treffer`}>
      <path d="M17 7 7 17" />
      {n > 1 && <path d="M7 7l10 10" />}
      {n > 2 && <circle cx="12" cy="12" r="10.4" />}
    </svg>
  );
}

export function CricketBoard({ ctx, mode }: { ctx: Ctx; mode: Mode }) {
  const dead = deadNumbers(ctx);
  // Bei zwei Spielern steht die Zahlenspalte wie auf der Kreidetafel in der Mitte.
  const order: (number | 'n')[] = ctx.n === 2 ? [0, 'n', 1] : ['n', ...ctx.data.map((_, i) => i)];
  const cols = order.map((c) => (c === 'n' ? '56px' : 'minmax(0, 1fr)')).join(' ');
  return (
    <>
      <div class="cricket" style={{ gridTemplate: `auto repeat(7, minmax(24px, 1fr)) / ${cols}` }}>
        {order.map((c) =>
          c === 'n' ? <span key="n" class="corner" /> : (
            <div key={c} class={`head cell ${c === ctx.active ? 'on' : ''}`} aria-current={c === ctx.active ? 'true' : undefined}>
              <span class="name ellipsis">{nameOf(ctx.game.players[c])}</span>
              <span class="pts num">{ctx.data[c].pts}</span>
              <span class="small muted num ellipsis" style={{ maxWidth: '100%' }}>{info(ctx, mode, c)}</span>
            </div>
          ))}
        {CRICKET_NUMBERS.map((s) =>
          order.map((c) => (
            <div key={`${s}-${c}`} class={`cell ${c === 'n' ? 'num-cell' : c === ctx.active ? 'on' : ''} ${dead.includes(s) ? 'dead' : ''}`}>
              {c === 'n' ? (s === 25 ? 'Bull' : s) : <Mark n={ctx.data[c].marks[s]} />}
            </div>
          )))}
      </div>
      <div class="cricket-foot">
        <span class="ellipsis"><strong>{nameOf(ctx.game.players[ctx.active])}</strong> <span class="muted">· Runde {ctx.round}</span></span>
        <Slots darts={ctx.darts} />
      </div>
    </>
  );
}
