import { addDart, addVisit, createGame, defaultConfig, replay } from '../src/core/engine';
import { getMode } from '../src/core/modes';
import type { Config, Dart, Game, Mult } from '../src/core/types';

export const D = (code: string): Dart => {
  if (code === '0') return { s: 0, m: 1 };
  if (code === 'Bull') return { s: 25, m: 2 };
  const m = /^([DT]?)(\d+)$/.exec(code)!;
  return { s: Number(m[2]), m: (m[1] === 'T' ? 3 : m[1] === 'D' ? 2 : 1) as Mult };
};

export function start(mode: string, cfg: Config = {}, n = 2): Game {
  const m = getMode(mode);
  return createGame(m, { ...defaultConfig(m), ...cfg }, Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` })));
}
/** "T20 T20 T20" = Darts, Zahl = Gesamtaufnahme */
export function play(g: Game, ...input: (string | number)[]): Game {
  for (const x of input)
    g = typeof x === 'number' ? addVisit(g, { total: x }) : x.split(' ').reduce((a, c) => addDart(a, D(c)), g);
  return g;
}
export const st = (g: Game) => replay(g);
