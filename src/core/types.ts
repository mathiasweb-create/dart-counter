/** Kern-Datentypen. Ein Spiel wird als Liste von Aufnahmen gespeichert; jeder Spielstand entsteht durch Nachspielen. */

export type Mult = 1 | 2 | 3;

/** Ein Dart. s = Segment (0 = daneben, 25 = Bull), m = Multiplikator. */
export interface Dart {
  s: number;
  m: Mult;
}

export interface Visit {
  /** Index des Spielers */
  p: number;
  /** Einzeldarts … */
  darts?: Dart[];
  /** … oder Gesamtpunktzahl der Aufnahme */
  total?: number;
  /** Anzahl geworfener Darts bei Gesamteingabe (nur beim Checkout < 3) */
  n?: number;
  /** Darts auf Doppel bei Gesamteingabe; undefined = nicht erfasst */
  dbl?: number;
  /** Bei Gesamteingabe ausdrücklich als überworfen markiert */
  bust?: boolean;
  /** In einem Schritt eingegeben (Trefferzahl) – wird auch in einem Schritt zurückgenommen */
  whole?: boolean;
}

export type Config = Record<string, string | number | boolean | number[]>;
export type Stats = Record<string, number>;

export interface GamePlayer {
  id: string;
  name: string;
  guest?: boolean;
}

export interface GameResult {
  winners: number[];
  ranking: number[];
  /** Endstand je Spieler, bereits formatiert */
  finals: string[];
  stats: Stats[];
}

export interface Game {
  id: string;
  mode: string;
  config: Config;
  players: GamePlayer[];
  visits: Visit[];
  /** Darts der laufenden Aufnahme */
  current: Dart[];
  status: 'active' | 'finished';
  createdAt: number;
  updatedAt: number;
  result?: GameResult;
}

export interface LogEntry {
  /** Index in game.visits */
  i: number;
  p: number;
  leg: number;
  set: number;
  round: number;
  darts?: Dart[];
  n: number;
  points: number;
  bust?: boolean;
  /** Kurzbeschreibung, wenn Punkte allein nicht aussagekräftig sind */
  note?: string;
  /** Stand nach der Aufnahme */
  after: string;
}

export interface Ctx<P = any, V = any> {
  game: Game;
  cfg: Config;
  n: number;
  active: number;
  /** Spieler, der das laufende Leg begonnen hat */
  starter: number;
  setStarter: number;
  round: number;
  /** Laufende Nummer im Satz bzw. Match */
  leg: number;
  set: number;
  legs: number[];
  sets: number[];
  data: P[];
  /** Zwischenspeicher der laufenden Aufnahme */
  v: V;
  darts: Dart[];
  /** Aufnahme ist mit dem letzten Dart abgeschlossen */
  done: boolean;
  log: LogEntry[];
  stats: Stats[];
  winners: number[] | null;
  notice: string | null;
  /** Zahl der gültig nachgespielten Aufnahmen */
  valid: number;
}

export interface PadChoice {
  label: string;
  sub?: string;
  /** Ein Dart oder eine ganze Aufnahme */
  dart?: Dart;
  visit?: Dart[];
}

export type InputSpec =
  | { kind: 'score' } // Gesamteingabe, umschaltbar auf Einzeldarts
  | { kind: 'board'; numbers: number[]; mults?: Mult[]; dead?: number[]; names?: Record<number, string> }
  | { kind: 'choices'; choices: PadChoice[] };

export interface OptionDef {
  key: string;
  label: string;
  hint?: string;
  type: 'choice' | 'stepper' | 'toggle';
  choices?: { v: string | number; l: string }[];
  min?: number;
  max?: number;
  /** Erlaubte Werte eines Steppers, falls nicht fortlaufend */
  values?: number[];
  format?: (v: number) => string;
  def: string | number | boolean;
  when?: (cfg: Config) => boolean;
}

export interface StatRow {
  label: string;
  value: string;
}

export interface PlayerView {
  main: string;
  sub?: string;
  out?: boolean;
}

export interface Mode<P = any, V = any> {
  id: string;
  name: string;
  tagline: string;
  rules: string;
  icon: string;
  minPlayers: number;
  maxPlayers: number;
  options: OptionDef[];
  initPlayer(ctx: Ctx<P, V>, i: number): P;
  begin?(ctx: Ctx<P, V>): V;
  /** Verarbeitet einen Dart. true = Aufnahme endet vorzeitig. */
  dart(ctx: Ctx<P, V>, d: Dart): boolean | void;
  /** Verarbeitet eine Gesamteingabe. */
  total?(ctx: Ctx<P, V>, visit: Visit): void;
  /** Abschluss der Aufnahme: Punkte eintragen, Leg/Spiel gewinnen. */
  end(ctx: Ctx<P, V>, e: LogEntry): void;
  canPlay?(ctx: Ctx<P, V>, i: number): boolean;
  /** Wird aufgerufen, sobald eine neue Runde beginnt. */
  roundStart?(ctx: Ctx<P, V>): void;
  /** Vergleich für die Rangliste (negativ = a vor b) */
  compare(ctx: Ctx<P, V>, a: number, b: number): number;
  view(ctx: Ctx<P, V>, i: number): PlayerView;
  target?(ctx: Ctx<P, V>): { label: string; hint?: string } | null;
  input(ctx: Ctx<P, V>): InputSpec;
  /** Untergruppe, innerhalb der Spiele vergleichbar sind (z. B. Startwert) */
  variant?(cfg: Config): string;
  /** Kurzbeschreibung der Einstellungen */
  summary(cfg: Config): string;
  /** Auswertung; funktioniert für ein einzelnes Spiel wie für summierte Statistiken */
  statRows(s: Stats): StatRow[];
  /** Plausibilität der Gesamteingabe */
  checkTotal?(ctx: Ctx<P, V>, total: number): TotalCheck;
  /** Zusätzliche Darstellung in der Spielansicht */
  board?: 'cricket';
}

export type TotalCheck =
  | { ok: true; kind: 'score' | 'bust' | 'checkout' }
  | { ok: false; reason: string };
