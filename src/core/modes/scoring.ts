import type { Ctx, Dart, LogEntry, Mode, Visit } from '../types';
import { value } from '../darts';
import { bump, finish, finishByRank } from '../engine';
import { countVisit, num, plain, ratio, roundsOption, scoreCheck, visitRows } from './shared';

interface P { pts: number; playoff: number; tied: boolean }
interface V { pts: number }

const fat = (ctx: Ctx) => ctx.cfg.bull === 50;
const points = (ctx: Ctx, d: Dart) => (fat(ctx) && d.s === 25 ? 50 : value(d));

const base = {
  minPlayers: 1,
  maxPlayers: 8,
  initPlayer: (): P => ({ pts: 0, playoff: 0, tied: false }),
  begin: (): V => ({ pts: 0 }),
  dart(ctx: Ctx<P, V>, d: Dart) {
    ctx.v.pts += points(ctx, d);
  },
  total(ctx: Ctx<P, V>, v: Visit) {
    ctx.v.pts = v.total ?? 0;
  },
  input: () => ({ kind: 'score' as const }),
  checkTotal: (ctx: Ctx<P, V>, t: number) => scoreCheck(t, 'single', fat(ctx)),
  statRows: (s: Record<string, number>) => [
    { label: 'Beste Punktzahl', value: plain(s.max_score) },
    { label: '3-Dart-Average', value: ratio(s.points, s.darts, 3, 2) },
    ...visitRows(s),
  ],
};

const isPlayoff = (ctx: Ctx) => ctx.round > num(ctx.cfg.rounds);

function endVisit(ctx: Ctx<P, V>, e: LogEntry) {
  e.points = ctx.v.pts;
  const p = ctx.data[e.p];
  if (isPlayoff(ctx)) {
    p.playoff += ctx.v.pts;
    e.note = 'Stechen';
  } else p.pts += ctx.v.pts;
  e.after = String(p.pts);
  countVisit(ctx, e);
  if (ctx.round === num(ctx.cfg.rounds)) bump(ctx.stats[e.p], 'max_score', p.pts);
}

export const highscore: Mode<P, V> = {
  ...base,
  id: 'highscore',
  name: 'High Score',
  tagline: 'Meiste Punkte, Stechen bei Gleichstand',
  rules:
    'Alle werfen gleich viele Aufnahmen, jeder Treffer zählt. Die höchste Gesamtpunktzahl gewinnt. Bei Gleichstand an der Spitze entscheidet ein Stechen mit je einer weiteren Aufnahme.',
  icon: 'trophy',
  options: [roundsOption(5, [3, 5, 10, 20])],
  end: endVisit,
  canPlay: (ctx, i) => !isPlayoff(ctx) || ctx.data[i].tied,
  roundStart(ctx) {
    if (!isPlayoff(ctx)) return;
    const best = ctx.data.map((_, i) => i).sort((a, b) => highscore.compare(ctx, a, b))[0];
    const tied = ctx.data.flatMap((_, i) => (highscore.compare(ctx, i, best) === 0 ? [i] : []));
    ctx.data.forEach((p, i) => (p.tied = tied.includes(i)));
    if (tied.length === 1) finish(ctx, tied);
  },
  compare: (ctx, a, b) => ctx.data[b].pts - ctx.data[a].pts || ctx.data[b].playoff - ctx.data[a].playoff,
  view: (ctx, i) => ({ main: String(ctx.data[i].pts + ownRunning(ctx, i)), sub: `Ø ${ratio(ctx.stats[i].points, ctx.stats[i].darts, 3)}` }),
  target: (ctx) => ({ label: '', hint: isPlayoff(ctx) ? 'Stechen' : `Runde ${ctx.round} von ${ctx.cfg.rounds}` }),
  summary: (cfg) => `${cfg.rounds} Runden`,
};

/** Punkte der laufenden, noch nicht abgeschlossenen Aufnahme */
const ownRunning = (ctx: Ctx<P, V>, i: number) =>
  !ctx.winners && i === ctx.active && ctx.darts.length && !isPlayoff(ctx) ? ctx.v.pts : 0;

export const countup: Mode<P, V> = {
  ...base,
  id: 'countup',
  name: 'Count-Up',
  tagline: 'Acht Runden aufwärts zählen',
  rules:
    'Der Klassiker vom Automaten: Alle Punkte werden über eine feste Rundenzahl addiert, die höchste Summe gewinnt. Mit „Bull zählt 50“ gilt das gesamte Bull als 50. Gleichstand ergibt ein Unentschieden.',
  icon: 'trending-up',
  options: [
    roundsOption(8, [5, 8, 10, 15]),
    { key: 'bull', label: 'Äußeres Bull', type: 'choice', def: 25, choices: [{ v: 25, l: 'Zählt 25' }, { v: 50, l: 'Zählt 50' }] },
  ],
  end: endVisit,
  roundStart(ctx) {
    if (isPlayoff(ctx)) finishByRank(ctx, countup);
  },
  compare: (ctx, a, b) => ctx.data[b].pts - ctx.data[a].pts,
  view: highscore.view,
  target: (ctx) => ({ label: '', hint: `Runde ${ctx.round} von ${ctx.cfg.rounds}` }),
  summary: (cfg) => `${cfg.rounds} Runden${cfg.bull === 50 ? ' · Bull 50' : ''}`,
};
