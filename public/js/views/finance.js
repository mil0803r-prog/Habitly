import { h } from '../dom.js';
import { state } from '../store.js';
import { editTransaction } from '../editors.js';
import { header, empty, catDot } from '../ui.js';
import { ymd, addMonths, fmt, prettyDate } from '../dates.js';

let month = new Date();
const money = (n) => new Intl.NumberFormat(state.user.currency === 'PEN' ? 'es-PE' : 'es-CO', { style: 'currency', currency: state.user.currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: ['COP', 'CLP'].includes(state.user.currency) ? 0 : 2 }).format(n);
const sum = (list, type) => list.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0);
const ofMonth = (d) => state.transactions.filter((t) => t.date.startsWith(ymd(d).slice(0, 7)));

export function financeView() {
  const root = h('section');
  const draw = () => {
    const list = ofMonth(month).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    const inc = sum(list, 'ingreso'), out = sum(list, 'gasto');
    const months = Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5));
    const data = months.map((m) => ({ m, inc: sum(ofMonth(m), 'ingreso'), out: sum(ofMonth(m), 'gasto') }));
    const max = Math.max(1, ...data.flatMap((d) => [d.inc, d.out]));
    const bar = (cls, v, label) => h(`i.${cls}`, { style: { '--h': `${(v / max) * 100}%` }, title: `${label}: ${money(v)}` });
    root.replaceChildren(
      header('Flujo de dinero',
        h('button.icon', { onclick: () => { month = addMonths(month, -1); draw(); }, 'aria-label': 'Mes anterior' }, '‹'),
        h('b', {}, fmt(month, { month: 'long', year: 'numeric' })),
        h('button.icon', { onclick: () => { month = addMonths(month, 1); draw(); }, 'aria-label': 'Mes siguiente' }, '›'),
        h('button.btn', { onclick: () => editTransaction({}, 'ingreso') }, '+ Ingreso'),
        h('button.btn.ghost', { onclick: () => editTransaction({}, 'gasto') }, '+ Gasto')),
      h('div.stats', {}, [['Ingresos', inc, 'pos'], ['Gastos', out, 'neg'], ['Balance', inc - out, inc >= out ? 'pos' : 'neg']]
        .map(([label, n, cls]) => h(`div.stat.${cls}`, {}, h('b', {}, money(n)), h('span', {}, label)))),
      h('div.card', {},
        h('div.legend', {}, h('span.in', {}, 'Ingresos'), h('span.out', {}, 'Gastos')),
        h('div.chart', {}, data.map((d) => h('div.group', {}, h('div.bars', {}, bar('in', d.inc, 'Ingresos'), bar('out', d.out, 'Gastos')), h('small', {}, fmt(d.m, { month: 'short' })))))),
      h('div.card', {}, list.length ? list.map((t) => h('button.tx', { onclick: () => editTransaction(t) },
        catDot(t.category), h('span', {}, t.concept), h('small', {}, prettyDate(t.date)),
        h(`b.${t.type === 'ingreso' ? 'pos' : 'neg'}`, {}, `${t.type === 'ingreso' ? '+' : '−'}${money(t.amount)}`)))
        : empty('coins', 'Sin movimientos este mes', 'Registra lo que entra y lo que sale para ver tu flujo.')));
  };
  draw();
  return root;
}
