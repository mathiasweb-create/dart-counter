import { useState } from 'preact/hooks';
import { MODES, getMode } from '../core/modes';
import type { Game } from '../core/types';
import { nameOf, useStore } from '../data/store';
import { go } from '../router';
import { ModeIcon } from '../ui/icons';
import { PageHead } from '../ui/components';
import { when } from '../ui/format';

export function GameList({ games }: { games: Game[] }) {
  return (
    <div class="list">
      {games.map((g) => {
        const mode = getMode(g.mode);
        const r = g.result;
        const order = r?.ranking ?? g.players.map((_, i) => i);
        return (
          <a class="item" key={g.id} href={`#/play/${g.id}`}>
            <ModeIcon icon={mode.icon} />
            <span class="grow">
              <span class="ellipsis num" style={{ display: 'block' }}>
                {order.map((i, k) => (
                  <span key={i} style={{ fontWeight: r?.winners.includes(i) ? 650 : 400 }}>
                    {k > 0 && ' · '}{nameOf(g.players[i])}{r && ` ${r.finals[i]}`}
                  </span>
                ))}
              </span>
              <span class="muted small ellipsis" style={{ display: 'block' }}>{mode.name} · {r ? when(g.updatedAt) : 'läuft noch'}</span>
            </span>
          </a>
        );
      })}
    </div>
  );
}

const PAGE = 50;

export function History() {
  const { games } = useStore();
  const [filter, setFilter] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const modes = MODES.filter((m) => games.some((g) => g.mode === m.id));
  const list = games.filter((g) => !filter || g.mode === filter);
  return (
    <main class="page narrow">
      <PageHead title="Verlauf" />
      {modes.length > 1 && (
        <div class="scroll-x" role="group" aria-label="Filter" style={{ marginBottom: '16px' }}>
          <button class="chip" aria-pressed={!filter} onClick={() => setFilter('')}>Alle</button>
          {modes.map((m) => <button key={m.id} class="chip" aria-pressed={filter === m.id} onClick={() => setFilter(m.id)}>{m.name}</button>)}
        </div>
      )}
      {list.length ? <GameList games={list.slice(0, limit)} /> : (
        <div class="empty">
          <p>Hier erscheinen alle Spiele mit Auswertung.</p>
          <button class="btn primary" onClick={() => go('')}>Spiel wählen</button>
        </div>
      )}
      {list.length > limit && <button class="btn wide" style={{ marginTop: '12px' }} onClick={() => setLimit(limit + PAGE)}>Ältere anzeigen</button>}
    </main>
  );
}
