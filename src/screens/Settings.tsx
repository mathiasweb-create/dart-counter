import { useRef, useState } from 'preact/hooks';
import { Download, Share, Trash2, Upload } from 'lucide-preact';
import { exportData, importData, toast, updateSettings, useStore, wipe, type Settings as S } from '../data/store';
import { Confirm, PageHead, Switch } from '../ui/components';
import { canPrompt, isInstalled, isIos, promptInstall, useInstall } from '../pwa';
import { plural } from '../ui/format';

async function backup() {
  const name = `dart-counter-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([exportData()], name, { type: 'application/json' });
  // Installierte iOS-Apps können nicht herunterladen, aber teilen
  if (isIos && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('Teilen nicht möglich');
    }
    return;
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast('Sicherung gespeichert');
}

export function Settings() {
  const { settings, games, players } = useStore();
  useInstall();
  const [ask, setAsk] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const row = (key: keyof Pick<S, 'askDoubles' | 'wakeLock' | 'haptics'>, label: string, hint: string) => (
    <div class="opt inline">
      <div><div class="opt-label">{label}</div><div class="small muted">{hint}</div></div>
      <Switch label={label} value={settings[key]} onChange={(v) => updateSettings({ [key]: v })} />
    </div>
  );
  return (
    <main class="page narrow">
      <PageHead title="Einstellungen" />
      <div class="list">
        {row('askDoubles', 'Darts auf Doppel abfragen', 'Für die Checkout-Quote bei Eingabe ganzer Aufnahmen')}
        {row('wakeLock', 'Bildschirm anlassen', 'Solange ein Spiel geöffnet ist')}
        {'vibrate' in navigator && row('haptics', 'Vibration', 'Kurze Rückmeldung bei jeder Eingabe')}
      </div>

      {!isInstalled() && (
        <section class="section">
          <h2>App installieren</h2>
          {canPrompt() ? (
            <button class="btn primary wide" onClick={promptInstall}><Download size={20} />Installieren</button>
          ) : (
            <p class="muted">
              {isIos ? <>In Safari auf <Share size={18} style={{ verticalAlign: '-3px' }} aria-label="Teilen" /> tippen und „Zum Home-Bildschirm“ wählen. Danach läuft die App im Vollbild und ohne Internet.</>
                : 'Im Browsermenü „App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen. Danach läuft die App im eigenen Fenster und ohne Internet.'}
            </p>
          )}
        </section>
      )}

      <section class="section">
        <h2>Daten</h2>
        <p class="muted small" style={{ marginBottom: '12px' }}>
          {plural(players.length, 'Spieler', 'Spieler')} und {plural(games.length, 'Spiel', 'Spiele')}, nur auf diesem Gerät gespeichert.
        </p>
        <div class="list">
          <button class="item" onClick={backup}><Download size={20} />Sicherung erstellen</button>
          <button class="item" onClick={() => input.current?.click()}><Upload size={20} />Sicherung einspielen</button>
          <button class="item" style={{ color: 'var(--danger)' }} onClick={() => setAsk(true)}><Trash2 size={20} />Alles löschen</button>
        </div>
        <input
          ref={input} type="file" accept="application/json,.json" hidden aria-label="Sicherungsdatei"
          onChange={async (e) => {
            const el = e.currentTarget;
            const file = el.files?.[0];
            if (!file) return;
            try {
              const r = await importData(await file.text());
              toast(`${plural(r.players, 'Spieler', 'Spieler')} und ${plural(r.games, 'Spiel', 'Spiele')} übernommen`);
            } catch (err) {
              toast((err as Error).message);
            }
            el.value = '';
          }}
        />
      </section>
      <p class="muted small" style={{ marginTop: '24px' }}>Version {__VERSION__}</p>
      {ask && (
        <Confirm title="Alles löschen?" action="Alles löschen" text="Spieler, Spiele, Statistiken und Einstellungen werden von diesem Gerät entfernt. Das lässt sich nur mit einer Sicherung rückgängig machen."
          onClose={() => setAsk(false)} onConfirm={async () => { await wipe(); setAsk(false); toast('Alles gelöscht'); }} />
      )}
    </main>
  );
}
