import { History as HistoryIcon, Settings as SettingsIcon, Target, Users } from 'lucide-preact';
import { useEffect } from 'preact/hooks';
import { MODES } from './core/modes';
import { hideToast, useStore } from './data/store';
import { useRoute } from './router';
import { Home } from './screens/Home';
import { History } from './screens/History';
import { PlayerDetail, Players } from './screens/Players';
import { Play } from './screens/play/Play';
import { Settings } from './screens/Settings';
import { Setup } from './screens/Setup';

const TABS = [
  { path: '', label: 'Spielen', Icon: Target },
  { path: 'players', label: 'Spieler', Icon: Users },
  { path: 'history', label: 'Verlauf', Icon: HistoryIcon },
  { path: 'settings', label: 'Mehr', Icon: SettingsIcon },
];

function Screen({ route }: { route: string[] }) {
  const [a = '', b, c, d] = route;
  if (a === 'play' && b) return <Play id={b} edit={c === 'edit' ? Number(d) : undefined} />;
  if (a === 'setup' && MODES.some((m) => m.id === b)) return <Setup key={b} modeId={b} preset={c} />;
  if (a === 'players') return b ? <PlayerDetail key={b} id={b} /> : <Players />;
  if (a === 'history') return <History />;
  if (a === 'settings') return <Settings />;
  return <Home />;
}

export function App() {
  const { ready, storageError, toast } = useStore();
  const route = useRoute();
  const path = route.join('/');
  useEffect(() => scrollTo(0, 0), [path]);
  if (!ready) return null;
  const tab = TABS.some((t) => t.path === path) || (route[0] === 'players' && route.length > 1);
  return (
    <div class={tab ? 'shell' : ''}>
      {storageError && tab && (
        <p class="notice bad" role="alert" style={{ margin: '16px' }}>Der Browser lässt kein dauerhaftes Speichern zu. Spiele gehen beim Schließen verloren; privates Surfen beenden hilft meist.</p>
      )}
      <Screen route={route} />
      {tab && (
        <nav class="nav" aria-label="Hauptnavigation">
          {TABS.map(({ path: p, label, Icon }) => (
            <a key={p} href={`#/${p}`} aria-current={(route[0] ?? '') === p ? 'page' : undefined}><Icon size={24} aria-hidden="true" />{label}</a>
          ))}
        </nav>
      )}
      {toast && (
        <div class="toast" role="status" key={toast.id}>
          {toast.text}
          {toast.action && <button onClick={() => { toast.action!.run(); hideToast(); }}>{toast.action.label}</button>}
        </div>
      )}
    </div>
  );
}
