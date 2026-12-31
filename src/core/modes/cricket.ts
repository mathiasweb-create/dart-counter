import type { Ctx, Mode } from '../types';
import { bump, winLeg } from '../engine';
import { legOptions, legSummary, plain, ratio } from './shared';

export const CRICKET_NUMBERS = [20, 19, 18, 17, 16, 15, 25];

interface P { marks: Record<number, number>; pts: number }
interface V { marks: number; pts: number; won: boolean }

const closed = (p: P) => CRICKET_NUMBERS.every((n) => p.marks[n] >= 3);
const count = (p: P) => CRICKET_NUMBERS.reduce((a, n) => a + p.marks[n], 0);
/** Zahl ist tot, wenn alle Spieler sie geschlossen haben. */
export const deadNumbers = (ctx: Ctx<P, V>) => CRICKET_NUMBERS.filter((n) => ctx.data.every((p) => p.marks[n] >= 3));

function make(cut: boolean): Mode<P, V> {
  return {
    id: cut ? 'cutthroat' : 'cricket',
    name: cut ? 'Cut-Throat Cricket' : 'Cricket',
    tagline: cut ? 'Punkte gehen an die Gegner' : '15 bis 20 und Bull schließen',
    rules: cut
      ? 'Wie Cricket: 15 bis 20 und Bull mit je drei Treffern schließen. Weitere Treffer schreiben Punkte bei allen Gegnern an, die das Feld noch offen haben. Es gewinnt, wer alles geschlossen und die wenigsten Punkte hat.'
      : '15 bis 20 und Bull werden mit je drei Treffern geschlossen; Doppel zählen zwei, Triple drei. Weitere Treffer bringen Punkte, solange ein Gegner das Feld offen hat. Es gewinnt, wer alles geschlossen und mindestens so viele Punkte wie jeder Gegner hat.',
    icon: cut ? 'scissors' : 'grid',
    minPlayers: cut ? 2 : 1,
    maxPlayers: 6,
    options: [
      ...(cut ? [] : [{ key: 'points', label: 'Punkte schreiben', hint: 'Aus: Wer zuerst alles schließt, gewinnt', type: 'toggle' as const, def: true }]),
      ...legOptions,
    ],
    initPlayer: () => ({ marks: Object.fromEntries(CRICKET_NUMBERS.map((n) => [n, 0])), pts: 0 }),
    begin: () => ({ marks: 0, pts: 0, won: false }),
    dart(ctx, d) {
      const me = ctx.data[ctx.active];
      if (!(d.s in me.marks)) return;
      const need = 3 - me.marks[d.s];
      const closing = Math.min(d.m, need);
      const extra = d.m - closing;
      me.marks[d.s] += closing;
      ctx.v.marks += closing;
      const open = ctx.data.filter((p, i) => i !== ctx.active && p.marks[d.s] < 3);
      if (extra && open.length && (cut || ctx.cfg.points !== false)) {
        ctx.v.marks += extra;
        ctx.v.pts += extra * d.s * (cut ? open.length : 1);
        if (cut) open.forEach((p) => (p.pts += extra * d.s));
        else me.pts += extra * d.s;
      }
      const others = ctx.data.filter((_, i) => i !== ctx.active);
      if (closed(me) && others.every((p) => (cut ? me.pts <= p.pts : me.pts >= p.pts))) return (ctx.v.won = true);
    },
    end(ctx, e) {
      const s = ctx.stats[e.p];
      e.points = ctx.v.pts;
      e.note = ctx.v.marks === 1 ? '1 Treffer' : `${ctx.v.marks} Treffer`;
      e.after = String(ctx.data[e.p].pts);
      bump(s, 'marks', ctx.v.marks);
      bump(s, 'max_marks', ctx.v.marks);
      if (ctx.v.marks === 9) bump(s, 'nine', 1);
      if (ctx.v.marks >= 5) bump(s, 'five', 1);
      bump(s, cut ? 'given' : 'scored', ctx.v.pts);
      if (ctx.v.won) winLeg(ctx, e.p);
    },
    compare(ctx, a, b) {
      const [x, y] = [ctx.data[a], ctx.data[b]];
      return cut ? x.pts - y.pts || count(y) - count(x) : y.pts - x.pts || count(y) - count(x);
    },
    view: (ctx, i) => ({
      main: String(ctx.data[i].pts),
      sub: `${ratio(ctx.stats[i].marks, ctx.stats[i].darts, 3)} MPR`,
    }),
    input: (ctx) => ({ kind: 'board', numbers: CRICKET_NUMBERS, dead: deadNumbers(ctx) }),
    summary: (cfg) => [cut ? 'Wenigste Punkte gewinnt' : cfg.points === false ? 'Ohne Punkte' : 'Mit Punkten', ...legSummary(cfg)].join(' · '),
    statRows: (s) => [
      { label: 'Treffer pro Runde (MPR)', value: ratio(s.marks, s.darts, 3, 2) },
      { label: 'Beste Aufnahme', value: s.max_marks === undefined ? '–' : `${s.max_marks} Treffer` },
      { label: '5+ Treffer', value: String(s.five ?? 0) },
      { label: '9 Treffer', value: String(s.nine ?? 0) },
      cut
        ? { label: 'Punkte verteilt', value: plain(s.given) }
        : { label: 'Punkte erzielt', value: plain(s.scored) },
      { label: 'Darts', value: plain(s.darts) },
      { label: 'Legs gewonnen', value: `${s.legsWon ?? 0} / ${s.legs ?? 0}` },
    ],
    board: 'cricket',
  };
}

export const cricket = make(false);
export const cutthroat = make(true);
