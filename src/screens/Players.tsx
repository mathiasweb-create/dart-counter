import { useMemo, useState } from 'preact/hooks';
import { ChevronRight, Pencil, Trash2, UserPlus } from 'lucide-preact';
import { gameStats, isWin } from '../core/development';
import { mergeStats } from '../core/engine';
import { MODES } from '../core/modes';
import type { Game } from '../core/types';
import { deletePlayer, nameTaken, savePlayer, useStore } from '../data/store';
import { go } from '../router';
import { Confirm, NameForm, PageHead, Sheet, StatList } from '../ui/components';
import { plural } from '../ui/format';
import { Development } from './Development';
import { GameList } from './History';

const gamesOf = (games: Game[], id: string) => games.filter((g) => g.status === 'finished' && g.players.some((p) => p.id === id));
const won = (g: Game, id: string) => g.players.length > 1 && isWin(g, g.players.findIndex((p) => p.id === id));

export function Players() {
  const { players, games } = useStore();
  const [adding, setAdding] = useState(false);
  return (
    <main class="page narrow">
      <PageHead title="Spieler">
        {players.length > 0 && <button class="icon-btn" aria-label="Spieler anlegen" onClick={() => setAdding(true)}><UserPlus /></button>}
      </PageHead>
      {players.length ? (
        <div class="list">
          {players.map((p) => {
            const own = gamesOf(games, p.id);
            return (
              <a class="item" key={p.id} href={`#/players/${p.id}`}>
                <span class="grow">
                  <strong class="ellipsis" style={{ display: 'block', fontWeight: 600 }}>{p.name}</strong>
                  <span class="muted small">{plural(own.length, 'Spiel', 'Spiele')} · {plural(own.filter((g) => won(g, p.id)).length, 'Sieg', 'Siege')}</span>
                </span>
                <ChevronRight size={20} aria-hidden="true" class="muted" />
              </a>
            );
          })}
        </div>
      ) : (
        <div class="empty">
          <p>Gespeicherte Spieler sammeln Statistiken über alle Spiele.</p>
          <button class="btn primary" onClick={() => setAdding(true)}><UserPlus size={20} />Spieler anlegen</button>
        </div>
      )}
      {adding && (
        <Sheet title="Spieler anlegen" onClose={() => setAdding(false)}>
          <NameForm action="Speichern" validate={(n) => (nameTaken(n) ? 'Diesen Namen gibt es schon.' : null)} onSubmit={(n) => { savePlayer(n); setAdding(false); }} />
        </Sheet>
      )}
    </main>
  );
}

export function PlayerDetail({ id }: { id: string }) {
  const { players, games } = useStore();
  const player = players.find((p) => p.id === id);
  const own = useMemo(() => gamesOf(games, id), [games, id]);
  const played = MODES.filter((m) => own.some((g) => g.mode === m.id));
  const [picked, setPicked] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'edit' | 'delete' | null>(null);
  const mode = played.find((m) => m.id === picked) ?? played[0];
  const inMode = useMemo(() => own.filter((g) => g.mode === mode?.id), [own, mode]);
  if (!player)
    return <main class="page narrow empty"><p>Diesen Spieler gibt es nicht mehr.</p><button class="btn" onClick={() => go('players', true)}>Zu den Spielern</button></main>;

  const versus = inMode.filter((g) => g.players.length > 1);
  const wins = versus.filter((g) => won(g, id)).length;
  const rows = mode ? mode.statRows(mergeStats(inMode.map((g) => gameStats(g, g.players.findIndex((p) => p.id === id))))) : [];

  return (
    <main class="page narrow">
      <PageHead title={player.name} back="players">
        <button class="icon-btn" aria-label="Umbenennen" onClick={() => setSheet('edit')}><Pencil size={20} /></button>
        <button class="icon-btn" aria-label="Löschen" onClick={() => setSheet('delete')}><Trash2 size={20} /></button>
      </PageHead>
      {mode ? (
        <>
          {played.length > 1 && (
            <div class="scroll-x" role="group" aria-label="Spielmodus">
              {played.map((m) => <button key={m.id} class="chip" aria-pressed={m.id === mode.id} onClick={() => setPicked(m.id)}>{m.name}</button>)}
            </div>
          )}
          <dl class="key-stats num">
            {rows.slice(0, 3).map((r) => <div key={r.label}><dt>{r.label}</dt><dd>{r.value.replace(' Treffer', '')}</dd></div>)}
          </dl>
          <Development key={id} games={inMode} playerId={id} mode={mode} modes={played} onMode={setPicked} />
          <div class="section"><StatList rows={[
            { label: 'Spiele', value: String(inMode.length) },
            ...(versus.length ? [{ label: 'Siege gegen andere', value: `${wins} / ${versus.length}` }] : []),
            ...rows.slice(3),
          ]} /></div>
          <section class="section"><h2>Letzte Spiele</h2><GameList games={inMode.slice(0, 10)} /></section>
        </>
      ) : (
        <div class="empty">
          <p>Noch kein beendetes Spiel. Statistiken erscheinen nach dem ersten.</p>
          <button class="btn primary" onClick={() => go('')}>Spiel wählen</button>
        </div>
      )}
      {sheet === 'edit' && (
        <Sheet title="Umbenennen" onClose={() => setSheet(null)}>
          <NameForm initial={player.name} action="Speichern" validate={(n) => (nameTaken(n, id) ? 'Diesen Namen gibt es schon.' : null)} onSubmit={(n) => { savePlayer(n, id); setSheet(null); }} />
        </Sheet>
      )}
      {sheet === 'delete' && (
        <Confirm title={`${player.name} löschen?`} action="Löschen" text="Die Statistik geht verloren. Gemeinsame Spiele bleiben im Verlauf der anderen erhalten."
          onClose={() => setSheet(null)} onConfirm={() => { go('players', true); deletePlayer(id); }} />
      )}
    </main>
  );
}
