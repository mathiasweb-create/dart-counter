import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ArrowLeft, Minus, Plus, X } from 'lucide-preact';
import type { StatRow } from '../core/types';
import { go } from '../router';

export function PageHead({ title, back, children }: { title: string; back?: string; children?: ComponentChildren }) {
  return (
    <header class="page-head">
      {back !== undefined && (
        <button class="icon-btn back" aria-label="Zurück" onClick={() => go(back)}><ArrowLeft /></button>
      )}
      <h1 class="grow ellipsis">{title}</h1>
      {children}
    </header>
  );
}

export function Segmented<T extends string | number>(props: {
  label: string; value: T; choices: { v: T; l: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div class="seg" role="radiogroup" aria-label={props.label}>
      {props.choices.map((c) => (
        <button type="button" role="radio" key={c.v} aria-checked={c.v === props.value} onClick={() => props.onChange(c.v)}>{c.l}</button>
      ))}
    </div>
  );
}

export function Stepper({ label, value, min, max, onChange, format = String }: {
  label: string; value: number; min: number; max: number; onChange: (v: number) => void; format?: (v: number) => string;
}) {
  return (
    <div class="stepper" role="group" aria-label={label}>
      <button type="button" class="icon-btn" aria-label={`${label} verringern`} disabled={value <= min} onClick={() => onChange(value - 1)}><Minus size={20} /></button>
      <output class="num">{format(value)}</output>
      <button type="button" class="icon-btn" aria-label={`${label} erhöhen`} disabled={value >= max} onClick={() => onChange(value + 1)}><Plus size={20} /></button>
    </div>
  );
}

export function Switch({ label, value, onChange, disabled }: { label: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <button type="button" class="switch" role="switch" aria-label={label} aria-checked={value} disabled={disabled} onClick={() => onChange(!value)} />;
}

export function Sheet({ title, onClose, children, full }: { title: string; onClose: () => void; children: ComponentChildren; full?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      class={full ? 'full' : undefined}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      // Ohne vorherige Eingabe im Dialog schließt der Browser direkt, ohne „cancel“ zu melden
      onClose={onClose}
      onClick={(e) => !full && e.target === ref.current && onClose()}
    >
      <div class="sheet-head">
        <h2>{title}</h2>
        <button class="icon-btn" aria-label="Schließen" onClick={onClose}><X /></button>
      </div>
      <div class="sheet-body stack">{children}</div>
    </dialog>
  );
}

export function Confirm({ title, text, action, onConfirm, onClose, danger = true }: {
  title: string; text: string; action: string; onConfirm: () => void; onClose: () => void; danger?: boolean;
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      <p class="muted">{text}</p>
      <div class="actions">
        <button class="btn" onClick={onClose}>Abbrechen</button>
        <button class={`btn ${danger ? 'danger' : 'primary'}`} onClick={onConfirm}>{action}</button>
      </div>
    </Sheet>
  );
}

export function NameForm({ initial = '', action, validate, onSubmit, children }: {
  initial?: string; action: string; validate: (name: string) => string | null; onSubmit: (name: string) => void; children?: (name: string, reset: () => void) => ComponentChildren;
}) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const reset = () => setName('');
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const problem = name.trim() ? validate(name) : 'Bitte einen Namen eingeben.';
        setError(problem);
        if (problem) return;
        onSubmit(name);
        reset();
      }}
    >
      <input
        class="field" value={name} maxLength={24} placeholder="Name" aria-label="Name" autocomplete="off" autocapitalize="words" enterkeyhint="done"
        aria-invalid={!!error} onInput={(e) => { setName(e.currentTarget.value); setError(null); }}
      />
      {error && <p role="alert" class="small" style={{ color: 'var(--danger)' }}>{error}</p>}
      <div class="row">
        <button class="btn grow">{action}</button>
        {children?.(name, () => { reset(); setError(null); })}
      </div>
    </form>
  );
}

export function StatList({ rows }: { rows: StatRow[] }) {
  return (
    <div class="table-wrap">
      <table><tbody>{rows.map((r) => <tr key={r.label}><th scope="row">{r.label}</th><td>{r.value}</td></tr>)}</tbody></table>
    </div>
  );
}
