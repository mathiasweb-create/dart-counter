import type { Ctx, Dart, InputSpec, Mode, Mult, Visit } from '../types';
import { fits, label, value } from '../darts';
import { bump, finishByRank } from '../engine';
import { DOUBLES, hitChoices } from './bobs27';
import { FULL_BOARD, judge } from './x01';
import { countVisit, num, percent, plain, ratio, scoreCheck, visitRows } from './shared';

interface P { score: number; points: number; left: number }
interface V { hits: number; pts: number; left: number; over: boolean; won: boolean }

const drill = (cfg: Record<string, unknown>) => String(cfg.drill);

/** Reproduzierbare Zufallszahl, damit Rückgängig und Fortsetzen dieselben Aufgaben liefern */
function random(seed: number, n: number) {
  let t = (seed + n * 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const RANGES: Record<string, [number, number]> = { low: [2, 60], mid: [61, 100], high: [101, 170] };
const IMPOSSIBLE = new Set([159, 162, 163, 165, 166, 168, 169]);

/** Alle Spieler bekommen in derselben Runde dieselbe Aufgabe. */
export function checkoutTask(cfg: Record<string, unknown>, round: number): number {
  const [lo, hi] = RANGES[String(cfg.range)] ?? [2, 170];
  const pool = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).filter((v) => !IMPOSSIBLE.has(v));
  return pool[Math.floor(random(num(cfg.seed ?? 1), round) * pool.length)];
}

const rounds = (cfg: Record<string, unknown>) => (drill(cfg) === 'doubles' ? DOUBLES.length : num(cfg.rounds));

/** Feld, auf das alle drei Darts gehen */
function fixedTarget(ctx: Ctx): Dart {
  if (drill(ctx.cfg) === 'doubles') return { s: DOUBLES[Math.min(ctx.round, 21) - 1], m: 2 };
  const s = num(ctx.cfg.number);
  const ring = num(ctx.cfg.ring);
  return { s, m: (s === 25 && ring === 3 ? 2 : ring || 1) as Mult };
}

const byDrill = (...ids: string[]) => (cfg: Record<string, unknown>) => ids.includes(drill(cfg));

export const training: Mode<P, V> = {
  id: 'training',
  name: 'Training',
  tagline: 'Doppel, Felder, Checkouts, Scoring',
  rules:
    'Vier Übungen. Doppel: je drei Darts auf D1 bis Bullseye. Feld: ein selbst gewähltes Feld über mehrere Runden. Checkout: zufällige Reste mit drei Darts ausmachen (Double Out). Scoring: so viele Punkte wie möglich pro Aufnahme.',
  icon: 'dumbbell',
  minPlayers: 1,
  maxPlayers: 4,
  options: [
    { key: 'drill', label: 'Übung', type: 'choice', def: 'doubles', choices: [{ v: 'doubles', l: 'Doppel' }, { v: 'field', l: 'Feld' }, { v: 'checkout', l: 'Checkout' }, { v: 'scoring', l: 'Scoring' }] },
    { key: 'number', label: 'Zahl', type: 'stepper', values: DOUBLES, format: (v) => (v === 25 ? 'Bull' : String(v)), def: 20, when: byDrill('field') },
    { key: 'ring', label: 'Ring', type: 'choice', def: 3, choices: [{ v: 0, l: 'Alle' }, { v: 1, l: 'Single' }, { v: 2, l: 'Doppel' }, { v: 3, l: 'Triple' }], when: byDrill('field') },
    { key: 'range', label: 'Bereich', type: 'choice', def: 'low', choices: [{ v: 'low', l: '2–60' }, { v: 'mid', l: '61–100' }, { v: 'high', l: '101–170' }, { v: 'all', l: 'Alle' }], when: byDrill('checkout') },
    { key: 'rounds', label: 'Runden', type: 'choice', def: 10, choices: [5, 10, 20, 30].map((v) => ({ v, l: String(v) })), when: byDrill('field', 'checkout', 'scoring') },
  ],
  initPlayer: () => ({ score: 0, points: 0, left: 0 }),
  begin(ctx) {
    const left = drill(ctx.cfg) === 'checkout' ? checkoutTask(ctx.cfg, ctx.round) : 0;
    ctx.data[ctx.active].left = left;
    return { hits: 0, pts: 0, left, over: false, won: false };
  },
  dart(ctx, d) {
    const v = ctx.v;
    v.pts += value(d);
    if (drill(ctx.cfg) === 'checkout') {
      const p = ctx.data[ctx.active];
      p.left -= value(d);
      const res = judge(p.left, fits(d, 'double'), 'double');
      if (res === 'on') return;
      v.won = res === 'won';
      return (v.over = true);
    }
    if (drill(ctx.cfg) !== 'scoring') {
      const t = fixedTarget(ctx);
      const anyRing = drill(ctx.cfg) === 'field' && num(ctx.cfg.ring) === 0;
      if (d.s === t.s && (anyRing || d.m === t.m)) v.hits++;
    }
  },
  total(ctx, visit: Visit) {
    ctx.v.pts = visit.total ?? 0;
  },
  end(ctx, e) {
    const p = ctx.data[e.p];
    const s = ctx.stats[e.p];
    const v = ctx.v;
    switch (drill(ctx.cfg)) {
      case 'scoring':
        e.points = v.pts;
        p.points += v.pts;
        p.score = p.points;
        countVisit(ctx, e);
        if (ctx.round === rounds(ctx.cfg)) bump(s, 'max_score', p.points);
        break;
      case 'checkout':
        p.score += v.won ? 1 : 0;
        e.points = v.won ? 1 : 0;
        e.note = `${v.left} ${v.won ? 'geschafft' : 'verfehlt'}`;
        e.bust = !v.won;
        bump(s, 'coTry', 1);
        bump(s, 'coDone', v.won ? 1 : 0);
        if (v.won) bump(s, 'max_co', v.left);
        break;
      default:
        p.score += v.hits;
        e.points = v.hits;
        e.note = `${label(fixedTarget(ctx))}: ${v.hits} Treffer`;
        bump(s, `${drill(ctx.cfg)}Hits`, v.hits);
        bump(s, `${drill(ctx.cfg)}Darts`, 3);
    }
    e.after = String(p.score);
  },
  roundStart(ctx) {
    if (ctx.round > rounds(ctx.cfg)) finishByRank(ctx, training);
  },
  compare: (ctx, a, b) => ctx.data[b].score - ctx.data[a].score,
  view(ctx, i) {
    const p = ctx.data[i];
    const s = ctx.stats[i];
    switch (drill(ctx.cfg)) {
      case 'scoring': return { main: String(p.score), sub: `Ø ${ratio(s.points, s.darts, 3)}` };
      case 'checkout':
        return !ctx.winners && i === ctx.active
          ? { main: String(Math.max(0, p.left)), sub: `${p.score} von ${s.coTry ?? 0} geschafft` }
          : { main: `${p.score}/${s.coTry ?? 0}`, sub: percent(s.coDone, s.coTry) };
      default: return { main: String(p.score), sub: percent(p.score, s.darts) };
    }
  },
  target(ctx) {
    const hint = `Runde ${ctx.round} von ${rounds(ctx.cfg)}`;
    const d = drill(ctx.cfg);
    if (d === 'scoring' || d === 'checkout') return { label: '', hint };
    return { label: label(fixedTarget(ctx)), hint };
  },
  input(ctx): InputSpec {
    switch (drill(ctx.cfg)) {
      case 'scoring': return { kind: 'score' };
      case 'checkout': return { kind: 'board', numbers: FULL_BOARD };
      default: return { kind: 'choices', choices: hitChoices(fixedTarget(ctx)) };
    }
  },
  checkTotal: (_ctx, t) => scoreCheck(t),
  summary(cfg) {
    const o = (key: string) => training.options.find((x) => x.key === key)?.choices?.find((c) => c.v === cfg[key])?.l;
    switch (drill(cfg)) {
      case 'doubles': return 'Doppel 1 bis Bullseye';
      case 'field': return `${num(cfg.ring) ? o('ring') : 'Feld'} ${cfg.number === 25 ? 'Bull' : cfg.number} · ${cfg.rounds} Runden`;
      case 'checkout': return `Checkout ${o('range')} · ${cfg.rounds} Runden`;
      default: return `Scoring · ${cfg.rounds} Runden`;
    }
  },
  statRows: (s) => [
    ...(s.doublesDarts ? [{ label: 'Doppelquote', value: percent(s.doublesHits, s.doublesDarts) }, { label: 'Doppel getroffen', value: `${s.doublesHits} / ${s.doublesDarts}` }] : []),
    ...(s.fieldDarts ? [{ label: 'Feldquote', value: percent(s.fieldHits, s.fieldDarts) }, { label: 'Feld getroffen', value: `${s.fieldHits} / ${s.fieldDarts}` }] : []),
    ...(s.coTry ? [{ label: 'Checkouts geschafft', value: `${s.coDone} / ${s.coTry}` }, { label: 'Höchster Checkout', value: plain(s.max_co) }] : []),
    ...(s.points !== undefined ? [{ label: 'Scoring-Average', value: ratio(s.points, s.visits, 1, 2) }, ...visitRows(s)] : []),
  ],
};

