import type { Ctx, LogEntry, OptionDef, StatRow, Stats, TotalCheck } from '../types';
import { possibleTotals, type Rule } from '../darts';
import { bump } from '../engine';

export const num = (v: unknown) => Number(v);

export const fmt = (v: number, digits = 1) =>
  Number.isFinite(v) ? v.toLocaleString('de-AT', { minimumFractionDigits: digits, maximumFractionDigits: digits }) : '–';

export const ratio = (a = 0, b = 0, f = 1, digits = 1) => (b ? fmt((a / b) * f, digits) : '–');
export const percent = (a = 0, b = 0) => (b ? `${Math.round((a / b) * 100)} %` : '–');
export const plain = (v?: number) => (v === undefined || !Number.isFinite(v) ? '–' : String(v));

export const legOptions: OptionDef[] = [
  { key: 'legs', label: 'Legs zum Sieg', type: 'stepper', min: 1, max: 15, def: 1 },
  { key: 'sets', label: 'Sätze zum Sieg', type: 'stepper', min: 1, max: 9, def: 1 },
];

export const legSummary = (cfg: Record<string, unknown>) => {
  const l = num(cfg.legs ?? 1);
  const s = num(cfg.sets ?? 1);
  const parts = [];
  if (s > 1) parts.push(`${s} Sätze`);
  if (l > 1) parts.push(`${l} Legs`);
  return parts;
};

export const roundsOption = (def: number, choices: number[]): OptionDef => ({
  key: 'rounds', label: 'Runden', type: 'choice', def, choices: choices.map((v) => ({ v, l: String(v) })),
});

/** Aufnahme in die Punktestatistik übernehmen (höchste Aufnahme, 60+, 100+, 140+, 180) */
export function countVisit(ctx: Ctx, e: LogEntry) {
  const s = ctx.stats[e.p];
  bump(s, 'visits', 1);
  bump(s, 'points', e.points);
  bump(s, 'max_visit', e.points);
  for (const [min, key] of [[180, 'c180'], [140, 'c140'], [100, 'c100'], [60, 'c60']] as const) {
    if (e.points >= min) {
      bump(s, key, 1);
      break;
    }
  }
}

export const visitRows = (s: Stats): StatRow[] => [
  { label: 'Höchste Aufnahme', value: plain(s.max_visit) },
  { label: '180er', value: String(s.c180 ?? 0) },
  { label: '140+', value: String(s.c140 ?? 0) },
  { label: '100+', value: String(s.c100 ?? 0) },
  { label: '60+', value: String(s.c60 ?? 0) },
];

export function scoreCheck(total: number, rule: Rule = 'single', fatBull = false): TotalCheck {
  if (total > 180) return { ok: false, reason: 'Mehr als 180 geht nicht' };
  if (!possibleTotals('single', fatBull).has(total)) return { ok: false, reason: `${total} geht nicht mit drei Darts` };
  if (!possibleTotals(rule).has(total) && !fatBull)
    return { ok: false, reason: `${total} geht nicht mit ${rule === 'double' ? 'Double' : 'Master'} In` };
  return { ok: true, kind: 'score' };
}
