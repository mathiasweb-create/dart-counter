import type { Dart, Mult } from './types';

export const NUMBERS = Array.from({ length: 20 }, (_, i) => i + 1);
export const MISS: Dart = { s: 0, m: 1 };

export const value = (d: Dart) => d.s * d.m;
export const sum = (darts: Dart[]) => darts.reduce((a, d) => a + value(d), 0);

export function label(d: Dart): string {
  if (d.s === 0) return '0';
  if (d.s === 25) return d.m === 2 ? 'Bull' : '25';
  return (d.m === 3 ? 'T' : d.m === 2 ? 'D' : '') + d.s;
}

/** Alle möglichen Treffer inklusive Fehlwurf */
export const ALL: Dart[] = [
  MISS,
  ...NUMBERS.flatMap((s) => ([1, 2, 3] as Mult[]).map((m) => ({ s, m }))),
  { s: 25, m: 1 },
  { s: 25, m: 2 },
];

export type Rule = 'single' | 'double' | 'master';

/** Gilt für Anwurf (In) und Abschluss (Out) gleichermaßen. */
export const fits = (d: Dart, rule: Rule) =>
  d.s > 0 && (rule === 'single' || d.m === 2 || (rule === 'master' && d.m === 3));

const memo = new Map<string, Set<number>>();

/** Alle mit drei Darts erzielbaren Aufnahmen; bei Double/Master In zählt erst der öffnende Dart. */
export function possibleTotals(rule: Rule, fatBull = false): Set<number> {
  const key = rule + fatBull;
  let res = memo.get(key);
  if (res) return res;
  const val = (d: Dart) => (fatBull && d.s === 25 ? 50 : value(d));
  const any = [...new Set(ALL.map(val))];
  const open = [...new Set(ALL.filter((d) => fits(d, rule)).map(val))];
  res = new Set([0]);
  for (const a of open) for (const b of any) for (const c of any) res.add(a + b + c);
  memo.set(key, res);
  return res;
}
