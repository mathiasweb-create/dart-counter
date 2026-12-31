import { describe, expect, it } from 'vitest';
import { METRICS, gameStats, longTerm, scale, series, verdict, type MetricId } from '../src/core/development';
import { addVisit } from '../src/core/engine';
import { play, start } from './helpers';
import type { Game } from '../src/core/types';

const M = (id: MetricId) => METRICS.find((m) => m.id === id)!;
let clock = 1;
const at = (g: Game, createdAt = clock++): Game => ({ ...g, createdAt });
/** 301 solo: erste Aufnahme 180, dann `mid` Nullrunden, dann 121 aus */
const solo = (zeros: number) => at(play(start('x01', { start: 301 }, 1), 180, ...Array(zeros).fill(0), 121));
const duel = (p0Wins: boolean) => at(p0Wins ? play(start('x01', { start: 301 }), 180, 0, 121) : play(start('x01', { start: 301 }), 0, 180, 0, 121));
const vals = (gs: Game[], id: MetricId) => series(gs, 'p0', M(id)).points.map((p) => p.value);

describe('Kennzahlen je Spiel (von Hand gerechnet)', () => {
  // 301: 180 · 0 · 121 = 9 Darts, 301 Punkte
  it('Average, First 9, höchste Aufnahme, Darts je Leg', () => {
    const g = solo(1);
    expect(vals([g], 'avg')[0]).toBeCloseTo(100.333, 3);
    expect(vals([g], 'first9')[0]).toBeCloseTo(100.333, 3);
    expect(vals([g], 'high')).toEqual([180]);
    expect(vals([g], 'legDarts')).toEqual([9]);
    // Vier Aufnahmen: Average 301/12*3, First 9 zählt nur die ersten drei (180 Punkte)
    expect(vals([solo(2)], 'avg')[0]).toBeCloseTo(75.25, 5);
    expect(vals([solo(2)], 'first9')[0]).toBeCloseTo(60, 5);
  });
  it('60+, 100+, 140+, 180 sind Anteile, höhere zählen mit', () => {
    const g = solo(2); // 180, 0, 0, 121
    expect(vals([g], 's60')).toEqual([50]);
    expect(vals([g], 's100')).toEqual([50]);
    expect(vals([g], 's140')).toEqual([25]);
    expect(vals([g], 's180')).toEqual([25]);
    expect(series([g], 'p0', M('s100')).points[0].detail).toBe('2 von 4 Aufnahmen');
  });
  it('Darts je gewonnenem Leg mittelt nur gewonnene Legs', () => {
    let g = start('x01', { start: 301, legs: 2 });
    g = play(g, 180, 0, 121); // Leg 1: P0 mit 6 Darts
    g = play(g, 180, 0, 121); // Leg 2: P1 beginnt und gewinnt mit 6
    g = play(g, 180, 0, 0, 0, 121); // Leg 3: P0 mit 9
    expect(g.result!.winners).toEqual([0]);
    expect(vals([at(g)], 'legDarts')).toEqual([7.5]);
    expect(series([at(g)], 'p1', M('legDarts')).points[0].value).toBe(6);
  });
  it('Cricket: Darts je Leg, kein Average', () => {
    const g = at(play(start('cricket', {}, 1), 'T20 T19 T18', 'T17 T16 T15', 'Bull 25'));
    expect(vals([g], 'legDarts')).toEqual([8]);
    expect(series([g], 'p0', M('avg'))).toMatchObject({ points: [], missing: 1 });
  });
});

describe('Checkout-Quote ohne erfundene Werte', () => {
  const at40 = () => addVisit(play(start('x01', { start: 301 }, 1), 180), { total: 81, dbl: 0 });
  it('vollständig erfasst', () => {
    let g = addVisit(at40(), { total: 0, dbl: 3 });
    g = addVisit(g, { total: 40, n: 2, dbl: 1 });
    expect(vals([at(g)], 'checkout')).toEqual([25]);
  });
  it('fehlt eine Angabe, gibt es keinen Wert', () => {
    let g = addVisit(at40(), { total: 0 });
    g = addVisit(g, { total: 40, n: 1, dbl: 1 });
    expect(series([at(g)], 'p0', M('checkout'))).toMatchObject({ points: [], missing: 1 });
    expect(g.result!.stats[0].coAtt).toBeUndefined();
  });
  it('Aufnahmen ohne mögliche Doppelversuche gelten nicht als fehlend', () => {
    const g = play(at40(), '0 D20');
    expect(vals([at(g)], 'checkout')).toEqual([50]);
  });
});

describe('Verlauf', () => {
  it('ordnet nach Beginn, unabhängig von Reihenfolge und späterer Korrektur', () => {
    const [a, b] = [solo(0), solo(1)];
    expect(vals([{ ...b, updatedAt: 1 }, { ...a, updatedAt: 9e15 }], 'legDarts')).toEqual([6, 9]);
  });
  it('lässt laufende Spiele und fremde Spieler aus', () => {
    expect(vals([at(play(start('x01'), 60))], 'avg')).toEqual([]);
    expect(series([solo(0)], 'fremd', M('avg')).points).toEqual([]);
  });
  it('Siegquote läuft mit, Durchschnitt nimmt die letzten fünf', () => {
    const gs = [true, false, true, true, false, false].map(duel);
    const { points } = series(gs, 'p0', M('wins'));
    expect(points.map((p) => Math.round(p.value))).toEqual([100, 50, 67, 75, 60, 50]);
    expect(points.map((p) => p.mean)).toEqual([null, null, null, null, 60, 40]);
    expect(points.map((p) => p.detail)).toEqual(['Sieg', 'Niederlage', 'Sieg', 'Sieg', 'Niederlage', 'Niederlage']);
    expect(points[1].delta).toBe(-50);
    expect(series([solo(0)], 'p0', M('wins'))).toMatchObject({ points: [], missing: 1 });
  });
  it('gleitender Durchschnitt und Trend', () => {
    const gs = [4, 3, 2, 1, 1, 0, 0].map(solo); // Darts 18, 15, 12, 9, 9, 6, 6
    const { points } = series(gs, 'p0', M('legDarts'));
    expect(points.map((p) => p.mean)).toEqual([null, null, null, null, 12.6, 10.2, 8.4]);
    expect(points[0].delta).toBeNull();
    expect(points[1].delta).toBe(-3);
    expect(longTerm(points, M('legDarts'))).toEqual({ size: 3, from: 15, to: 7, delta: -8 });
    expect(longTerm(points.slice(0, 5), M('legDarts'))).toBeNull();
  });
  it('deutet Veränderungen je nach Kennzahl', () => {
    for (const m of METRICS) {
      expect(verdict(1, m), m.id).toBe(m.id === 'legDarts' ? 'worse' : 'better');
      expect(verdict(-1, m), m.id).toBe(m.id === 'legDarts' ? 'better' : 'worse');
      expect(verdict(0, m), m.id).toBe('same');
    }
  });
  it('nachgerechnete Werte entsprechen den gespeicherten', () => {
    const g = duel(false);
    expect([0, 1].map((i) => gameStats(g, i))).toEqual(g.result!.stats);
  });
});

describe('Achse', () => {
  it('umschließt alle Werte mit wenigen ganzen Schritten', () => {
    for (const m of [M('avg'), M('checkout'), M('high')])
      for (const vs of [[0], [100], [0, 100], [45.3, 61.2], [33.3, 33.3], [99, 100], [57, 58.1], [26, 140].map((v) => (m.unit ? v / 2 : v)), [1, 7]]) {
        const s = scale(vs, m);
        expect(s.min).toBeLessThanOrEqual(Math.min(...vs));
        expect(s.max).toBeGreaterThanOrEqual(Math.max(...vs));
        expect(s.ticks.length).toBeGreaterThanOrEqual(2);
        expect(s.ticks.length).toBeLessThanOrEqual(6);
        expect(s.ticks.every(Number.isInteger)).toBe(true);
        expect(s.ticks.at(-1)).toBe(s.max);
        if (m.unit) expect(s.max).toBeLessThanOrEqual(100);
      }
  });
});
