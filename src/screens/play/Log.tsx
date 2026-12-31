import { Pencil } from 'lucide-preact';
import { label } from '../../core/darts';
import type { Ctx, LogEntry } from '../../core/types';
import { nameOf } from '../../data/store';

/** Alle Aufnahmen, nach Legs gruppiert; Antippen öffnet die Korrektur. */
export function Log({ ctx, newestFirst, onEdit }: { ctx: Ctx; newestFirst?: boolean; onEdit: (i: number) => void }) {
  const groups: { key: string; title: string; items: LogEntry[] }[] = [];
  const sets = Number(ctx.cfg.sets ?? 1) > 1;
  const multi = sets || Number(ctx.cfg.legs ?? 1) > 1;
  for (const e of ctx.log) {
    const key = `${e.set}-${e.leg}`;
    if (groups.at(-1)?.key !== key) groups.push({ key, title: `${sets ? `Satz ${e.set} · ` : ''}Leg ${e.leg}`, items: [] });
    groups.at(-1)!.items.push(e);
  }
  if (newestFirst) {
    groups.reverse();
    groups.forEach((g) => g.items.reverse());
  }
  if (!ctx.log.length) return <p class="muted">Noch keine Aufnahme.</p>;
  return (
    <div class="list" style={{ flex: 'none' }}>
      {groups.map((g) => (
        <div key={g.key}>
          {multi && <div class="log-group">{g.title}</div>}
          {g.items.map((e) => (
            <button class="log-row" key={e.i} onClick={() => onEdit(e.i)} aria-label={`Aufnahme von ${nameOf(ctx.game.players[e.p])} korrigieren`}>
              <span class="ellipsis">
                <span>{nameOf(ctx.game.players[e.p])}</span>
                <span class="muted small"> {e.darts ? e.darts.map(label).join(' ') : e.note ?? ''}</span>
              </span>
              <span class="row" style={{ justifyContent: 'flex-end' }}>
                <span class="pts">{e.bust && ctx.game.mode === 'x01' ? 'Bust' : e.points}</span>
              </span>
              <span class="after">{e.after || <Pencil size={14} aria-hidden="true" />}</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
