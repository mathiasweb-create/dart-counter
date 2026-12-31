import type { Mode, Mult } from '../types';
import { label } from '../darts';
import { bump, finish, finishByRank } from '../engine';
import { num, percent, plain, ratio, roundsOption } from './shared';

interface P { pts: number }
interface V { pts: number; hits: Mult[]; shanghai: boolean }

export const shanghai: Mode<P, V> = {
  id: 'shanghai',
  name: 'Shanghai',
  tagline: 'Jede Runde eine andere Zahl',
  rules:
    'In Runde 1 zählt nur die 1, in Runde 2 nur die 2 und so weiter; Doppel und Triple zählen mehrfach. Wer in einer Aufnahme Single, Doppel und Triple der Rundenzahl trifft, wirft ein Shanghai und gewinnt sofort. Sonst entscheidet die höchste Punktzahl.',
  icon: 'building',
  minPlayers: 1,
  maxPlayers: 8,
  options: [
    roundsOption(7, [7, 10, 20]),
    { key: 'instant', label: 'Shanghai gewinnt sofort', type: 'toggle', def: true },
  ],
  initPlayer: () => ({ pts: 0 }),
  begin: () => ({ pts: 0, hits: [], shanghai: false }),
  dart(ctx, d) {
    if (d.s !== ctx.round) return;
    ctx.data[ctx.active].pts += d.s * d.m;
    ctx.v.pts += d.s * d.m;
    ctx.v.hits.push(d.m);
    ctx.v.shanghai = new Set(ctx.v.hits).size === 3;
  },
  end(ctx, e) {
    const s = ctx.stats[e.p];
    e.points = ctx.v.pts;
    bump(s, 'hits', ctx.v.hits.length);
    bump(s, 'max_visit', ctx.v.pts);
    bump(s, 'max_score', ctx.data[e.p].pts);
    if (ctx.v.shanghai) {
      e.note = 'Shanghai';
      bump(s, 'shanghai', 1);
      if (ctx.cfg.instant) finish(ctx, [e.p]);
    }
  },
  roundStart(ctx) {
    if (ctx.round > num(ctx.cfg.rounds)) finishByRank(ctx, shanghai);
  },
  compare: (ctx, a, b) => ctx.data[b].pts - ctx.data[a].pts,
  view: (ctx, i) => ({ main: String(ctx.data[i].pts), sub: `Ø ${ratio(ctx.data[i].pts, ctx.log.filter((l) => l.p === i).length)}` }),
  target: (ctx) => ({ label: String(ctx.round), hint: `Runde ${ctx.round} von ${ctx.cfg.rounds}` }),
  input: (ctx) => ({
    kind: 'choices',
    choices: ([1, 2, 3] as Mult[]).map((m) => ({ label: label({ s: ctx.round, m }), sub: `+${ctx.round * m}`, dart: { s: ctx.round, m } })),
  }),
  summary: (cfg) => `${cfg.rounds} Runden${cfg.instant ? ' · Shanghai gewinnt' : ''}`,
  statRows: (s) => [
    { label: 'Beste Punktzahl', value: plain(s.max_score) },
    { label: 'Höchste Aufnahme', value: plain(s.max_visit) },
    { label: 'Trefferquote', value: percent(s.hits, s.darts) },
    { label: 'Shanghais', value: String(s.shanghai ?? 0) },
  ],
};
