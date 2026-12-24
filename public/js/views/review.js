import { h } from '../dom.js';
import { state, createItem } from '../store.js';
import { run, header, toast } from '../ui.js';
import { ymd, addDays, startOfWeek, prettyDate, taskDay } from '../dates.js';

let offset = 0;
export function reviewView() {
  const root = h('section');
  const draw = () => {
    const start = addDays(startOfWeek(new Date()), offset * 7);
    const from = ymd(start), to = ymd(addDays(start, 6));
    const inWeek = (d) => d && d >= from && d <= to;
    const saved = state.reviews.find((r) => r.week_start === from) || {};
    const doneTasks = state.tasks.filter((t) => t.completed_at && inWeek(ymd(new Date(t.completed_at))));
    const pending = state.tasks.filter((t) => t.status !== 'done' && inWeek(taskDay(t))).length;
    const habits = state.habit_logs.filter((l) => inWeek(l.date)).length;
    const focus = state.pomodoros.filter((p) => inWeek(p.date)).reduce((s, p) => s + p.minutes, 0);
    const area = (name, label) => h('label.field', {}, h('span', {}, label), h('textarea', { name, rows: 3, maxLength: 5000, value: saved[name] || '' }));
    const form = h('form.card', {
      onsubmit: (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(form));
        run(async () => { await createItem('reviews', { ...data, week_start: from }); toast('Revisión guardada'); });
      },
    },
    area('wins', '🏆 ¿Qué salió bien?'),
    area('blockers', '🚧 ¿Qué te frenó?'),
    area('lessons', '💡 ¿Qué aprendiste?'),
    area('next_focus', '🎯 Prioridades de la próxima semana'),
    h('label.field', {}, h('span', {}, '¿Cómo calificas la semana? (1 a 5)'), h('input', { name: 'score', type: 'number', min: 1, max: 5, value: saved.score || 3 })),
    h('button.btn', { type: 'submit' }, 'Guardar revisión'));
    root.replaceChildren(
      header('Revisión semanal',
        h('button.icon', { onclick: () => { offset--; draw(); }, 'aria-label': 'Semana anterior' }, '‹'),
        h('b', {}, `${prettyDate(from)} – ${prettyDate(to)}`),
        h('button.icon', { onclick: () => { offset++; draw(); }, 'aria-label': 'Semana siguiente', disabled: offset >= 0 }, '›')),
      h('div.stats', {}, [[doneTasks.length, 'tareas hechas'], [pending, 'pendientes'], [habits, 'hábitos marcados'], [focus, 'min de enfoque']]
        .map(([n, label]) => h('div.stat', {}, h('b', {}, n), h('span', {}, label)))),
      form);
  };
  draw();
  return root;
}
