import { useLayoutEffect, useState } from 'preact/hooks';
import type { Config, Game } from '../core/types';
import { uid } from '../core/engine';
import { MODES } from '../core/modes';
import * as db from './db';

export interface Player {
  id: string;
  name: string;
  createdAt: number;
}

export interface Settings {
  /** Eingabeart bei Punktmodi */
  input: 'visit' | 'darts';
  /** Darts auf Doppel nach der Aufnahme erfragen */
  askDoubles: boolean;
  wakeLock: boolean;
  haptics: boolean;
  lastConfig: Record<string, Config>;
  lastPlayers: string[];
}

export interface State {
  ready: boolean;
  /** Dauerhaftes Speichern ist fehlgeschlagen */
  storageError: boolean;
  players: Player[];
  games: Game[];
  settings: Settings;
  toast: { id: number; text: string; action?: { label: string; run: () => void } } | null;
}

const DEFAULTS: Settings = { input: 'visit', askDoubles: true, wakeLock: true, haptics: true, lastConfig: {}, lastPlayers: [] };

let state: State = { ready: false, storageError: false, players: [], games: [], settings: DEFAULTS, toast: null };
const listeners = new Set<() => void>();

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export const getState = () => state;

export function useStore(): State {
  const [, tick] = useState(0);
  useLayoutEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    l();
    return () => void listeners.delete(l);
  }, []);
  return state;
}

/*
 * IndexedDB schreibt asynchron. Wird die App unmittelbar nach einer Eingabe beendet, fehlte sonst die letzte
 * Aufnahme. Das zuletzt geänderte Spiel liegt deshalb zusätzlich synchron im localStorage.
 */
const JOURNAL = 'dart-counter:last-game';
const journal = {
  write(game: Game | null) {
    try {
      if (game) localStorage.setItem(JOURNAL, JSON.stringify(game));
      else localStorage.removeItem(JOURNAL);
    } catch { /* gesperrt oder voll: IndexedDB bleibt maßgeblich */ }
  },
  read(): Game | null {
    try {
      const g: unknown = JSON.parse(localStorage.getItem(JOURNAL) ?? 'null');
      return isGame(g) ? g : null;
    } catch {
      return null;
    }
  },
};

const persist = (p: Promise<unknown>) =>
  p.then(() => state.storageError && set({ storageError: false }), () => set({ storageError: true }));

export async function load() {
  try {
    const [players, games, kv] = await Promise.all([
      db.getAll<Player>('players'), db.getAll<Game>('games'), db.getAll<{ id: string; value: Partial<Settings> }>('kv'),
    ]);
    const last = journal.read();
    if (last && !games.some((g) => g.id === last.id && g.updatedAt >= last.updatedAt)) {
      games.splice(0, games.length, last, ...games.filter((g) => g.id !== last.id));
      persist(db.put('games', last));
    }
    const known = new Set(MODES.map((m) => m.id));
    set({
      ready: true, players: players.sort(byName),
      games: games.filter((g) => known.has(g.mode)).sort(byDate),
      settings: { ...DEFAULTS, ...kv.find((k) => k.id === 'settings')?.value },
    });
  } catch {
    set({ ready: true, storageError: true });
  }
}

const byName = (a: Player, b: Player) => a.name.localeCompare(b.name, 'de');
const byDate = (a: Game, b: Game) => b.updatedAt - a.updatedAt;

/* ---------- Spieler ---------- */

export const cleanName = (name: string) => name.trim().replace(/\s+/g, ' ').slice(0, 24);
export const nameTaken = (name: string, except?: string) =>
  state.players.some((p) => p.id !== except && p.name.toLowerCase() === cleanName(name).toLowerCase());

export function savePlayer(name: string, id?: string): Player {
  const old = state.players.find((p) => p.id === id);
  const player: Player = { id: old?.id ?? uid(), createdAt: old?.createdAt ?? Date.now(), name: cleanName(name) };
  set({ players: [...state.players.filter((p) => p.id !== player.id), player].sort(byName) });
  persist(db.put('players', player));
  askPersistence();
  return player;
}

export function deletePlayer(id: string) {
  set({ players: state.players.filter((p) => p.id !== id) });
  updateSettings({ lastPlayers: state.settings.lastPlayers.filter((p) => p !== id) });
  persist(db.remove('players', id));
}

/** Aktueller Name, falls der Spieler umbenannt wurde; sonst der Name zum Spielzeitpunkt */
export const nameOf = (p: { id: string; name: string }) => state.players.find((x) => x.id === p.id)?.name ?? p.name;

/* ---------- Spiele ---------- */

export function saveGame(game: Game) {
  set({ games: [game, ...state.games.filter((g) => g.id !== game.id)].sort(byDate) });
  journal.write(game);
  persist(db.put('games', game));
  askPersistence();
}

export function deleteGame(id: string) {
  set({ games: state.games.filter((g) => g.id !== id) });
  if (journal.read()?.id === id) journal.write(null);
  persist(db.remove('games', id));
}

/* ---------- Einstellungen ---------- */

export function updateSettings(patch: Partial<Settings>) {
  const settings = { ...state.settings, ...patch };
  set({ settings });
  persist(db.put('kv', { id: 'settings', value: settings }));
}

let asked = false;
/** Bittet den Browser, die Daten nicht automatisch zu löschen. */
function askPersistence() {
  if (asked) return;
  asked = true;
  navigator.storage?.persist?.().catch(() => {});
}

/* ---------- Hinweise ---------- */

let timer = 0;
export function toast(text: string, action?: { label: string; run: () => void }) {
  clearTimeout(timer);
  set({ toast: { id: Date.now(), text, action } });
  timer = window.setTimeout(() => set({ toast: null }), action ? 12000 : 2600);
}
export const hideToast = () => set({ toast: null });

/* ---------- Sicherung ---------- */

export const exportData = () =>
  JSON.stringify({ app: 'dart-counter', version: 1, exportedAt: new Date().toISOString(), players: state.players, games: state.games });

const isGame = (g: any): g is Game =>
  g && typeof g.id === 'string' && MODES.some((m) => m.id === g.mode) && Array.isArray(g.players) && g.players.length > 0 &&
  Array.isArray(g.visits) && Array.isArray(g.current) && typeof g.config === 'object' && typeof g.updatedAt === 'number' &&
  (g.status === 'active' || (g.status === 'finished' && Array.isArray(g.result?.stats)));

/** Fügt eine Sicherung hinzu; bei gleicher Kennung gewinnt der neuere Stand. */
export async function importData(text: string): Promise<{ players: number; games: number }> {
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Die Datei ist keine gültige Sicherung.');
  }
  if (data?.app !== 'dart-counter' || !Array.isArray(data.players) || !Array.isArray(data.games))
    throw new Error('Die Datei ist keine Sicherung dieser App.');
  const players = data.players.filter((p: any) =>
    typeof p?.id === 'string' && typeof p.name === 'string' && !state.players.some((x) => x.id === p.id)) as Player[];
  const games = (data.games as unknown[]).filter(isGame)
    .filter((g) => !state.games.some((x) => x.id === g.id && x.updatedAt >= g.updatedAt));
  await db.putAll('players', players);
  await db.putAll('games', games);
  await load();
  return { players: players.length, games: games.length };
}

export async function wipe() {
  journal.write(null);
  await Promise.all([db.clear('players'), db.clear('games'), db.clear('kv')]);
  set({ players: [], games: [], settings: DEFAULTS });
}
