import type { Mode, Visit } from '../types';
import { NUMBERS, fits, value, type Rule } from '../darts';
import { checkoutRoute, isAttempt, maxAttempts, minCheckoutDarts } from '../checkout';
import { bump, winLeg } from '../engine';
import { countVisit, legOptions, legSummary, num, percent, plain, ratio, scoreCheck, visitRows } from './shared';

interface P { left: number; in: boolean; darts: number; visits: number; points: number }
interface V { left: number; in: boolean; bust: boolean; won: boolean; att: number | undefined }

const RULES = [{ v: 'single', l: 'Single' }, { v: 'double', l: 'Double' }, { v: 'master', l: 'Master' }];

export const inRule = (cfg: Record<string, unknown>) => cfg.in as Rule;
export const outRule = (cfg: Record<string, unknown>) => cfg.out as Rule;

/** Beurteilt einen Rest nach dem Abzug: weiter, überworfen oder gewonnen. */
export const judge = (left: number, finishing: boolean, out: Rule) =>
  left === 0 ? (finishing ? 'won' : 'bust') : left < 0 || (left === 1 && out !== 'single') ? 'bust' : 'on';

export const x01: Mode<P, V> = {
  id: 'x01',
  name: 'X01',
  tagline: '301 bis 901, exakt auf null',
  rules:
    'Jede Aufnahme wird vom Startwert abgezogen, wer zuerst genau null erreicht, gewinnt das Leg. Double Out: Der letzte Dart muss ein Doppel oder Bullseye sein, bei Master Out zählt auch ein Triple. Wer überwirft oder einen unmöglichen Rest von 1 stehen lässt, fällt auf den Stand vor der Aufnahme zurück.',
  icon: 'target',
  minPlayers: 1,
  maxPlayers: 8,
  options: [
    { key: 'start', label: 'Startwert', type: 'choice', def: 501, choices: [301, 501, 701, 901].map((v) => ({ v, l: String(v) })) },
    { key: 'in', label: 'Anwurf (In)', type: 'choice', def: 'single', choices: RULES },
    { key: 'out', label: 'Abschluss (Out)', type: 'choice', def: 'double', choices: RULES },
    ...legOptions,
  ],
  initPlayer: (ctx) => ({ left: num(ctx.cfg.start), in: ctx.cfg.in === 'single', darts: 0, visits: 0, points: 0 }),
  begin(ctx) {
    const d = ctx.data[ctx.active];
    return { left: d.left, in: d.in, bust: false, won: false, att: 0 };
  },
  dart(ctx, d) {
    const p = ctx.data[ctx.active];
    const out = outRule(ctx.cfg);
    if (!p.in) {
      if (!fits(d, inRule(ctx.cfg))) return;
      p.in = true;
    }
    if (isAttempt(p.left, value(d), ctx.darts.length === 3, out)) ctx.v.att = (ctx.v.att ?? 0) + 1;
    p.left -= value(d);
    const res = judge(p.left, fits(d, out), out);
    if (res === 'on') return;
    ctx.v[res] = true;
    return true;
  },
  total(ctx, visit: Visit) {
    const p = ctx.data[ctx.active];
    const out = outRule(ctx.cfg);
    const t = visit.total ?? 0;
    ctx.v.att = visit.dbl;
    if (visit.bust) {
      ctx.v.bust = true;
      if (visit.dbl === undefined && !maxAttempts(ctx.v.left, 0, true, out)) ctx.v.att = 0;
      return;
    }
    if (t > 0) p.in = true;
    p.left -= t;
    const res = judge(p.left, minCheckoutDarts(ctx.v.left, out) > 0, out);
    if (res !== 'on') ctx.v[res] = true;
    if (visit.dbl === undefined && !ctx.v.won && (!ctx.v.in || !maxAttempts(ctx.v.left, t, ctx.v.bust, out))) ctx.v.att = 0;
  },
  end(ctx, e) {
    const p = ctx.data[e.p];
    const s = ctx.stats[e.p];
    if (ctx.v.bust) {
      p.left = ctx.v.left;
      p.in = ctx.v.in;
      e.bust = true;
    }
    e.points = ctx.v.left - p.left;
    e.after = String(p.left);
    p.darts += e.n;
    p.visits++;
    p.points += e.points;
    countVisit(ctx, e);
    if (p.visits <= 3) {
      bump(s, 'f9Points', e.points);
      bump(s, 'f9Darts', e.n);
    }
    if (ctx.v.att !== undefined) {
      bump(s, 'coAtt', ctx.v.att);
      if (ctx.v.won) bump(s, 'coHit', 1);
    } else bump(s, 'coUnknown', 1);
    if (ctx.v.won) {
      bump(s, 'max_co', e.points);
      bump(s, `min_leg${ctx.cfg.start}`, p.darts);
      winLeg(ctx, e.p);
      if (ctx.notice) ctx.notice += ` · ${p.darts} Darts`;
    }
  },
  compare: (ctx, a, b) => ctx.data[a].left - ctx.data[b].left,
  view(ctx, i) {
    const s = ctx.stats[i];
    return { main: String(Math.max(0, ctx.data[i].left)), sub: `Ø ${ratio(s.points, s.darts, 3)}` };
  },
  input: () => ({ kind: 'score' }),
  checkTotal(ctx, total) {
    const p = ctx.data[ctx.active];
    const out = outRule(ctx.cfg);
    const c = scoreCheck(total, p.in ? 'single' : inRule(ctx.cfg));
    if (!c.ok) return c;
    const res = judge(p.left - total, minCheckoutDarts(p.left, out) > 0, out);
    return { ok: true, kind: res === 'won' ? 'checkout' : res === 'bust' ? 'bust' : 'score' };
  },
  variant: (cfg) => String(cfg.start),
  summary(cfg) {
    const cap = (r: unknown, k: string) => `${String(r)[0].toUpperCase()}${String(r).slice(1)} ${k}`;
    return [String(cfg.start), cfg.in !== 'single' && cap(cfg.in, 'In'), cap(cfg.out, 'Out'), ...legSummary(cfg)]
      .filter(Boolean).join(' · ');
  },
  statRows: (s) => [
    { label: '3-Dart-Average', value: ratio(s.points, s.darts, 3, 2) },
    { label: 'First-9-Average', value: ratio(s.f9Points, s.f9Darts, 3, 2) },
    { label: 'Checkout-Quote', value: percent(s.coHit, s.coAtt) },
    { label: 'Checkouts', value: s.coAtt ? `${s.coHit ?? 0} / ${s.coAtt}` : '–' },
    { label: 'Höchster Checkout', value: plain(s.max_co) },
    ...visitRows(s),
    { label: 'Legs gewonnen', value: `${s.legsWon ?? 0} / ${s.legs ?? 0}` },
    ...[301, 501, 701, 901].filter((v) => s[`min_leg${v}`] !== undefined)
      .map((v) => ({ label: `Bestes Leg ${v}`, value: `${s[`min_leg${v}`]} Darts` })),
  ],
};

/** Vorschlag für die verbleibenden Darts der laufenden Aufnahme */
export function suggestion(left: number, dartsLeft: number, out: Rule, isIn: boolean) {
  return isIn && left > 0 && dartsLeft > 0 ? checkoutRoute(left, dartsLeft, out) : null;
}

export const FULL_BOARD = [...NUMBERS, 25];
