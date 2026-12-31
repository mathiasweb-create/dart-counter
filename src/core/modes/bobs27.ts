import type { Dart, Mode, PadChoice } from '../types';
import { MISS, label } from '../darts';
import { bump, finishByRank } from '../engine';
import { percent, plain } from './shared';

interface P { pts: number; outAt: number; doubles: number }
interface V { hits: number }

export const DOUBLES = [...Array.from({ length: 20 }, (_, i) => i + 1), 25];

/** Trefferzahl 0–3 auf ein festes Feld in einem Schritt */
export const hitChoices = (d: Dart): PadChoice[] =>
  [0, 1, 2, 3].map((h) => ({
    label: String(h), sub: 'Treffer',
    visit: Array.from({ length: 3 }, (_, i) => (i < h ? d : MISS)),
  }));

export const bobs27: Mode<P, V> = {
  id: 'bobs27',
  name: 'Bob’s 27',
  tagline: 'Doppeltraining mit Risiko',
  rules:
    'Start mit 27 Punkten. Drei Darts auf Doppel 1, dann Doppel 2 bis Doppel 20 und zuletzt Bullseye. Jeder Treffer bringt den Wert des Doppels. Ohne Treffer wird der Wert einmal abgezogen. Wer auf null oder darunter fällt, scheidet aus.',
  icon: 'shield',
  minPlayers: 1,
  maxPlayers: 8,
  options: [{ key: 'knockout', label: 'Ausscheiden bei null', hint: 'Aus: Es wird auch im Minus weitergespielt', type: 'toggle', def: true }],
  initPlayer: () => ({ pts: 27, outAt: Infinity, doubles: 0 }),
  begin: () => ({ hits: 0 }),
  dart(ctx, d) {
    if (d.m === 2 && d.s === DOUBLES[ctx.round - 1]) ctx.v.hits++;
  },
  end(ctx, e) {
    const p = ctx.data[e.p];
    const s = ctx.stats[e.p];
    const val = DOUBLES[ctx.round - 1] * 2;
    e.points = ctx.v.hits ? ctx.v.hits * val : -val;
    p.pts += e.points;
    e.note = `${label({ s: val / 2, m: 2 })}: ${ctx.v.hits} Treffer`;
    bump(s, 'hits', ctx.v.hits);
    p.doubles = ctx.round;
    if (ctx.cfg.knockout && p.pts <= 0) p.outAt = ctx.round;
    if (p.outAt !== Infinity || ctx.round === DOUBLES.length) {
      bump(s, 'max_score', p.pts);
      bump(s, 'max_round', p.doubles);
      if (p.outAt === Infinity) bump(s, 'completed', 1);
    }
  },
  canPlay: (ctx, i) => ctx.data[i].outAt === Infinity,
  roundStart(ctx) {
    if (ctx.round > DOUBLES.length || ctx.data.every((p) => p.outAt !== Infinity)) finishByRank(ctx, bobs27);
  },
  compare: (ctx, a, b) => {
    const [x, y] = [ctx.data[a], ctx.data[b]];
    return (x.outAt === y.outAt ? 0 : y.outAt - x.outAt) || y.pts - x.pts;
  },
  view(ctx, i) {
    const p = ctx.data[i];
    const out = p.outAt !== Infinity;
    return { main: String(p.pts), sub: out ? `Aus bei ${label({ s: DOUBLES[p.outAt - 1], m: 2 })}` : undefined, out };
  },
  target: (ctx) => ({ label: label({ s: DOUBLES[Math.min(ctx.round, 21) - 1], m: 2 }), hint: `Runde ${ctx.round} von 21` }),
  input: (ctx) => ({ kind: 'choices', choices: hitChoices({ s: DOUBLES[Math.min(ctx.round, 21) - 1], m: 2 }) }),
  summary: (cfg) => (cfg.knockout ? 'Ausscheiden bei null' : 'Ohne Ausscheiden'),
  statRows: (s) => [
    { label: 'Beste Punktzahl', value: plain(s.max_score) },
    { label: 'Doppelquote', value: percent(s.hits, s.darts) },
    { label: 'Weiteste Runde', value: s.max_round ? `${s.max_round} von 21` : '–' },
    { label: 'Durchgespielt', value: `${s.completed ?? 0}×` },
  ],
};
