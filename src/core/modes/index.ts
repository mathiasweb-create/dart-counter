import type { Mode } from '../types';
import { x01 } from './x01';
import { cricket, cutthroat } from './cricket';
import { clock } from './clock';
import { shanghai } from './shanghai';
import { killer } from './killer';
import { halveit } from './halveit';
import { countup, highscore } from './scoring';
import { bobs27 } from './bobs27';
import { training } from './training';

/** Neue Spielmodi hier eintragen – Einrichtung, Spielansicht, Verlauf und Statistik ergeben sich aus der Definition. */
export const MODES: Mode[] = [x01, cricket, cutthroat, clock, shanghai, killer, halveit, highscore, bobs27, countup, training];

export function getMode(id: string): Mode {
  const mode = MODES.find((m) => m.id === id);
  if (!mode) throw new Error(`Unbekannter Spielmodus: ${id}`);
  return mode;
}
