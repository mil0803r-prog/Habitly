export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());
export const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
export const startOfWeek = (d) => addDays(new Date(d.getFullYear(), d.getMonth(), d.getDate()), -((d.getDay() + 6) % 7));
export const sameDay = (a, b) => ymd(a) === ymd(b);
export const today = () => ymd(new Date());
export const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const fmt = (d, opts) => new Intl.DateTimeFormat('es', opts).format(d);
export const prettyDate = (s) => (s ? fmt(parseYmd(s), { day: 'numeric', month: 'short' }) : '');
export const monthGrid = (d) => {
  const first = startOfWeek(new Date(d.getFullYear(), d.getMonth(), 1));
  return Array.from({ length: 42 }, (_, i) => addDays(first, i));
};
/** Día en que cae una tarea: su hora programada o su fecha límite */
export const taskDay = (t) => (t.start_at ? ymd(new Date(t.start_at)) : t.due_date);
