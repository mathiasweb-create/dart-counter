import { ChevronRight, Play } from 'lucide-preact';
import { replay } from '../core/engine';
import { MODES, getMode } from '../core/modes';
import { nameOf, useStore } from '../data/store';
import { go } from '../router';
import { ModeIcon } from '../ui/icons';

export function Home() {
  const { games } = useStore();
  const open = games.filter((g) => g.status === 'active').slice(0, 3);
  return (
    <main class="page">
      <header class="page-head"><h1>Dart Counter</h1></header>
      {open.length > 0 && (
        <div class="stack" style={{ marginBottom: '24px' }}>
          {open.map((g, k) => {
            const mode = getMode(g.mode);
            const ctx = replay(g);
            return (
              <a key={g.id} class={k ? 'item card' : 'resume'} href={`#/play/${g.id}`}>
                <Play size={24} aria-hidden="true" />
                <span class="grow">
                  <strong class="ellipsis" style={{ display: 'block' }}>{mode.name} fortsetzen</strong>
                  <span class="muted small num ellipsis" style={{ display: 'block' }}>
                    {g.players.map((p, i) => `${nameOf(p)} ${mode.view(ctx, i).main}`).join(' · ')}
                  </span>
                </span>
                <ChevronRight aria-hidden="true" />
              </a>
            );
          })}
        </div>
      )}
      <section class="x01" aria-label="X01">
        <div class="row"><ModeIcon icon="target" /><h2>X01</h2></div>
        <div class="x01-starts">
          {[301, 501, 701, 901].map((v) => <button key={v} class="num" onClick={() => go(`setup/x01/${v}`)}>{v}</button>)}
        </div>
      </section>
      <nav class="modes" aria-label="Weitere Spielmodi">
        {MODES.filter((m) => m.id !== 'x01').map((m) => (
          <a class="item" key={m.id} href={`#/setup/${m.id}`}>
            <ModeIcon icon={m.icon} />
            <span class="grow">
              <strong class="ellipsis" style={{ display: 'block', fontWeight: 600 }}>{m.name}</strong>
              <span class="muted small ellipsis" style={{ display: 'block' }}>{m.tagline}</span>
            </span>
          </a>
        ))}
      </nav>
    </main>
  );
}
