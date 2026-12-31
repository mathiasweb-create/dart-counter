import { useMemo, useState } from 'preact/hooks';
import { ArrowLeft, RotateCcw, Trash2, Undo2 } from 'lucide-preact';
import { rematch, replay, undo } from '../core/engine';
import { getMode } from '../core/modes';
import type { Game } from '../core/types';
import { deleteGame, nameOf, saveGame, useStore } from '../data/store';
import { go } from '../router';
import { Confirm } from '../ui/components';
import { when } from '../ui/format';
import { Log } from './play/Log';

export function winnerText(game: Game): string {
  const { winners } = game.result!;
  return winners.map((i) => nameOf(game.players[i])).join(' und ');
}

export function Result({ game }: { game: Game }) {
  useStore();
  const [ask, setAsk] = useState(false);
  const mode = getMode(game.mode);
  const ctx = useMemo(() => replay(game), [game]);
  const { ranking, winners, finals } = game.result!;
  const { stats } = ctx;
  const solo = game.players.length === 1;
  const draw = winners.length > 1;
  const columns = ranking.map((i) => ({ i, rows: new Map(mode.statRows(stats[i]).map((r) => [r.label, r.value])) }));
  const labels = [...new Set(columns.flatMap((c) => [...c.rows.keys()]))];
  const caption = Number(game.config.sets ?? 1) > 1 ? 'Sätze' : Number(game.config.legs ?? 1) > 1 ? 'Legs' : 'Endstand';

  return (
    <main class="page narrow">
      <header class="page-head">
        <button class="icon-btn back" aria-label="Zurück" onClick={() => (history.length > 1 ? history.back() : go(''))}><ArrowLeft /></button>
        <h1 class="grow ellipsis" style={{ fontSize: '1.25rem' }}>{mode.name}</h1>
        <button class="icon-btn" aria-label="Spiel löschen" onClick={() => setAsk(true)}><Trash2 size={20} /></button>
      </header>

      <section class="winner">
        <span class="muted">{solo ? 'Beendet' : draw ? 'Unentschieden' : 'Gewonnen'}</span>
        <strong>{winnerText(game)}</strong>
        <span class="muted">{mode.summary(game.config)} · {when(game.updatedAt)}</span>
      </section>

      <div class="actions">
        <button class="btn primary large" onClick={() => { const g = rematch(game); saveGame(g); go(`play/${g.id}`, true); }}><RotateCcw size={20} />Revanche</button>
        <button class="btn large" onClick={() => go('')}>Fertig</button>
      </div>

      <section class="section">
        <h2>Auswertung</h2>
        <div class="table-wrap">
          <table>
            {!solo && <thead><tr><th><span class="sr">Wert</span></th>{columns.map((c) => <th scope="col" key={c.i}>{nameOf(game.players[c.i])}</th>)}</tr></thead>}
            <tbody>
              <tr class="lead"><th scope="row">{caption}</th>{columns.map((c) => <td key={c.i}>{finals[c.i]}</td>)}</tr>
              {labels.map((l) => <tr key={l}><th scope="row">{l}</th>{columns.map((c) => <td key={c.i}>{c.rows.get(l) ?? '–'}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      </section>

      <section class="section">
        <div class="row" style={{ marginBottom: '12px' }}>
          <h2 class="grow">Aufnahmen</h2>
          <button class="btn" onClick={() => { const g = undo(game); saveGame(g); go(`play/${g.id}`, true); }}><Undo2 size={20} />Letzte zurücknehmen</button>
        </div>
        <Log ctx={ctx} onEdit={(i) => go(`play/${game.id}/edit/${i}`)} />
      </section>

      {ask && (
        <Confirm title="Spiel löschen?" action="Löschen" text="Das Spiel verschwindet aus dem Verlauf und aus allen Statistiken."
          onClose={() => setAsk(false)} onConfirm={() => { go('history', true); deleteGame(game.id); }} />
      )}
    </main>
  );
}
