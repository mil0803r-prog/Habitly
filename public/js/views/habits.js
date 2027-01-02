import { h } from '../dom.js';
import { state, toggleHabit } from '../store.js';
import { editHabit } from '../editors.js';
import { run, header, empty, catDot, confetti } from '../ui.js';
import { ymd, addDays, startOfWeek, today, fmt } from '../dates.js';
import { goalTag, taskLinks } from './links.js';

function streak(habit, done) {
  let count = 0;
  for (let i = 0, d = new Date(); i < 1000; i++, d = addDays(d, -1)) {
    if (!habit.days.includes(d.getDay())) continue;
    if (done.has(ymd(d))) count++;
    else if (ymd(d) !== today()) break; // hoy aún no rompe la racha
  }
  return count;
}

export function habitsView() {
  const week = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(new Date()), i));
  const heatStart = addDays(startOfWeek(new Date()), -7 * 15);
  return h('section', {},
    header('Hábitos', h('button.btn', { onclick: () => editHabit() }, '+ Nuevo hábito')),
    state.habits.length ? state.habits.map((x) => {
      const done = new Set(state.habit_logs.filter((l) => l.habit_id === x.id).map((l) => l.date));
      return h('div.card.habit', {},
        h('div.habit-head', {},
          h('button.link', { onclick: () => editHabit(x) }, catDot(x.category), x.name),
          h('span.streak', {}, `🔥 ${streak(x, done)}`)),
        goalTag(x.goal_id),
        h('div.week', {}, week.map((d) => {
          const key = ymd(d);
          return h(`button.day.cat-${x.category}${done.has(key) ? '.on' : ''}${x.days.includes(d.getDay()) ? '' : '.off'}`, {
            disabled: key > today(), 'aria-label': `${x.name} ${key}`,
            onclick: (e) => { const { clientX, clientY } = e; run(async () => { if (await toggleHabit(x.id, key)) confetti(clientX, clientY); }); },
          }, h('small', {}, fmt(d, { weekday: 'narrow' })), h('b', {}, d.getDate()));
        })),
        h(`div.heat.cat-${x.category}`, { title: 'Últimas 16 semanas' },
          Array.from({ length: 16 * 7 }, (_, i) => { const key = ymd(addDays(heatStart, i)); return h(`i${done.has(key) ? '.on' : ''}${key > today() ? '.future' : ''}`, { title: key }); })),
        taskLinks('habit_id', x.id, { category: x.category }));
    }) : empty('plant', 'Siembra tu primer hábito', 'Márcalo cada día y mira crecer tu racha.'));
}
