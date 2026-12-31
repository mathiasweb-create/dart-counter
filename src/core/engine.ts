import type { Config, Ctx, Dart, Game, GamePlayer, GameResult, LogEntry, Mode, Stats, Visit } from './types';
import { MISS } from './darts';
import { getMode } from './modes';

export const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

/* ---------- Statistik-Hilfen: Schlüssel mit max_/min_ werden nicht summiert ---------- */

export function bump(s: Stats, key: string, v: number) {
  if (key.startsWith('max_')) s[key] = Math.max(s[key] ?? -Infinity, v);
  else if (key.startsWith('min_')) s[key] = Math.min(s[key] ?? Infinity, v);
  else s[key] = (s[key] ?? 0) + v;
}

export function mergeStats(list: Stats[]): Stats {
  const out: Stats = {};
  for (const s of list) for (const k in s) bump(out, k, s[k]);
  return out;
}

/* ---------- Spielverlauf ---------- */

export function createGame(mode: Mode, config: Config, players: GamePlayer[], now = Date.now()): Game {
  return {
    id: uid(), mode: mode.id, config, players, visits: [], current: [],
    status: 'active', createdAt: now, updatedAt: now,
  };
}

function begin(ctx: Ctx, mode: Mode) {
  ctx.darts = [];
  ctx.done = false;
  ctx.v = mode.begin?.(ctx) ?? {};
}

function startLeg(ctx: Ctx, mode: Mode, starter: number) {
  ctx.starter = ctx.active = starter;
  ctx.round = 1;
  for (let i = 0; i < ctx.n; i++) ctx.data[i] = mode.initPlayer(ctx, i);
}

export const finish = (ctx: Ctx, winners: number[]) => {
  ctx.winners = winners;
};

/** Sieger nach Rangfolge des Modus; Gleichstand ergibt mehrere Sieger. */
export function finishByRank(ctx: Ctx, mode: Mode) {
  const all = ctx.data.map((_, i) => i).sort((a, b) => mode.compare(ctx, a, b));
  finish(ctx, all.filter((i) => mode.compare(ctx, i, all[0]) === 0));
}

/** Leg für Spieler p; verwaltet Legs, Sätze und das wechselnde Anwurfrecht. */
export function winLeg(ctx: Ctx, p: number) {
  const mode = getMode(ctx.game.mode);
  const legsToWin = Number(ctx.cfg.legs ?? 1);
  const setsToWin = Number(ctx.cfg.sets ?? 1);
  const name = ctx.game.players[p].name;
  ctx.legs[p]++;
  bump(ctx.stats[p], 'legsWon', 1);
  bump(ctx.stats[p], 'legDarts', ctx.log.reduce((a, e) => a + (e.p === p && e.leg === ctx.leg && e.set === ctx.set ? e.n : 0), 0));
  for (const s of ctx.stats) bump(s, 'legs', 1);
  if (ctx.legs[p] >= legsToWin) {
    ctx.sets[p]++;
    if (ctx.sets[p] >= setsToWin) return finish(ctx, [p]);
    ctx.notice = `Satz für ${name}`;
    ctx.legs = ctx.legs.map(() => 0);
    ctx.set++;
    ctx.leg = 1;
    ctx.setStarter = (ctx.setStarter + 1) % ctx.n;
    startLeg(ctx, mode, ctx.setStarter);
  } else {
    ctx.notice = `Leg für ${name}`;
    ctx.leg++;
    startLeg(ctx, mode, (ctx.starter + 1) % ctx.n);
  }
}

function advance(ctx: Ctx, mode: Mode) {
  let p = ctx.active;
  for (let guard = 0; guard <= ctx.n * 2; guard++) {
    p = (p + 1) % ctx.n;
    if (p === ctx.starter) {
      ctx.round++;
      mode.roundStart?.(ctx);
      if (ctx.winners) return;
    }
    if (mode.canPlay?.(ctx, p) ?? true) {
      ctx.active = p;
      return;
    }
  }
}

function pushDart(ctx: Ctx, mode: Mode, d: Dart) {
  ctx.darts.push(d);
  ctx.done = mode.dart(ctx, d) === true || ctx.darts.length === 3;
}

function applyVisit(ctx: Ctx, mode: Mode, visit: Visit) {
  ctx.notice = null;
  const p = ctx.active;
  const legKey = ctx.set * 1000 + ctx.leg;
  let n = 3;
  if (visit.darts) {
    for (const d of visit.darts) if (!ctx.done) pushDart(ctx, mode, d);
    while (!ctx.done) pushDart(ctx, mode, MISS);
    n = ctx.darts.length;
  } else {
    n = visit.n ?? 3;
    mode.total?.(ctx, visit);
  }
  const entry: LogEntry = {
    i: ctx.valid, p, leg: ctx.leg, set: ctx.set, round: ctx.round, n, points: 0, after: '',
    darts: visit.darts ? ctx.darts : undefined,
  };
  ctx.log.push(entry);
  ctx.valid++;
  bump(ctx.stats[p], 'darts', n);
  mode.end(ctx, entry);
  const sameLeg = ctx.set * 1000 + ctx.leg === legKey;
  if (!entry.after) entry.after = sameLeg ? mode.view(ctx, p).main : '';
  if (!ctx.winners && sameLeg) advance(ctx, mode);
  if (!ctx.winners) begin(ctx, mode);
}

/** Berechnet den Spielstand aus den gespeicherten Aufnahmen (optional nur die ersten `upto`). */
export function replay(game: Game, upto = Infinity): Ctx {
  const mode = getMode(game.mode);
  const n = game.players.length;
  const ctx: Ctx = {
    game, cfg: game.config, n, active: 0, starter: 0, setStarter: 0, round: 1, leg: 1, set: 1,
    legs: Array(n).fill(0), sets: Array(n).fill(0), data: [], v: {}, darts: [], done: false,
    log: [], stats: Array.from({ length: n }, () => ({})), winners: null, notice: null, valid: 0,
  };
  startLeg(ctx, mode, 0);
  begin(ctx, mode);
  for (const visit of game.visits.slice(0, upto === Infinity ? undefined : upto)) {
    if (ctx.winners || visit.p !== ctx.active) break;
    applyVisit(ctx, mode, visit);
  }
  if (upto === Infinity && !ctx.winners) {
    for (const d of game.current) if (!ctx.done) pushDart(ctx, mode, d);
  }
  // Fehlen Angaben zu Doppelversuchen, wäre jede Quote geschönt: lieber keine als eine falsche.
  for (const s of ctx.stats) if (s.coUnknown) { delete s.coAtt; delete s.coHit; }
  return ctx;
}

const outcome = (ctx: Ctx): GameResult => {
  const mode = getMode(ctx.game.mode);
  const ranking = ctx.data.map((_, i) => i).sort((a, b) => {
    const w = Number(ctx.winners!.includes(b)) - Number(ctx.winners!.includes(a));
    return w || ctx.sets[b] - ctx.sets[a] || ctx.legs[b] - ctx.legs[a] || mode.compare(ctx, a, b) || a - b;
  });
  const legs = Number(ctx.cfg.legs ?? 1);
  const sets = Number(ctx.cfg.sets ?? 1);
  return {
    winners: ctx.winners!,
    ranking,
    finals: ctx.data.map((_, i) =>
      sets > 1 ? String(ctx.sets[i]) : legs > 1 ? String(ctx.legs[i]) : mode.view(ctx, i).main),
    stats: ctx.stats,
  };
};

/** Zeitstempel, der bei jeder Änderung wächst; daran wird beim Laden der neuere Stand erkannt. */
const stamp = (game: Game) => Math.max(Date.now(), game.updatedAt + 1);

/** Hält Status und Ergebnis konsistent zu den Aufnahmen. */
function settle(game: Game): Game {
  const ctx = replay(game);
  const next: Game = {
    ...game,
    visits: game.visits.slice(0, ctx.valid),
    current: ctx.winners ? [] : game.current,
    status: ctx.winners ? 'finished' : 'active',
    updatedAt: stamp(game),
  };
  if (ctx.winners) next.result = outcome(ctx);
  else delete next.result;
  return next;
}

export function addVisit(game: Game, visit: Omit<Visit, 'p'>): Game {
  if (game.status === 'finished') return game;
  const { active } = replay({ ...game, current: [] });
  return settle({ ...game, visits: [...game.visits, { ...visit, p: active }], current: [] });
}

export function addDart(game: Game, dart: Dart): Game {
  if (game.status === 'finished') return game;
  const current = [...game.current, dart];
  const ctx = replay({ ...game, current });
  return ctx.done ? addVisit(game, { darts: current }) : { ...game, current, updatedAt: stamp(game) };
}

/** Beendet die laufende Aufnahme; fehlende Darts zählen als Fehlwürfe. */
export const endVisit = (game: Game): Game => addVisit(game, { darts: [...game.current] });

export const canUndo = (game: Game) => game.current.length > 0 || game.visits.length > 0;

/** Nimmt den letzten Dart bzw. die letzte Gesamteingabe zurück. */
export function undo(game: Game): Game {
  if (game.current.length) return { ...game, current: game.current.slice(0, -1), updatedAt: stamp(game) };
  const last = game.visits.at(-1);
  if (!last) return game;
  const before = { ...game, visits: game.visits.slice(0, -1), current: [] };
  let current: Dart[] = [];
  if (last.darts && !last.whole) {
    // Vorzeitig beendete Aufnahme wieder öffnen, sonst den letzten Dart entfernen
    const reopened = replay({ ...before, status: 'active', current: last.darts });
    current = reopened.done ? reopened.darts.slice(0, -1) : last.darts;
  }
  return settle({ ...before, current });
}

/** Ersetzt eine frühere Aufnahme. `dropped` = Aufnahmen, die danach nicht mehr zum Verlauf passen. */
export function replaceVisit(game: Game, i: number, visit: Omit<Visit, 'p'>): { game: Game; dropped: number } {
  const visits = game.visits.map((v, k) => (k === i ? { ...visit, p: v.p } : v));
  const ctx = replay({ ...game, visits, current: [] });
  const dropped = visits.length - ctx.valid;
  // Eine angefangene Aufnahme bleibt nur gültig, wenn derselbe Spieler weiter am Zug ist.
  const same = !ctx.winners && !dropped && ctx.active === replay(game).active;
  return { game: settle({ ...game, visits, current: same ? game.current : [] }), dropped };
}

/** Neue Partie mit gleichen Einstellungen; der nächste Spieler beginnt. */
export function rematch(game: Game): Game {
  const rot = <T,>(a: T[]) => [...a.slice(1), a[0]];
  const config = { ...game.config };
  if (Array.isArray(config.numbers)) config.numbers = rot(config.numbers);
  if (typeof config.seed === 'number') config.seed = Math.floor(Math.random() * 1e9);
  return createGame(getMode(game.mode), config, rot(game.players));
}

export function defaultConfig(mode: Mode): Config {
  return Object.fromEntries(mode.options.map((o) => [o.key, o.def]));
}
