import { ALL, fits, label, value, type Rule } from './darts';
import type { Dart } from './types';

/**
 * Checkout-Wege. Bewertet werden Trefferwahrscheinlichkeit der Stelldarts und
 * Güte des Abschlussfelds (D20, D16 … lassen sich nach Fehlwürfen halbieren).
 */
const FINISH: Record<string, number> = {
  D20: 0, D16: 0.1, D8: 0.4, D12: 0.5, D10: 0.5, D18: 0.5, D4: 0.8, D14: 0.9, D6: 0.9, D2: 1.2, Bull: 4.5,
};
const PER_DART = 2;

function finishCost(d: Dart): number {
  if (d.m === 1) return d.s === 25 ? 1 : 0;
  if (d.m === 3) return 1.5 + (20 - d.s) * 0.1;
  return FINISH[label(d)] ?? 1.4 + (20 - d.s) * 0.02;
}

function setupCost(d: Dart): number {
  if (d.s === 25) return d.m === 2 ? 3.6 : 1.4;
  if (d.m === 1) return 0.5 + (20 - d.s) * 0.02;
  if (d.m === 3) return 1 + (20 - d.s) * 0.22;
  return 3.4 + (20 - d.s) * 0.05;
}

type Route = { darts: Dart[]; cost: number };
const memo = new Map<string, Route | null>();
const HITS = ALL.filter((d) => d.s > 0);

function best(left: number, n: number, out: Rule): Route | null {
  if (left < 1 || left > n * 60 || n < 1) return null;
  const key = `${left}/${n}/${out}`;
  const cached = memo.get(key);
  if (cached !== undefined) return cached;
  let res: Route | null = null;
  for (const d of HITS) {
    const v = value(d);
    if (v === left && fits(d, out)) {
      const cost = finishCost(d);
      if (!res || cost < res.cost) res = { darts: [d], cost };
    } else if (v < left && n > 1) {
      const rest = best(left - v, n - 1, out);
      if (!rest) continue;
      const cost = setupCost(d) + PER_DART + rest.cost;
      if (!res || cost < res.cost - 1e-9) res = { darts: [d, ...rest.darts], cost };
    }
  }
  memo.set(key, res);
  return res;
}

/** Empfohlener Weg; Stelldarts in absteigender Reihenfolge, wie man sie wirft */
export function checkoutRoute(left: number, darts: number, out: Rule): Dart[] | null {
  const route = best(left, darts, out)?.darts;
  if (!route) return null;
  return [...route.slice(0, -1).sort((a, b) => value(b) - value(a)), route.at(-1)!];
}

/** Geringste Dartzahl für den Checkout, 0 = nicht möglich */
export function minCheckoutDarts(left: number, out: Rule): number {
  for (let n = 1; n <= 3; n++) if (best(left, n, out)) return n;
  return 0;
}

export const oneDartFinish = (left: number, out: Rule) => minCheckoutDarts(left, out) === 1;

/**
 * Zählt ein Dart als Checkout-Versuch? Bei Rest 50 wird oft nur gestellt: Dort zählt ein Bull-Treffer
 * oder der letzte Dart, sofern er nicht über 10 oder 18 ein Doppel stellt.
 */
export function isAttempt(left: number, scored: number, last: boolean, out: Rule): boolean {
  if (!oneDartFinish(left, out)) return false;
  if (left !== 50 || out === 'single') return true;
  return scored === 25 || scored === 50 || (last && scored !== 10 && scored !== 18);
}

const VALUES = [...new Set(ALL.map(value))];
const attemptMemo = new Map<string, number>();

/** Höchstzahl an Darts auf ein Abschlussfeld, die mit Rest und Aufnahme vereinbar ist (ohne Checkout). */
export function maxAttempts(left: number, total: number, bust: boolean, out: Rule): number {
  if (left > 170) return 0;
  const key = `${left}/${total}/${bust}/${out}`;
  const cached = attemptMemo.get(key);
  if (cached !== undefined) return cached;
  let max = 0;
  const walk = (thrown: number, scored: number, att: number) => {
    if (thrown === 3) {
      if (bust || scored === total) max = Math.max(max, att);
      return;
    }
    for (const v of VALUES) {
      const s = scored + v;
      const a = att + (isAttempt(left - scored, v, thrown === 2, out) ? 1 : 0);
      if (bust ? s < left - 1 : s <= total) walk(thrown + 1, s, a);
    }
  };
  walk(0, 0, 0);
  attemptMemo.set(key, max);
  return max;
}
