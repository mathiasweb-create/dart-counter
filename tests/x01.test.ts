import { describe, expect, it } from 'vitest';
import { checkoutRoute, maxAttempts, minCheckoutDarts } from '../src/core/checkout';
import { ALL, fits, label, possibleTotals, value, type Rule } from '../src/core/darts';
import { addVisit, canUndo, endVisit, rematch, replaceVisit, undo } from '../src/core/engine';
import { x01 } from '../src/core/modes/x01';
import { play, st, start } from './helpers';

const lefts = (g: any) => st(g).data.map((d) => d.left);

describe('Checkout-Tabelle', () => {
  it('stimmt für alle Reste mit vollständiger Suche überein', () => {
    for (const out of ['single', 'double', 'master'] as Rule[]) {
      const can = [new Set<number>(), new Set<number>(), new Set<number>()];
      const fin = ALL.filter((d) => fits(d, out)).map(value);
      const any = [...new Set(ALL.map(value))];
      for (const f of fin) {
        can[0].add(f);
        for (const a of any) { can[1].add(f + a); for (const b of any) can[2].add(f + a + b); }
      }
      for (let left = 1; left <= 181; left++)
        expect(minCheckoutDarts(left, out), `${left} ${out}`).toBe(can[0].has(left) ? 1 : can[1].has(left) ? 2 : can[2].has(left) ? 3 : 0);
    }
  });
  it('kennt die unmöglichen Double-Out-Reste', () => {
    const no = [];
    for (let i = 2; i <= 170; i++) if (!checkoutRoute(i, 3, 'double')) no.push(i);
    expect(no).toEqual([159, 162, 163, 165, 166, 168, 169]);
  });
  it('schlägt übliche Wege vor', () => {
    const r = (n: number, d = 3) => checkoutRoute(n, d, 'double')!.map(label).join(' ');
    expect(r(170)).toBe('T20 T20 Bull');
    expect(r(167)).toBe('T20 T19 Bull');
    expect(r(160)).toBe('T20 T20 D20');
    expect(r(100)).toBe('T20 D20');
    expect(r(81)).toBe('T19 D12');
    expect(r(60)).toBe('20 D20');
    expect(r(40)).toBe('D20');
    expect(r(50, 1)).toBe('Bull');
    expect(r(50)).toBe('18 D16');
  });
  it('jeder Weg ergibt genau den Rest', () => {
    for (const out of ['single', 'double', 'master'] as Rule[])
      for (let n = 1; n <= 3; n++)
        for (let left = 1; left <= 180; left++) {
          const r = checkoutRoute(left, n, out);
          if (!r) continue;
          expect(r.reduce((a, d) => a + value(d), 0)).toBe(left);
          expect(r.length).toBeLessThanOrEqual(n);
          expect(fits(r.at(-1)!, out)).toBe(true);
        }
  });
  it('schätzt mögliche Doppelversuche', () => {
    expect(maxAttempts(40, 0, false, 'double')).toBe(3);
    expect(maxAttempts(121, 26, false, 'double')).toBe(0);
    expect(maxAttempts(100, 60, false, 'double')).toBe(2); // T20, dann zwei Darts auf D20
    expect(maxAttempts(501, 180, false, 'double')).toBe(0);
  });
});

describe('Plausibilität', () => {
  it('kennt unmögliche Aufnahmen', () => {
    const no = [];
    for (let i = 0; i <= 180; i++) if (!possibleTotals('single').has(i)) no.push(i);
    expect(no).toEqual([163, 166, 169, 172, 173, 175, 176, 178, 179]);
    expect(x01.checkTotal!(st(start('x01')), 181).ok).toBe(false);
    expect(x01.checkTotal!(st(start('x01')), 179).ok).toBe(false);
  });
  it('Double In: höchstens 170, Anwurf nötig', () => {
    const c = st(start('x01', { in: 'double' }));
    expect(x01.checkTotal!(c, 180).ok).toBe(false);
    expect(x01.checkTotal!(c, 170).ok).toBe(true);
    expect(x01.checkTotal!(c, 1).ok).toBe(false);
  });
});

describe('X01', () => {
  it('zieht ab und wechselt', () => {
    const g = play(start('x01'), 'T20 T20 T20', 100);
    expect(lefts(g)).toEqual([321, 401]);
    expect(st(g).active).toBe(0);
    expect(st(g).round).toBe(2);
  });
  it.each([
    ['301', 301], ['701', 701], ['901', 901],
  ])('Startwert %s', (_, v) => expect(lefts(start('x01', { start: v }))).toEqual([v, v]));

  it('überwirft unter null, auf 1 und ohne Doppel', () => {
    const at40 = play(start('x01', { start: 301 }, 1), 180, 81); // Rest 40
    expect(lefts(at40)).toEqual([40]);
    for (const v of ['T20', '20 19', '20 20', 'D19 1']) {
      const g = play(at40, v);
      expect(lefts(g), v).toEqual([40]);
      expect(st(g).log.at(-1)!.bust, v).toBe(true);
      expect(g.visits).toHaveLength(3);
    }
    expect(play(at40, 'D20').status).toBe('finished');
    expect(play(at40, '20 D10').status).toBe('finished');
    expect(st(play(at40, 39)).log.at(-1)!.bust).toBe(true);
    expect(st(play(at40, 60)).log.at(-1)!.bust).toBe(true);
    expect(st(addVisit(at40, { total: 0, bust: true })).log.at(-1)!.bust).toBe(true);
  });
  it('Single Out: Rest 1 bleibt spielbar', () => {
    const g = play(start('x01', { start: 301, out: 'single' }, 1), 180, 120);
    expect(lefts(g)).toEqual([1]);
    expect(play(g, '1').status).toBe('finished');
  });
  it('Master Out: Triple beendet, Single nicht', () => {
    const g = play(start('x01', { start: 301, out: 'master' }, 1), 180, 61); // 60
    expect(play(g, 'T20').status).toBe('finished');
    expect(st(play(g, '20 20 20')).log.at(-1)!.bust).toBe(true);
  });
  it('159 auf einmal ist überworfen', () => {
    const g = play(start('x01', { start: 301 }, 1), 142);
    expect(lefts(g)).toEqual([159]);
    expect(st(play(g, 159)).log.at(-1)!.bust).toBe(true);
  });
  it('Double/Master In zählt erst ab dem öffnenden Dart', () => {
    expect(lefts(play(start('x01', { in: 'double' }, 1), 'T20 D10 20'))).toEqual([461]);
    expect(lefts(play(start('x01', { in: 'master' }, 1), '20 T20 20'))).toEqual([421]);
    expect(lefts(play(start('x01', { in: 'double' }, 1), '20 20 20'))).toEqual([501]);
    expect(lefts(play(start('x01', { in: 'double' }, 1), 'Bull 25 1'))).toEqual([425]);
  });
  it('9-Darter: Statistik', () => {
    const g = play(start('x01', {}, 1), 'T20 T20 T20', 'T20 T20 T20', 'T20 T19 D12');
    expect(g.status).toBe('finished');
    const s = g.result!.stats[0];
    expect((s.points / s.darts) * 3).toBeCloseTo(167);
    expect((s.f9Points / s.f9Darts) * 3).toBeCloseTo(167);
    expect(s).toMatchObject({ c180: 2, c140: 1, max_visit: 180, max_co: 141, coHit: 1, coAtt: 1, min_leg501: 9 });
  });
  it('Checkout-Quote zählt Darts auf Doppel', () => {
    let g = addVisit(play(start('x01', { start: 301 }, 1), 180), { total: 81, dbl: 0 });
    g = play(g, '0 0 0'); // 3 Versuche
    g = play(g, '0 D20'); // 2 Versuche
    expect(g.result!.stats[0]).toMatchObject({ coAtt: 5, coHit: 1, darts: 11 });
    let t = addVisit(play(start('x01', { start: 301 }, 1), 180), { total: 81, dbl: 0 });
    t = addVisit(t, { total: 0, dbl: 3 });
    t = addVisit(t, { total: 40, n: 2, dbl: 2 });
    expect(t.result!.stats[0]).toMatchObject({ coAtt: 5, coHit: 1, darts: 11 });
  });
  it('Bust zählt null Punkte, aber die Darts', () => {
    const g = play(start('x01', { start: 301 }, 1), 180, 81, 'T20');
    expect(st(g).stats[0]).toMatchObject({ points: 261, darts: 7 });
  });
  it('Legs und Sätze mit wechselndem Anwurf', () => {
    let g = start('x01', { start: 301, legs: 2, sets: 2 });
    const leg = (w: number) => {
      const c = st(g);
      if (c.active === w) g = play(g, 180, 0, 121 - 0);
      else g = play(g, 0, 180, 0, 121);
    };
    const starters = [];
    for (const w of [0, 0, 1, 1, 0]) { starters.push(st(g).active); leg(w); }
    expect(starters).toEqual([0, 1, 1, 0, 0]); // Sätze: 0, 1, 0 – innerhalb des Satzes abwechselnd
    expect(st(g).sets).toEqual([1, 1]);
    expect(st(g).legs).toEqual([1, 0]);
    leg(0);
    expect(g.status).toBe('finished');
    expect(g.result!.winners).toEqual([0]);
    expect(g.result!.finals).toEqual(['2', '1']);
    expect(g.result!.stats[0]).toMatchObject({ legsWon: 4, legs: 6 });
  });
});

describe('Rückgängig und Korrektur', () => {
  it('nimmt Darts einzeln und Aufnahmen im Ganzen zurück', () => {
    let g = play(start('x01'), 'T20 T20 T20');
    g = undo(g);
    expect(g.current).toHaveLength(2);
    expect(st(g).active).toBe(0);
    g = undo(undo(g));
    expect(canUndo(g)).toBe(false);
    g = undo(play(g, 100));
    expect(g.visits).toHaveLength(0);
  });
  it('öffnet eine vorzeitig beendete Aufnahme wieder', () => {
    const g = undo(endVisit(play(start('x01'), 'T20')));
    expect(g.current).toHaveLength(1);
    expect(lefts(g)).toEqual([441, 501]);
  });
  it('macht einen Matchgewinn rückgängig', () => {
    const won = play(start('x01', { start: 301 }, 1), 180, 121);
    expect(won.status).toBe('finished');
    const g = undo(won);
    expect(g.status).toBe('active');
    expect(g.result).toBeUndefined();
    expect(lefts(g)).toEqual([121]);
  });
  it('korrigiert eine frühere Aufnahme und behält den Rest', () => {
    const g = play(start('x01'), 60, 60, 45, 45);
    const r = replaceVisit(g, 0, { total: 100 });
    expect(r.dropped).toBe(0);
    expect(lefts(r.game)).toEqual([356, 396]);
  });
  it('Korrektur auf Bust verschiebt keine Darts zum Gegner', () => {
    const g = play(start('x01', { start: 301 }), 100, 60, 100, 60, 'T20 20 1');
    expect(lefts(g)).toEqual([20, 181]);
    const r = replaceVisit(g, 0, { total: 140 }); // vorher 61 → bei T20 bleibt 1 → Bust
    expect(lefts(r.game)).toEqual([61, 181]);
    expect(st(r.game).active).toBe(1);
  });
  it('meldet entfallende Aufnahmen, wenn das Spiel früher endet', () => {
    const g = play(start('x01', { start: 301 }), 180, 60, 81, 60, 0, 60);
    const r = replaceVisit(g, 2, { total: 121 });
    expect(r.game.status).toBe('finished');
    expect(r.dropped).toBe(3);
  });
  it('Revanche lässt den nächsten Spieler beginnen', () => {
    const r = rematch(play(start('x01'), 60));
    expect(r.players.map((p) => p.id)).toEqual(['p1', 'p0']);
    expect(r.visits).toHaveLength(0);
  });
});
