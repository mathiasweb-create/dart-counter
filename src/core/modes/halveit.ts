import type { Dart, InputSpec, Mode, Mult } from '../types';
import { NUMBERS, label, value } from '../darts';
import { bump, finishByRank } from '../engine';
import { num, percent, plain } from './shared';

/** Ziel: Segmentzahl, 25 (Bull) oder D/T für ein beliebiges Doppel/Triple */
type Target = number | 'D' | 'T';
interface P { pts: number }
interface V { pts: number; hits: number }

const PLANS: Record<string, Target[]> = {
  short: [20, 19, 18, 'D', 17, 'T', 25],
  classic: [15, 16, 'D', 17, 18, 'T', 19, 20, 25],
  long: [12, 13, 14, 'D', 15, 16, 17, 'T', 18, 19, 20, 25],
};
const plan = (cfg: Record<string, unknown>) => PLANS[String(cfg.plan)] ?? PLANS.classic;

const hits = (d: Dart, t: Target) => d.s > 0 && (t === 'D' ? d.m === 2 : t === 'T' ? d.m === 3 : d.s === t);
const name = (t: Target) => (t === 'D' ? 'Doppel' : t === 'T' ? 'Triple' : t === 25 ? 'Bull' : String(t));

export const halveit: Mode<P, V> = {
  id: 'halveit',
  name: 'Halve-It',
  tagline: 'Ziel verfehlt, Punkte halbiert',
  rules:
    'Jede Runde hat ein festes Ziel. Treffer auf das Ziel zählen Punkte. Wer es mit allen drei Darts verfehlt, verliert die Hälfte seiner Punkte; ungerade Stände werden aufgerundet. Nach der letzten Runde gewinnt die höchste Punktzahl.',
  icon: 'divide',
  minPlayers: 1,
  maxPlayers: 8,
  options: [
    { key: 'plan', label: 'Ziele', type: 'choice', def: 'classic', choices: [{ v: 'short', l: '7 Runden' }, { v: 'classic', l: '9 Runden' }, { v: 'long', l: '12 Runden' }] },
    { key: 'start', label: 'Startpunkte', type: 'choice', def: 40, choices: [{ v: 0, l: '0' }, { v: 40, l: '40' }] },
  ],
  initPlayer: (ctx) => ({ pts: num(ctx.cfg.start) }),
  begin: () => ({ pts: 0, hits: 0 }),
  dart(ctx, d) {
    if (!hits(d, plan(ctx.cfg)[ctx.round - 1])) return;
    ctx.v.hits++;
    ctx.v.pts += value(d);
    ctx.data[ctx.active].pts += value(d);
  },
  end(ctx, e) {
    const p = ctx.data[e.p];
    const s = ctx.stats[e.p];
    if (!ctx.v.hits) {
      const before = p.pts;
      p.pts = Math.ceil(p.pts / 2);
      e.points = p.pts - before;
      e.note = 'Halbiert';
      bump(s, 'halved', 1);
    } else e.points = ctx.v.pts;
    bump(s, 'hits', ctx.v.hits);
    bump(s, 'max_visit', ctx.v.pts);
    if (ctx.round === plan(ctx.cfg).length) bump(s, 'max_score', p.pts);
  },
  roundStart(ctx) {
    if (ctx.round > plan(ctx.cfg).length) finishByRank(ctx, halveit);
  },
  compare: (ctx, a, b) => ctx.data[b].pts - ctx.data[a].pts,
  view: (ctx, i) => {
    const last = ctx.log.findLast((l) => l.p === i);
    return { main: String(ctx.data[i].pts), sub: last?.note };
  },
  target(ctx) {
    const list = plan(ctx.cfg);
    const next = list[ctx.round];
    return { label: name(list[ctx.round - 1]), hint: `Runde ${ctx.round}/${list.length}${next ? ` · danach ${name(next)}` : ''}` };
  },
  input(ctx): InputSpec {
    const t = plan(ctx.cfg)[ctx.round - 1] ?? 25;
    if (t === 'D') return { kind: 'board', numbers: [...NUMBERS, 25], mults: [2] };
    if (t === 'T') return { kind: 'board', numbers: NUMBERS, mults: [3] };
    const mults: Mult[] = t === 25 ? [1, 2] : [1, 2, 3];
    return { kind: 'choices', choices: mults.map((m) => ({ label: label({ s: t, m }), sub: `+${t * m}`, dart: { s: t, m } })) };
  },
  summary: (cfg) => `${plan(cfg).length} Runden · Start ${cfg.start}`,
  statRows: (s) => [
    { label: 'Beste Punktzahl', value: plain(s.max_score) },
    { label: 'Höchste Aufnahme', value: plain(s.max_visit) },
    { label: 'Trefferquote', value: percent(s.hits, s.darts) },
    { label: 'Halbiert', value: `${s.halved ?? 0}×` },
  ],
};
