import type { Mode, Mult } from '../types';
import { NUMBERS } from '../darts';
import { bump, winLeg } from '../engine';
import { legOptions, legSummary, percent, plain } from './shared';

interface P { pos: number; darts: number }
interface V { hits: number; won: boolean }

const targets = (finish: unknown) => (finish === 'none' ? NUMBERS : [...NUMBERS, 25]);
const name = (s: number, finish: unknown) => (s === 25 ? (finish === 'bull' ? 'Bullseye' : 'Bull') : String(s));

export const clock: Mode<P, V> = {
  id: 'clock',
  name: 'Around the Clock',
  tagline: 'Von 1 bis 20 der Reihe nach',
  rules:
    'Triff die Zahlen von 1 bis 20 der Reihe nach, je nach Einstellung zum Schluss das Bull. Mit „Doppel und Triple springen“ rückst du zwei oder drei Zahlen vor; das letzte Feld muss immer selbst getroffen werden.',
  icon: 'clock',
  minPlayers: 1,
  maxPlayers: 8,
  options: [
    { key: 'hit', label: 'Trefferfeld', type: 'choice', def: 'any', choices: [{ v: 'any', l: 'Alle' }, { v: 'double', l: 'Nur Doppel' }, { v: 'triple', l: 'Nur Triple' }] },
    { key: 'jump', label: 'Doppel und Triple springen', type: 'toggle', def: false, when: (c) => c.hit === 'any' },
    { key: 'finish', label: 'Letztes Feld', type: 'choice', def: 'any25', choices: [{ v: 'none', l: '20' }, { v: 'any25', l: 'Bull' }, { v: 'bull', l: 'Bullseye' }] },
    ...legOptions,
  ],
  initPlayer: () => ({ pos: 0, darts: 0 }),
  begin: () => ({ hits: 0, won: false }),
  dart(ctx, d) {
    const p = ctx.data[ctx.active];
    const list = targets(ctx.cfg.finish);
    if (d.s !== list[p.pos]) return;
    if (d.s === 25) {
      if (ctx.cfg.finish === 'bull' && d.m !== 2) return;
    } else if ((ctx.cfg.hit === 'double' && d.m !== 2) || (ctx.cfg.hit === 'triple' && d.m !== 3)) return;
    ctx.v.hits++;
    if (p.pos === list.length - 1) {
      p.pos++;
      return (ctx.v.won = true);
    }
    const step = ctx.cfg.hit === 'any' && ctx.cfg.jump ? d.m : 1;
    p.pos = Math.min(p.pos + step, list.length - 1);
  },
  end(ctx, e) {
    const p = ctx.data[e.p];
    p.darts += e.n;
    e.points = ctx.v.hits;
    e.note = ctx.v.hits === 1 ? '1 Treffer' : `${ctx.v.hits} Treffer`;
    bump(ctx.stats[e.p], 'hits', ctx.v.hits);
    if (ctx.v.won) {
      e.after = 'Fertig';
      bump(ctx.stats[e.p], 'min_darts', p.darts);
      winLeg(ctx, e.p);
    }
  },
  compare: (ctx, a, b) => ctx.data[b].pos - ctx.data[a].pos,
  view(ctx, i) {
    const list = targets(ctx.cfg.finish);
    const { pos } = ctx.data[i];
    return { main: pos >= list.length ? 'Fertig' : name(list[pos], ctx.cfg.finish), sub: `${pos} von ${list.length}` };
  },
  input(ctx) {
    const { finish, hit, jump } = ctx.cfg;
    const list = targets(finish);
    const s = list[Math.min(ctx.data[ctx.active].pos, list.length - 1)];
    if (s === 25)
      return { kind: 'choices', choices: [{ label: name(25, finish), sub: 'Treffer', dart: { s: 25, m: finish === 'bull' ? 2 : 1 } }] };
    const mk = (m: Mult, sub: string) => ({ label: `${m === 3 ? 'T' : m === 2 ? 'D' : ''}${s}`, sub, dart: { s, m } });
    if (hit === 'any' && jump) return { kind: 'choices', choices: [mk(1, '+1'), mk(2, '+2'), mk(3, '+3')] };
    return { kind: 'choices', choices: [mk(hit === 'double' ? 2 : hit === 'triple' ? 3 : 1, 'Treffer')] };
  },
  variant: (cfg) => clock.summary({ ...cfg, legs: 1, sets: 1 }),
  summary: (cfg) => [
    cfg.hit === 'double' ? 'Nur Doppel' : cfg.hit === 'triple' ? 'Nur Triple' : cfg.jump ? 'Mit Springen' : 'Alle Felder',
    cfg.finish === 'none' ? 'bis 20' : cfg.finish === 'bull' ? 'bis Bullseye' : 'bis Bull', ...legSummary(cfg),
  ].join(' · '),
  statRows: (s) => [
    { label: 'Trefferquote', value: percent(s.hits, s.darts) },
    { label: 'Wenigste Darts', value: plain(s.min_darts) },
    { label: 'Darts', value: plain(s.darts) },
    { label: 'Legs gewonnen', value: `${s.legsWon ?? 0} / ${s.legs ?? 0}` },
  ],
};
