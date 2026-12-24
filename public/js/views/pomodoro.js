import { h } from '../dom.js';
import { state } from '../store.js';
import { header } from '../ui.js';
import * as pomo from '../pomodoro.js';
import { today } from '../dates.js';

export function pomodoroView() {
  const root = h('section');
  const time = h('b.time');
  const ring = h('div.ring.big', {}, time);
  const tick = () => {
    time.textContent = pomo.clock();
    ring.style.setProperty('--p', 100 - (pomo.remaining() / (pomo.timer.minutes * 60)) * 100);
  };
  const draw = () => {
    const select = h('select', { 'aria-label': 'Tarea', onchange: (e) => pomo.setTask(Number(e.target.value)) },
      h('option', { value: '' }, 'Sin tarea específica'),
      state.tasks.filter((t) => t.status !== 'done').map((t) => h('option', { value: t.id }, t.title)));
    select.value = pomo.timer.taskId ?? '';
    const sessions = state.pomodoros.filter((p) => p.date === today());
    const custom = h('input', { type: 'number', min: 1, max: 180, value: pomo.timer.minutes, 'aria-label': 'Minutos', onchange: (e) => {
      const n = Math.round(Number(e.target.value));
      if (n >= 1 && n <= 180) { pomo.setMode(pomo.timer.mode, n); draw(); }
    } });
    root.replaceChildren(
      header('Pomodoro'),
      h('div.card.pomo', {},
        h('div.segmented', {}, Object.entries(pomo.MODES).map(([key, [label]]) =>
          h('button', { class: pomo.timer.mode === key ? 'on' : '', onclick: () => { pomo.setMode(key); draw(); } }, label))),
        ring,
        h('div.actions', {},
          h('button.btn.lg', { onclick: () => { pomo.toggle(); draw(); } }, pomo.timer.endAt ? '⏸ Pausar' : '▶ Empezar'),
          h('button.btn.ghost', { onclick: () => { pomo.reset(); draw(); } }, 'Reiniciar')),
        h('label.inline', {}, 'Minutos', custom),
        select,
        h('p.hint', {}, `Hoy: ${'🍅'.repeat(Math.min(sessions.length, 12)) || '—'} ${sessions.reduce((s, p) => s + p.minutes, 0)} min`)));
    tick();
  };
  let running = Boolean(pomo.timer.endAt);
  pomo.onTick(() => { if (Boolean(pomo.timer.endAt) !== running) { running = Boolean(pomo.timer.endAt); draw(); } else tick(); });
  draw();
  return root;
}
