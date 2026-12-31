import { useLayoutEffect, useMemo, useState } from 'preact/hooks';
import { ArrowLeft, ListOrdered, SkipForward, Undo2, X } from 'lucide-preact';
import { addDart, addVisit, canUndo, endVisit, replaceVisit, replay, undo } from '../../core/engine';
import { FULL_BOARD } from '../../core/modes/x01';
import { getMode } from '../../core/modes';
import type { Dart, Game, InputSpec, Visit } from '../../core/types';
import { deleteGame, nameOf, saveGame, toast, updateSettings, useStore } from '../../data/store';
import { go } from '../../router';
import { Confirm, Segmented, Sheet } from '../../ui/components';
import { useWakeLock } from '../../ui/wakelock';
import { plural } from '../../ui/format';
import { Result } from '../Result';
import { BoardPad, ChoicePad, ScorePad } from './pads';
import { CricketBoard, Scoreboard } from './Scoreboard';
import { Log } from './Log';

export function Play({ id, edit }: { id: string; edit?: number }) {
  const { games } = useStore();
  const game = games.find((g) => g.id === id);
  if (!game || (edit !== undefined && !game.visits[edit]))
    return (
      <main class="page narrow empty">
        <p>Dieses Spiel gibt es nicht mehr.</p>
        <button class="btn" onClick={() => go('', true)}>Zur Übersicht</button>
      </main>
    );
  if (edit !== undefined) return <Table key={`edit-${edit}`} game={game} edit={edit} />;
  if (game.status === 'finished') return <Result game={game} />;
  return <Table key={game.id} game={game} />;
}

function Table({ game: stored, edit }: { game: Game; edit?: number }) {
  const { settings } = useStore();
  const editing = edit !== undefined;
  // Bei einer Korrektur wird die Aufnahme auf einer Kopie des damaligen Spielstands neu eingegeben.
  const [draft, setDraft] = useState<Game>(() => ({ ...stored, visits: stored.visits.slice(0, edit), current: [], status: 'active', result: undefined }));
  const game = editing ? draft : stored;
  const mode = getMode(game.mode);
  const ctx = useMemo(() => replay(game), [game]);
  const [typed, setTyped] = useState('');
  const [sheet, setSheet] = useState<'log' | 'discard' | null>(null);
  const [pending, setPending] = useState<{ game: Game; dropped: number } | null>(null);
  useWakeLock(settings.wakeLock);

  const back = () => (history.length > 1 ? history.back() : go(`play/${game.id}`, true));
  const applyEdit = (next: Game) => {
    saveGame(next);
    toast('Aufnahme korrigiert');
    back();
  };

  const commit = (next: Game) => {
    setTyped('');
    if (settings.haptics) navigator.vibrate?.(12);
    if (editing) {
      if (next.visits.length <= edit) return setDraft(next);
      const { p: _p, ...visit } = next.visits[edit];
      const res = replaceVisit(stored, edit, visit);
      return res.dropped ? setPending(res) : applyEdit(res.game);
    }
    if (next.status === 'active' && next.visits.length > game.visits.length) {
      const { notice } = replay({ ...next, current: [] });
      if (notice) toast(notice);
    }
    saveGame(next);
  };
  const onDart = (d: Dart) => commit(addDart(game, d));
  const onVisit = (v: Omit<Visit, 'p'>) => commit(addVisit(game, v));
  const undoable = editing ? game.current.length > 0 : canUndo(game);
  const onUndo = () => (typed ? setTyped('') : undoable && commit(undo(game)));

  // Layout-Effekt, damit Strg+Z nie mit einem veralteten Spielstand arbeitet
  useLayoutEffect(() => {
    const l = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        e.preventDefault();
        onUndo();
      }
    };
    addEventListener('keydown', l);
    return () => removeEventListener('keydown', l);
  });

  const raw = mode.input(ctx);
  // Angefangene Einzeldarts lassen sich nur als Einzeldarts fortsetzen.
  const perDart = raw.kind !== 'score' || settings.input === 'darts' || game.current.length > 0;
  const spec: InputSpec = raw.kind === 'score' && perDart ? { kind: 'board', numbers: FULL_BOARD } : raw;
  const wholeVisit = spec.kind === 'choices' && !!spec.choices[0]?.visit;
  const old = editing ? replay(stored).log[edit] : null;

  return (
    <main class="play">
      <header class="play-head">
        <button class="icon-btn" aria-label={editing ? 'Korrektur abbrechen' : 'Zur Übersicht'} onClick={() => (editing ? back() : go(''))}>
          {editing ? <X /> : <ArrowLeft />}
        </button>
        <h1 class="title ellipsis">
          {editing ? (
            <>Aufnahme korrigieren <span class="muted">· bisher {old?.bust && mode.id === 'x01' ? 'Bust' : old?.note ?? old?.points}</span></>
          ) : (
            <>{mode.name} <span class="muted">· {mode.summary(game.config)}</span></>
          )}
        </h1>
        {editing ? <span style={{ width: '48px' }} /> : (
          <button class="icon-btn" aria-label="Aufnahmen und Regeln" onClick={() => setSheet('log')}><ListOrdered /></button>
        )}
      </header>

      {mode.board === 'cricket'
        ? <div class="board"><CricketBoard ctx={ctx} mode={mode} /></div>
        : <Scoreboard ctx={ctx} mode={mode} typed={typed} perDart={perDart} />}
      <p class="sr" aria-live="polite">{nameOf(game.players[ctx.active])}, {mode.view(ctx, ctx.active).main}</p>

      <section class="input" aria-label="Eingabe">
        <div class="tools">
          <div class="side-slot">
            <button class="btn" disabled={!undoable && !typed} onClick={onUndo}><Undo2 size={20} /><span>Zurück</span></button>
          </div>
          {raw.kind === 'score' && (
            <Segmented
              label="Eingabeart" value={perDart ? 'darts' : 'visit'}
              choices={[{ v: 'visit', l: 'Aufnahme' }, { v: 'darts', l: 'Darts' }]}
              onChange={(v) => {
                if (v === 'visit' && game.current.length) return toast('Erst die angefangene Aufnahme beenden');
                setTyped('');
                updateSettings({ input: v });
              }}
            />
          )}
          <div class="side-slot">
            {perDart && !wholeVisit && (
              <button class="btn" title="Fehlende Darts als Fehlwürfe werten" onClick={() => commit(endVisit(game))}><span>Weiter</span><SkipForward size={20} /></button>
            )}
          </div>
        </div>
        {spec.kind === 'score' ? (
          <ScorePad key={game.visits.length} ctx={ctx} mode={mode} typed={typed} setTyped={setTyped} askDoubles={settings.askDoubles} onVisit={onVisit} />
        ) : spec.kind === 'board' ? (
          <BoardPad spec={spec} onDart={onDart} />
        ) : (
          <ChoicePad choices={spec.choices} onDart={onDart} onVisit={onVisit} />
        )}
      </section>

      {sheet === 'log' && (
        <Sheet title="Aufnahmen" onClose={() => setSheet(null)}>
          {ctx.log.length > 0 && <p class="small muted">Zum Korrigieren antippen.</p>}
          <Log ctx={ctx} newestFirst onEdit={(i) => { setSheet(null); go(`play/${game.id}/edit/${i}`); }} />
          <h2 style={{ marginTop: '12px' }}>Regeln</h2>
          <p class="muted">{mode.rules}</p>
          <button class="btn danger wide" onClick={() => setSheet('discard')}>Spiel verwerfen</button>
        </Sheet>
      )}
      {sheet === 'discard' && (
        <Confirm
          title="Spiel verwerfen?" action="Verwerfen" text="Der Spielstand wird gelöscht und zählt nicht für die Statistik. Zum Unterbrechen genügt der Pfeil oben links."
          onClose={() => setSheet(null)} onConfirm={() => { go('', true); deleteGame(game.id); }}
        />
      )}
      {pending && (
        <Confirm
          title="Spielverlauf ändert sich" action="Korrigieren" danger={false}
          text={`Durch die Korrektur endet das Leg oder Spiel an anderer Stelle. ${plural(pending.dropped, 'spätere Aufnahme entfällt', 'spätere Aufnahmen entfallen')}.`}
          onClose={() => { setPending(null); setDraft({ ...draft, current: [] }); }} onConfirm={() => applyEdit(pending.game)}
        />
      )}
    </main>
  );
}
