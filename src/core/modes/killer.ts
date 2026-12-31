import type { Ctx, Mode } from '../types';
import { label } from '../darts';
import { bump, finish } from '../engine';
import { num, plain } from './shared';

interface P { number: number; lives: number; killer: boolean; outAt: number }
interface V { note: string[] }

const alive = (ctx: Ctx<P, V>) => ctx.data.flatMap((p, i) => (p.lives > 0 ? [i] : []));

/** Zufällige, eindeutige Zahlen für alle Spieler */
export function drawNumbers(n: number, keep: number[] = []): number[] {
  const res = keep.slice(0, n);
  while (res.length < n) {
    const c = 1 + Math.floor(Math.random() * 20);
    if (!res.includes(c)) res.push(c);
  }
  return res;
}

export const killer: Mode<P, V> = {
  id: 'killer',
  name: 'Killer',
  tagline: 'Eigene Zahl treffen, dann jagen',
  rules:
    'Jeder Spieler hat eine eigene Zahl. Triff zuerst dein eigenes Doppel, um Killer zu werden. Als Killer nimmst du mit jedem Treffer auf das Doppel eines Gegners ein Leben. Triffst du als Killer dein eigenes Doppel, verlierst du selbst eines. Wer zuletzt übrig ist, gewinnt. Mit „Alle Felder“ zählen auch Single (1 Leben) und Triple (3 Leben).',
  icon: 'swords',
  minPlayers: 2,
  maxPlayers: 10,
  options: [
    { key: 'lives', label: 'Leben', type: 'choice', def: 3, choices: [3, 5, 7].map((v) => ({ v, l: String(v) })) },
    { key: 'hit', label: 'Trefferfeld', type: 'choice', def: 'double', choices: [{ v: 'double', l: 'Nur Doppel' }, { v: 'any', l: 'Alle Felder' }] },
    { key: 'self', label: 'Eigentreffer kostet Leben', type: 'toggle', def: true },
  ],
  initPlayer: (ctx, i) => ({
    number: (ctx.cfg.numbers as number[] | undefined)?.[i] ?? i + 1, lives: num(ctx.cfg.lives), killer: false, outAt: Infinity,
  }),
  begin: () => ({ note: [] }),
  dart(ctx, d) {
    if (d.s === 0 || (ctx.cfg.hit === 'double' && d.m !== 2)) return;
    const target = ctx.data.findIndex((p) => p.number === d.s && p.lives > 0);
    if (target < 0) return;
    const me = ctx.data[ctx.active];
    const own = target === ctx.active;
    if (own && !me.killer) {
      me.killer = true;
      ctx.v.note.push('Killer');
      return;
    }
    if (!me.killer || (own && !ctx.cfg.self)) return;
    const victim = ctx.data[target];
    const taken = Math.min(victim.lives, ctx.cfg.hit === 'double' ? 1 : d.m);
    victim.lives -= taken;
    ctx.v.note.push(own ? 'Eigentreffer' : `${ctx.game.players[target].name} −${taken}`);
    bump(ctx.stats[ctx.active], own ? 'own' : 'taken', taken);
    if (victim.lives === 0) {
      victim.outAt = ctx.log.length;
      if (!own) bump(ctx.stats[ctx.active], 'kills', 1);
    }
    return own ? victim.lives === 0 || alive(ctx).length === 1 : alive(ctx).length === 1;
  },
  end(ctx, e) {
    e.note = ctx.v.note.join(', ') || 'Kein Treffer';
    e.after = `${ctx.data[e.p].lives} Leben`;
    const left = alive(ctx);
    if (left.length === 1) finish(ctx, left);
  },
  canPlay: (ctx, i) => ctx.data[i].lives > 0,
  compare: (ctx, a, b) => {
    const [x, y] = [ctx.data[a], ctx.data[b]];
    return y.lives - x.lives || (x.outAt === y.outAt ? 0 : y.outAt - x.outAt);
  },
  view(ctx, i) {
    const p = ctx.data[i];
    return p.lives
      ? { main: String(p.lives), sub: `${ctx.cfg.hit === 'double' ? 'D' : ''}${p.number}${p.killer ? ' · Killer' : ''}` }
      : { main: '0', sub: 'Ausgeschieden', out: true };
  },
  target(ctx) {
    const me = ctx.data[ctx.active];
    const own = label({ s: me.number, m: ctx.cfg.hit === 'double' ? 2 : 1 });
    return me.killer ? { label: 'Killer', hint: 'Gegner treffen' } : { label: own, hint: 'Eigenes Feld treffen' };
  },
  input(ctx) {
    const me = ctx.data[ctx.active];
    // Nur Felder anbieten, die gerade eine Wirkung haben
    const idx = me.killer ? alive(ctx).filter((i) => i !== ctx.active || ctx.cfg.self) : [ctx.active];
    if (ctx.cfg.hit === 'any') return { kind: 'board', numbers: idx.map((i) => ctx.data[i].number),
        names: Object.fromEntries(idx.map((i) => [ctx.data[i].number, i === ctx.active ? 'Eigenes Feld' : ctx.game.players[i].name])) };
    return {
      kind: 'choices',
      choices: idx.map((i) => ({
        label: `D${ctx.data[i].number}`, sub: i === ctx.active ? 'Eigenes Feld' : ctx.game.players[i].name, dart: { s: ctx.data[i].number, m: 2 },
      })),
    };
  },
  summary: (cfg) => `${cfg.lives} Leben · ${cfg.hit === 'double' ? 'Nur Doppel' : 'Alle Felder'}`,
  statRows: (s) => [
    { label: 'Leben genommen', value: String(s.taken ?? 0) },
    { label: 'Ausgeschaltet', value: String(s.kills ?? 0) },
    { label: 'Eigentreffer', value: String(s.own ?? 0) },
    { label: 'Darts', value: plain(s.darts) },
  ],
};
