import { useEffect, useMemo, useState } from 'preact/hooks';
import { ArrowDown, ArrowRight, ArrowUp, Maximize2 } from 'lucide-preact';
import {
  MIN_TREND, WINDOW, longTerm, metricsFor, rounded, scale, series, variantOf, verdict, type Metric, type MetricId, type Point,
} from '../core/development';
import { getMode } from '../core/modes';
import { fmt } from '../core/modes/shared';
import type { Game, Mode } from '../core/types';
import { LineChart } from '../ui/chart';
import { Segmented, Sheet, Switch } from '../ui/components';
import { plural } from '../ui/format';

const RANGES = [5, 10, 20, 50, 0].map((v) => ({ v, l: v ? String(v) : 'Alle' }));
const full = new Intl.DateTimeFormat('de-AT', { day: 'numeric', month: 'short', year: 'numeric' });
const short = new Intl.DateTimeFormat('de-AT', { day: 'numeric', month: 'short' });
const far = new Intl.DateTimeFormat('de-AT', { month: 'short', year: 'numeric' });
const time = new Intl.DateTimeFormat('de-AT', { hour: '2-digit', minute: '2-digit' });

const show = (v: number, m: Metric) => fmt(rounded(v, m), Number.isInteger(rounded(v, m)) && m.unit ? 0 : m.digits) + (m.unit ? ' %' : '');
const showDelta = (d: number, m: Metric) =>
  `${d > 0 ? '+' : d < 0 ? '−' : '±'}${fmt(Math.abs(d), Number.isInteger(d) ? 0 : m.digits)}${m.unit ? ' %-Punkte' : ''}`;
const WORD = { better: 'besser', worse: 'schlechter', same: 'unverändert' };

/** Pfeil zeigt die Richtung des Werts, Farbe und Wort die Bedeutung. */
function Delta({ delta, metric }: { delta: number; metric: Metric }) {
  const v = verdict(delta, metric);
  const Icon = delta > 0 ? ArrowUp : delta < 0 ? ArrowDown : ArrowRight;
  return <span class={`delta ${v}`}><Icon size={18} aria-hidden="true" />{delta !== 0 && <span class="num">{showDelta(delta, metric)}</span>} <span>{WORD[v]}</span></span>;
}

const gameName = (g: Game) => {
  const mode = getMode(g.mode);
  return g.mode === 'x01' ? `X01 ${g.config.start}` : mode.name;
};

interface View { metric: MetricId; range: number; variant: string; mean: boolean; selected: string | null }

export function Development({ games, playerId, mode, modes, onMode }: {
  /** Beendete Spiele des Spielers im gewählten Modus */
  games: Game[]; playerId: string; mode: Mode; modes: Mode[]; onMode: (id: string) => void;
}) {
  const [view, setView] = useState<View>({ metric: 'avg', range: 20, variant: '', mean: false, selected: null });
  const [open, setOpen] = useState(false);
  const set = (patch: Partial<View>) => setView((v) => ({ ...v, ...patch }));
  const props = { games, playerId, mode, view, set };
  return (
    <section class="section dev" aria-labelledby="dev-title">
      <div class="row">
        <h2 id="dev-title" class="grow">Leistungsentwicklung</h2>
        <button class="icon-btn" aria-label="Leistungsentwicklung im Vollbild" onClick={() => setOpen(true)}><Maximize2 size={20} /></button>
      </div>
      <Panel {...props} />
      {open && (
        <Sheet title="Leistungsentwicklung" full onClose={() => setOpen(false)}>
          {modes.length > 1 && (
            <div class="scroll-x" role="group" aria-label="Spielmodus">
              {modes.map((m) => <button key={m.id} class="chip" aria-pressed={m.id === mode.id} onClick={() => onMode(m.id)}>{m.name}</button>)}
            </div>
          )}
          <Panel {...props} large />
        </Sheet>
      )}
    </section>
  );
}

function Panel({ games, playerId, mode, view, set, large }: {
  games: Game[]; playerId: string; mode: Mode; view: View; set: (p: Partial<View>) => void; large?: boolean;
}) {
  const metrics = metricsFor(mode.id);
  const metric = metrics.find((m) => m.id === view.metric) ?? metrics[0];
  // Varianten mit den meisten Spielen zuerst; die erste dient als Vorgabe, wo „Alle“ nicht vergleichbar wäre.
  const variants = useMemo(() => {
    const count = new Map<string, number>();
    games.forEach((g) => count.set(variantOf(g), (count.get(variantOf(g)) ?? 0) + 1));
    return [...count].sort((a, b) => b[1] - a[1]).map(([v]) => v);
  }, [games]);
  const wanted = variants.includes(view.variant) ? view.variant : '';
  const variant = wanted || (metric.perVariant && variants.length > 1 ? variants[0] : '');
  const { points: all, missing } = useMemo(
    () => series(variant ? games.filter((g) => variantOf(g) === variant) : games, playerId, metric),
    [games, playerId, metric, variant],
  );
  const points = view.range ? all.slice(-view.range) : all;
  const found = points.findIndex((p) => p.game.id === view.selected);
  const selected = found < 0 ? points.length - 1 : found;
  const sorted = [...variants].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));

  return (
    <div class="stack dev-panel">
      <div class="dev-controls">
        <select class="field metric" aria-label="Kennzahl" value={metric.id} onChange={(e) => set({ metric: e.currentTarget.value as MetricId })}>
          {metrics.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
        {variants.length > 1 && (
          <select class="field" aria-label="Variante" value={variant} onChange={(e) => set({ variant: e.currentTarget.value })}>
            {!metric.perVariant && <option value="">{mode.id === 'x01' ? 'Alle X01' : 'Alle Varianten'}</option>}
            {sorted.map((v) => <option key={v} value={v}>{mode.id === 'x01' ? `X01 ${v}` : v}</option>)}
          </select>
        )}
        <Segmented label="Zeitraum: letzte Spiele" value={view.range} choices={RANGES} onChange={(range) => set({ range })} />
      </div>
      {points.length ? (
        <Chart points={points} all={all} metric={metric} selected={selected} view={view} set={set} large={large} />
      ) : (
        <p class="notice muted">
          {metric.id === 'wins' ? 'Die Siegquote zählt nur Spiele gegen andere.'
            : metric.id === 'checkout' ? 'Noch keine Doppelversuche erfasst. Sie zählen, wenn „Darts auf Doppel abfragen“ eingeschaltet ist oder du einzelne Darts eingibst.'
              : metric.id === 'legDarts' ? 'Noch kein gewonnenes Leg in dieser Auswahl.'
                : 'Für diese Kennzahl gibt es hier noch keine Werte.'}
        </p>
      )}
      {points.length > 0 && missing > 0 && <p class="small muted">{plural(missing, 'Spiel', 'Spiele')} {metric.missing} nicht enthalten.</p>}
      {large && points.length > 0 && <Values points={points} metric={metric} />}
    </div>
  );
}

function useHeight(large?: boolean) {
  const calc = () => (large ? Math.max(200, Math.min(520, innerHeight * 0.46)) : 200);
  const [h, setH] = useState(calc);
  useEffect(() => {
    const l = () => setH(calc());
    addEventListener('resize', l);
    return () => removeEventListener('resize', l);
  }, [large]);
  return Math.round(h);
}

function Chart({ points, all, metric, selected, view, set, large }: {
  points: Point[]; all: Point[]; metric: Metric; selected: number; view: View; set: (p: Partial<View>) => void; large?: boolean;
}) {
  const height = useHeight(large);
  const p = points[selected];
  const canMean = all.length >= WINDOW;
  const mean = view.mean && canMean ? points.map((q) => q.mean) : null;
  const axis = scale([...points.map((q) => q.value), ...(mean ?? []).filter((v) => v !== null)], metric);
  const trend = longTerm(all, metric);
  const [first, last] = [new Date(points[0].game.createdAt), new Date(points.at(-1)!.game.createdAt)];
  const axisDate = first.toDateString() === last.toDateString() ? time : first.getFullYear() === last.getFullYear() ? short : far;
  const about = (i: number) => {
    const q = points[i];
    return `${full.format(q.game.createdAt)}, ${gameName(q.game)}: ${show(q.value, metric)}${q.detail ? `, ${q.detail}` : ''}${q.delta === null ? '' : `, ${showDelta(q.delta, metric)} ${WORD[verdict(q.delta, metric)]}`}`;
  };

  return (
    <>
      <div class="card dev-card">
        <div class="readout">
          <div class="readout-value num">{show(p.value, metric)}</div>
          <div class="readout-delta">
            {p.delta === null ? <span class="small muted">Erstes Spiel</span> : (
              <><Delta delta={p.delta} metric={metric} /><span class="small muted">zum vorigen Spiel</span></>
            )}
          </div>
          <div class="small muted readout-game">{full.format(p.game.createdAt)} · {gameName(p.game)}{p.detail && ` · ${p.detail}`}</div>
        </div>
        <LineChart
          values={points.map((q) => q.value)} mean={mean} {...axis} height={height}
          format={(v) => fmt(v, 0) + (metric.unit ? ' %' : '')}
          xLabel={(i) => axisDate.format(points[i].game.createdAt)}
          describe={about} label={`${metric.label} je Spiel`} selected={selected}
          onSelect={(i) => points[i].game.id !== view.selected && set({ selected: points[i].game.id })}
        />
        {metric.note && <p class="small muted">{metric.note}</p>}
      </div>
      <div class="list">
        <div class="opt inline">
          <div>
            <div class="opt-label">Gleitender Durchschnitt</div>
            <div class="small muted">
              {!canMean ? `Ab ${WINDOW} Spielen verfügbar` : mean ? (
                <span class="mean-key">{metric.id === 'wins' ? `Siegquote der letzten ${WINDOW} Spiele` : `Mittel aus ${WINDOW} Spielen`}{p.mean !== null && <strong class="num">{show(p.mean, metric)}</strong>}</span>
              ) : `Glättet über je ${WINDOW} Spiele`}
            </div>
          </div>
          <Switch label="Gleitender Durchschnitt" value={!!mean} disabled={!canMean} onChange={(v) => set({ mean: v })} />
        </div>
        <div class="opt inline">
          <div>
            <div class="opt-label">Langfristig</div>
            <div class="small muted num">
              {trend ? `Erste ${trend.size}: ${show(trend.from, metric)}, letzte ${trend.size}: ${show(trend.to, metric)}` : `Ab ${MIN_TREND} Spielen verfügbar`}
            </div>
          </div>
          {trend && <Delta delta={trend.delta} metric={metric} />}
        </div>
      </div>
    </>
  );
}

function Values({ points, metric }: { points: Point[]; metric: Metric }) {
  return (
    <div class="table-wrap">
      <table>
        <thead><tr><th scope="col">Spiel</th><th scope="col">Wert</th><th scope="col">Änderung</th></tr></thead>
        <tbody>
          {[...points].reverse().map((p) => (
            <tr key={p.game.id}>
              <th scope="row">{full.format(p.game.createdAt)} · {gameName(p.game)}</th>
              <td>{show(p.value, metric)}</td>
              <td>{p.delta === null ? '–' : <span class={`delta ${verdict(p.delta, metric)}`}>{showDelta(p.delta, metric).replace(' %-Punkte', '')}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
