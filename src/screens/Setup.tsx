import { useState } from 'preact/hooks';
import { ArrowUp, CircleHelp, Shuffle, UserPlus, X } from 'lucide-preact';
import { createGame, defaultConfig, uid } from '../core/engine';
import { getMode } from '../core/modes';
import { drawNumbers } from '../core/modes/killer';
import type { Config, GamePlayer, OptionDef } from '../core/types';
import { cleanName, getState, nameTaken, saveGame, savePlayer, updateSettings, useStore } from '../data/store';
import { go } from '../router';
import { NameForm, PageHead, Segmented, Sheet, Stepper, Switch } from '../ui/components';

function Option({ o, cfg, set }: { o: OptionDef; cfg: Config; set: (v: string | number | boolean) => void }) {
  const v = cfg[o.key] as never;
  const text = <div><div class="opt-label">{o.label}</div>{o.hint && <div class="small muted">{o.hint}</div>}</div>;
  if (o.type === 'choice')
    return <div class="opt">{text}<Segmented label={o.label} value={v} choices={o.choices!} onChange={set} /></div>;
  if (o.type === 'toggle') return <div class="opt inline">{text}<Switch label={o.label} value={v} onChange={set} /></div>;
  const list = o.values;
  return (
    <div class="opt inline">
      {text}
      {list
        ? <Stepper label={o.label} value={list.indexOf(v)} min={0} max={list.length - 1} onChange={(i) => set(list[i])} format={(i) => (o.format ?? String)(list[i])} />
        : <Stepper label={o.label} value={v} min={o.min!} max={o.max!} onChange={set} />}
    </div>
  );
}

export function Setup({ modeId, preset }: { modeId: string; preset?: string }) {
  const { players, settings } = useStore();
  const mode = getMode(modeId);
  const isKiller = mode.id === 'killer';

  const [cfg, setCfg] = useState<Config>(() => {
    const base = { ...defaultConfig(mode), ...getState().settings.lastConfig[mode.id] };
    return preset ? { ...base, start: Number(preset) } : base;
  });
  const [line, setLine] = useState<GamePlayer[]>(() =>
    getState().settings.lastPlayers
      .flatMap((id) => getState().players.find((p) => p.id === id) ?? [])
      .slice(0, mode.maxPlayers).map(({ id, name }) => ({ id, name })));
  const [numbers, setNumbers] = useState<number[]>(() => drawNumbers(mode.maxPlayers));
  const [sheet, setSheet] = useState<'player' | 'rules' | null>(null);

  const full = line.length >= mode.maxPlayers;
  const missing = mode.minPlayers - line.length;
  const toggle = (p: GamePlayer) =>
    setLine(line.some((x) => x.id === p.id) ? line.filter((x) => x.id !== p.id) : full ? line : [...line, { id: p.id, name: p.name }]);
  const add = (p: GamePlayer) => {
    setLine((l) => (l.length >= mode.maxPlayers ? l : [...l, p]));
    setSheet(null);
  };
  const addGuest = (name: string) => {
    let n = 1;
    while (line.some((p) => p.name === `Gast ${n}`)) n++;
    add({ id: `guest-${uid()}`, name: cleanName(name) || `Gast ${n}`, guest: true });
  };
  const shuffle = () => {
    const a = [...line];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    setLine(a);
  };
  const setNumber = (i: number, v: number) => {
    // Zahlen bleiben eindeutig: Ist sie vergeben, wird getauscht.
    const next = [...numbers];
    const other = next.indexOf(v);
    if (other >= 0) next[other] = next[i];
    next[i] = v;
    setNumbers(next);
  };

  const start = () => {
    updateSettings({
      lastConfig: { ...settings.lastConfig, [mode.id]: cfg },
      lastPlayers: line.filter((p) => !p.guest).map((p) => p.id),
    });
    const config: Config = { ...cfg, seed: Math.floor(Math.random() * 1e9) };
    if (isKiller) config.numbers = numbers.slice(0, line.length);
    const game = createGame(mode, config, line);
    saveGame(game);
    go(`play/${game.id}`, true);
  };

  const ready = missing <= 0;
  return (
    <main class="page narrow" style={{ maxWidth: '960px' }}>
      <PageHead title={mode.name} back="">
        <button class="icon-btn" aria-label="Regeln" onClick={() => setSheet('rules')}><CircleHelp /></button>
      </PageHead>
      <div class="setup">
        <section>
          <div class="row" style={{ marginBottom: '12px', minHeight: '48px' }}>
            <h2 class="grow">Spieler</h2>
            {line.length > 1 && <button class="icon-btn" aria-label="Reihenfolge mischen" onClick={shuffle}><Shuffle size={20} /></button>}
          </div>
          {line.length > 0 && (
            <ol class="list lineup" style={{ marginBottom: '12px' }}>
              {line.map((p, i) => (
                <li class="item" key={p.id}>
                  <span class="pos num">{i + 1}</span>
                  <span class="grow ellipsis" style={{ fontWeight: 600 }}>{p.name}</span>
                  {isKiller && (
                    <select class="field num" aria-label={`Zahl von ${p.name}`} value={numbers[i]} onChange={(e) => setNumber(i, Number(e.currentTarget.value))}>
                      {Array.from({ length: 20 }, (_, k) => <option key={k} value={k + 1}>{k + 1}</option>)}
                    </select>
                  )}
                  {i > 0 && (
                    <button class="icon-btn" aria-label={`${p.name} nach vorne`} onClick={() => { const a = [...line]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; setLine(a); }}><ArrowUp size={20} /></button>
                  )}
                  <button class="icon-btn" aria-label={`${p.name} entfernen`} onClick={() => toggle(p)}><X size={20} /></button>
                </li>
              ))}
            </ol>
          )}
          <div class="chips">
            {players.filter((p) => !line.some((x) => x.id === p.id)).map((p) => (
              <button key={p.id} class="chip" disabled={full} onClick={() => toggle(p)}><span class="ellipsis">{p.name}</span></button>
            ))}
            <button class="chip" disabled={full} onClick={() => setSheet('player')}><UserPlus size={18} />Hinzufügen</button>
          </div>
          {full && <p class="small muted" style={{ marginTop: '8px' }}>Höchstens {mode.maxPlayers} Spieler.</p>}
        </section>
        <section>
          <h2 style={{ marginBottom: '12px', minHeight: '48px', display: 'flex', alignItems: 'center' }}>Einstellungen</h2>
          <div class="list">
            {mode.options.filter((o) => o.when?.(cfg) ?? true).map((o) => <Option key={o.key} o={o} cfg={cfg} set={(v) => setCfg({ ...cfg, [o.key]: v })} />)}
          </div>
        </section>
      </div>
      <div class="start-bar">
        <button class="btn primary large wide" disabled={!ready} onClick={start}>
          {ready ? 'Spiel starten' : missing === 1 ? (line.length ? 'Noch 1 Spieler wählen' : 'Spieler wählen') : `Noch ${missing} Spieler wählen`}
        </button>
      </div>
      {sheet === 'rules' && <Sheet title={mode.name} onClose={() => setSheet(null)}><p>{mode.rules}</p></Sheet>}
      {sheet === 'player' && (
        <Sheet title="Spieler hinzufügen" onClose={() => setSheet(null)}>
          <NameForm action="Speichern" validate={(n) => (nameTaken(n) ? 'Diesen Namen gibt es schon.' : null)} onSubmit={(n) => { const { id, name } = savePlayer(n); add({ id, name }); }}>
            {(name) => <button type="button" class="btn grow" onClick={() => addGuest(name)}>Als Gast</button>}
          </NameForm>
          <p class="small muted">Gäste spielen nur dieses Spiel mit und haben keine Statistik.</p>
        </Sheet>
      )}
    </main>
  );
}
