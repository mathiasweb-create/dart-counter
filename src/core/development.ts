/** Leistungsentwicklung: Kennzahlen je abgeschlossenem Spiel, gleitender Durchschnitt und Trend. Ohne Oberfläche. */
import { replay } from './engine';
import { getMode } from './modes';
import type { Game, Stats } from './types';

export type MetricId = 'avg' | 'first9' | 'checkout' | 'wins' | 'high' | 'legDarts' | 's60' | 's100' | 's140' | 's180';

export interface Metric {
  id: MetricId;
  label: string;
  /** Spielmodi, in denen die Kennzahl definiert ist; ohne Angabe überall */
  modes?: string[];
  unit?: '%';
  digits: number;
  lowerIsBetter?: boolean;
  /** Erläuterung, wo die Bezeichnung allein nicht genügt */
  note?: string;
  /** Grund, falls Spiele keinen Wert haben */
  missing: string;
  /** Werte verschiedener Varianten (z. B. 301 und 501) sind nicht vergleichbar */
  perVariant?: boolean;
  /** Wert eines Spiels; null = nicht erfasst */
  value(s: Stats, game: Game, player: number): number | null;
  /** Zusatz zum Wert, z. B. „5 von 14 Aufnahmen“ */
  detail?(s: Stats, game: Game, player: number): string;
}

const SCORING = ['x01', 'highscore', 'countup', 'training'];
const div = (a: number | undefined, b: number | undefined, f = 1) => (b ? ((a ?? 0) / b) * f : null);

const BANDS = ['c60', 'c100', 'c140', 'c180'];
const atLeast = (s: Stats, key: string) => BANDS.slice(BANDS.indexOf(key)).reduce((a, k) => a + (s[k] ?? 0), 0);

const share = (id: MetricId, key: string, label: string, note?: string): Metric => ({
  id, label, note, modes: SCORING, unit: '%', digits: 1, missing: 'ohne Punktaufnahmen',
  value: (s) => div(atLeast(s, key), s.visits, 100),
  detail: (s) => `${atLeast(s, key)} von ${s.visits} Aufnahmen`,
});

export const isWin = (g: Game, player: number) => g.result!.winners.length === 1 && g.result!.winners[0] === player;

export const METRICS: Metric[] = [
  { id: 'avg', label: '3-Dart-Average', modes: SCORING, digits: 1, missing: 'ohne Punktaufnahmen', value: (s) => (s.visits ? div(s.points, s.darts, 3) : null) },
  { id: 'first9', label: 'First-9-Average', modes: ['x01'], digits: 1, missing: 'ohne Wert', value: (s) => div(s.f9Points, s.f9Darts, 3) },
  {
    id: 'checkout', label: 'Checkout-Quote', modes: ['x01'], unit: '%', digits: 1, missing: 'ohne erfasste Doppelversuche',
    value: (s) => div(s.coHit, s.coAtt, 100), detail: (s) => `${s.coHit ?? 0} von ${s.coAtt} Darts`,
  },
  {
    id: 'wins', label: 'Siegquote', unit: '%', digits: 1, note: 'Anteil der Siege bis zum jeweiligen Spiel', missing: 'ohne Gegner',
    value: (_s, g, i) => (g.players.length > 1 ? (isWin(g, i) ? 100 : 0) : null),
    detail: (_s, g, i) => (isWin(g, i) ? 'Sieg' : g.result!.winners.includes(i) ? 'Unentschieden' : 'Niederlage'),
  },
  { id: 'high', label: 'Höchste Aufnahme', modes: [...SCORING, 'shanghai', 'halveit'], digits: 0, missing: 'ohne Punktaufnahmen', value: (s) => s.max_visit ?? null },
  {
    id: 'legDarts', label: 'Ø Darts pro Leg', modes: ['x01', 'cricket', 'cutthroat', 'clock'], digits: 1, lowerIsBetter: true, perVariant: true,
    note: 'Nur gewonnene Legs, weniger ist besser', missing: 'ohne gewonnenes Leg', value: (s) => div(s.legDarts, s.legsWon),
    detail: (s) => `${s.legsWon} ${s.legsWon === 1 ? 'Leg' : 'Legs'} gewonnen`,
  },
  share('s60', 'c60', 'Aufnahmen mit 60+', 'Anteil aller Aufnahmen, höhere zählen mit'),
  share('s100', 'c100', 'Aufnahmen mit 100+', 'Anteil aller Aufnahmen, höhere zählen mit'),
  share('s140', 'c140', 'Aufnahmen mit 140+', 'Anteil aller Aufnahmen, höhere zählen mit'),
  share('s180', 'c180', 'Aufnahmen mit 180', 'Anteil aller Aufnahmen'),
];

export const metricsFor = (modeId: string) => METRICS.filter((m) => !m.modes || m.modes.includes(modeId));

/* Kennzahlen werden aus den Aufnahmen nachgerechnet, damit auch ältere Spiele alle Werte liefern. */
const cache = new WeakMap<Game, Stats[]>();
export function gameStats(game: Game, player: number): Stats {
  let stats = cache.get(game);
  if (!stats) cache.set(game, (stats = replay(game).stats));
  return stats[player];
}

export const variantOf = (g: Game) => getMode(g.mode).variant?.(g.config) ?? '';

export interface Point {
  game: Game;
  /** Dargestellter Wert */
  value: number;
  /** Einzelwert des Spiels; weicht nur bei der Siegquote (0 oder 100) vom dargestellten ab */
  raw: number;
  detail?: string;
  /** Gleitender Durchschnitt; null, solange nicht genug Spiele vorliegen */
  mean: number | null;
  /** Differenz zum vorigen Spiel mit Wert */
  delta: number | null;
}

export const WINDOW = 5;
const average = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
/** Auf die angezeigte Genauigkeit runden, damit „+0,0“ nie als Veränderung gilt */
export const rounded = (v: number, m: Metric) => Math.round(v * 10 ** m.digits) / 10 ** m.digits;

/** Alle Spiele mit Wert, ältestes zuerst. `games` ist bereits nach Modus und Variante gefiltert. */
export function series(games: Game[], playerId: string, metric: Metric): { points: Point[]; missing: number } {
  const points: Point[] = [];
  const raws: number[] = [];
  let missing = 0;
  // Beginn statt letzter Änderung: Eine spätere Korrektur verschiebt das Spiel nicht in der Zeit.
  for (const game of [...games].sort((a, b) => a.createdAt - b.createdAt)) {
    const i = game.players.findIndex((p) => p.id === playerId);
    if (i < 0 || game.status !== 'finished') continue;
    const stats = gameStats(game, i);
    const raw = metric.value(stats, game, i);
    if (raw === null || !Number.isFinite(raw)) {
      missing++;
      continue;
    }
    raws.push(raw);
    const value = metric.id === 'wins' ? average(raws) : raw;
    const prev = points.at(-1);
    points.push({
      game, value, raw, detail: metric.detail?.(stats, game, i),
      mean: raws.length >= WINDOW ? average(raws.slice(-WINDOW)) : null,
      delta: prev ? rounded(rounded(value, metric) - rounded(prev.value, metric), metric) : null,
    });
  }
  return { points, missing };
}

export type Verdict = 'better' | 'worse' | 'same';
export const verdict = (delta: number, m: Metric): Verdict =>
  delta === 0 ? 'same' : delta > 0 !== !!m.lowerIsBetter ? 'better' : 'worse';

/** Langfristig: Mittel der ersten gegen Mittel der letzten Spiele, ohne Überschneidung */
export function longTerm(points: Point[], m: Metric): { size: number; from: number; to: number; delta: number } | null {
  const size = Math.min(WINDOW, Math.floor(points.length / 2));
  if (size < MIN_TREND / 2) return null;
  const from = rounded(average(points.slice(0, size).map((p) => p.raw)), m);
  const to = rounded(average(points.slice(-size).map((p) => p.raw)), m);
  return { size, from, to, delta: rounded(to - from, m) };
}
export const MIN_TREND = 6;

/** Runde Achsenwerte, die alle Daten umschließen */
export function scale(values: number[], m: Metric, count = 4): { min: number; max: number; ticks: number[] } {
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  const minSpan = m.unit === '%' ? 10 : 4;
  if (hi - lo < minSpan) {
    const mid = (hi + lo) / 2;
    lo = mid - minSpan / 2;
    hi = mid + minSpan / 2;
  }
  lo = Math.max(0, lo);
  if (m.unit === '%') {
    hi = Math.min(100, hi);
    lo = Math.min(lo, 100 - minSpan);
    hi = Math.max(hi, minSpan);
  }
  const rough = (hi - lo) / (count - 1);
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((f) => f * pow).find((s) => s >= rough - 1e-9 && (s >= 10 || Number.isInteger(s)))!);
  const min = Math.floor(lo / step + 1e-9) * step;
  let max = Math.ceil(hi / step - 1e-9) * step;
  if (m.unit === '%') max = Math.min(100, max);
  const ticks = [];
  for (let t = min; t <= max + 1e-9; t += step) ticks.push(t);
  return { min, max, ticks };
}
