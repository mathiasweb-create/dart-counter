const day = new Intl.DateTimeFormat('de-AT', { day: 'numeric', month: 'short', year: 'numeric' });
const time = new Intl.DateTimeFormat('de-AT', { hour: '2-digit', minute: '2-digit' });

export function when(ts: number): string {
  const d = new Date(ts);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (ts >= start.getTime()) return `Heute, ${time.format(d)}`;
  if (ts >= start.getTime() - 86400000) return `Gestern, ${time.format(d)}`;
  return day.format(d);
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
