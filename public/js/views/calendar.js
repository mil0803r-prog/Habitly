import { h } from '../dom.js';
import { state, updateItem } from '../store.js';
import { editTask, setTaskDone } from '../editors.js';
import { run, header } from '../ui.js';
import { ymd, parseYmd, addDays, addMonths, startOfWeek, sameDay, hhmm, fmt, monthGrid, taskDay, pad } from '../dates.js';

const HOUR = 52; // px por hora
const SNAP = 15;
const view = { mode: matchMedia('(max-width: 700px)').matches ? 'day' : 'week', date: new Date(), scroll: null };

const snap = (min) => Math.round(min / SNAP) * SNAP;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const at = (day, minutes) => { const d = parseYmd(day); d.setMinutes(minutes); return d; };
const timeLabel = (min) => `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`;

/** Reparte en columnas las tareas que se solapan */
function layout(events) {
  events.sort((a, b) => a.from - b.from || b.to - a.to);
  let group = [], cols = [], end = 0;
  const close = () => { group.forEach((e) => { e.cols = cols.length; }); group = []; cols = []; };
  for (const e of events) {
    if (e.from >= end) close();
    let col = cols.findIndex((last) => last <= e.from);
    if (col < 0) col = cols.length;
    cols[col] = e.to;
    e.col = col;
    group.push(e);
    end = Math.max(end, e.to);
  }
  close();
  return events;
}

const schedule = (task, day, minutes, extra = {}) =>
  run(() => updateItem('tasks', task.id, { start_at: at(day, minutes).toISOString(), due_date: day, ...extra }));

/** Arrastre con ratón o dedo (en pantallas táctiles solo sobre las tarjetas) */
function drag(e, { move, end }) {
  e.preventDefault();
  e.stopPropagation();
  const start = { x: e.clientX, y: e.clientY };
  let moved = false;
  const onMove = (ev) => {
    if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 5) return;
    moved = true;
    move?.(ev);
  };
  const onUp = (ev) => { stop(); end(ev, moved); };
  const stop = () => { removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', stop); };
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', onUp);
  addEventListener('pointercancel', stop);
}

const columnAt = (x, y) => document.elementsFromPoint(x, y).find((el) => el.classList.contains('day-col'));
const minutesAt = (col, y) => ((y - col.getBoundingClientRect().top) / HOUR) * 60;

function eventCard(ev, day) {
  const { task, from, to, col, cols } = ev;
  const card = h(`div.event.cat-${task.category}${task.status === 'done' ? '.done' : ''}`, {
    tabIndex: 0, role: 'button',
    style: { top: `${(from / 60) * HOUR}px`, height: `${Math.max(18, ((to - from) / 60) * HOUR - 2)}px`, left: `${(col / cols) * 100}%`, width: `calc(${100 / cols}% - 4px)` },
    onkeydown: (e) => e.key === 'Enter' && e.target === card && editTask(task),
    onpointerdown: (e) => {
      const grab = minutesAt(card.parentElement, e.clientY) - from;
      let target = { day, min: from };
      drag(e, {
        move: (m) => {
          const column = columnAt(m.clientX, m.clientY);
          if (!column) return;
          target = { day: column.dataset.day, min: clamp(snap(minutesAt(column, m.clientY) - grab), 0, 1440 - SNAP) };
          if (card.parentElement !== column) column.append(card);
          Object.assign(card.style, { top: `${(target.min / 60) * HOUR}px`, left: '0', width: 'calc(100% - 4px)' });
          card.classList.add('dragging');
          card.querySelector('small').textContent = timeLabel(target.min);
        },
        end: (_, moved) => (moved ? schedule(task, target.day, target.min) : editTask(task)),
      });
    },
  },
  h('strong', {}, task.title),
  h('small', {}, `${timeLabel(from)} – ${timeLabel(to)}`),
  // Casilla para marcarla hecha sin abrirla: no debe arrastrar la tarjeta
  h('button.ev-check', {
    type: 'button', role: 'checkbox', 'aria-checked': String(task.status === 'done'), 'aria-label': `Marcar como hecha: ${task.title}`,
    onpointerdown: (e) => e.stopPropagation(),
    onclick: (e) => { e.stopPropagation(); run(() => setTaskDone(task, task.status !== 'done', e.detail ? e : null)); },
  }, '✓'),
  h('span.resize', {
    onpointerdown: (e) => {
      let duration = task.duration_min;
      drag(e, {
        move: (m) => {
          duration = clamp(snap(minutesAt(card.parentElement, m.clientY) - from), SNAP, 1440);
          card.style.height = `${(duration / 60) * HOUR - 2}px`;
          card.querySelector('small').textContent = `${timeLabel(from)} – ${timeLabel(from + duration)}`;
        },
        end: (_, moved) => moved && run(() => updateItem('tasks', task.id, { duration_min: duration })),
      });
    },
  }));
  return card;
}

const newTask = (day, from, to) => editTask({}, { start_at: at(day, from).toISOString(), duration_min: to - from });
const range = (from, to) => `${timeLabel(from)} – ${to === 1440 ? '24:00' : timeLabel(to)}`;

/** Bloque que se dibuja en la rejilla mientras se elige la hora de fin */
function block(col, from, to, cls = '') {
  const label = h('b');
  const el = h(`div.draft${cls}`, { style: { top: `${(from / 60) * HOUR}px` } }, label);
  const set = (end) => {
    to = clamp(snap(end), from + SNAP, 1440);
    el.style.height = `${((to - from) / 60) * HOUR}px`;
    label.textContent = range(from, to);
  };
  set(to);
  col.append(el);
  return { el, set, end: () => to };
}

/** Al tocar: bloque de una hora con un tirador para estirarlo, como en Google Calendar */
function touchDraft(col, day, from) {
  document.querySelector('.draft.tap')?.remove();
  const draft = block(col, from, Math.min(1440, from + 60), '.tap');
  draft.el.append(
    h('small', {}, 'Toca para guardar'),
    h('span.handle', {
      'aria-label': 'Estirar',
      onclick: (e) => e.stopPropagation(),
      onpointerdown: (e) => drag(e, { move: (m) => draft.set(minutesAt(col, m.clientY)), end: () => {} }),
    }));
  draft.el.onclick = () => { draft.el.remove(); newTask(day, from, draft.end()); };
}

/** Mantener el dedo y arrastrar dibuja el bloque; un deslizamiento normal sigue desplazando */
function holdToDraw(e, col, day) {
  if (e.target !== col || e.touches.length > 1) return;
  const start = e.touches[0];
  let draft = null, from = 0;
  const timer = setTimeout(() => {
    document.querySelector('.draft.tap')?.remove();
    from = clamp(Math.floor(minutesAt(col, start.clientY) / SNAP) * SNAP, 0, 1440 - SNAP);
    draft = block(col, from, from + 30);
    navigator.vibrate?.(20);
  }, 300);
  const move = (ev) => {
    const t = ev.touches[0];
    if (!draft) { if (Math.hypot(t.clientX - start.clientX, t.clientY - start.clientY) > 8) stop(); return; }
    ev.preventDefault();
    const scroller = col.closest('.grid-scroll');
    const box = scroller.getBoundingClientRect();
    if (t.clientY > Math.min(box.bottom, innerHeight) - 40) scroller.scrollTop += 10;
    else if (t.clientY < box.top + 40) scroller.scrollTop -= 10;
    draft.set(minutesAt(col, t.clientY));
  };
  const up = (ev) => {
    stop();
    if (!draft) return;
    ev.preventDefault(); // sin el clic que vendría después
    draft.el.remove();
    if (ev.type === 'touchend') newTask(day, from, draft.end());
  };
  const stop = () => {
    clearTimeout(timer);
    col.removeEventListener('touchmove', move);
    col.removeEventListener('touchend', up);
    col.removeEventListener('touchcancel', up);
  };
  col.addEventListener('touchmove', move, { passive: false });
  col.addEventListener('touchend', up);
  col.addEventListener('touchcancel', up);
}

function dayColumn(date) {
  const day = ymd(date);
  const events = state.tasks.filter((t) => t.start_at && sameDay(new Date(t.start_at), date)).map((task) => {
    const s = new Date(task.start_at);
    const from = s.getHours() * 60 + s.getMinutes();
    return { task, from, to: Math.min(1440, from + task.duration_min) };
  });
  let pointer = 'mouse';
  const col = h('div.day-col', {
    'data-day': day,
    ontouchstart: (e) => holdToDraw(e, col, day),
    oncontextmenu: (e) => pointer === 'touch' && e.preventDefault(),
    onpointerdown: (e) => {
      pointer = e.pointerType;
      if (e.target !== col || e.pointerType === 'touch' || e.button !== 0) return;
      const from = clamp(Math.floor(minutesAt(col, e.clientY) / SNAP) * SNAP, 0, 1440 - SNAP);
      let to = from + 60;
      const ghost = h('div.draft', { style: { top: `${(from / 60) * HOUR}px`, height: `${HOUR}px` } }, `${timeLabel(from)}`);
      col.append(ghost);
      drag(e, {
        move: (m) => {
          to = clamp(snap(minutesAt(col, m.clientY)), from + SNAP, 1440);
          ghost.style.height = `${((to - from) / 60) * HOUR}px`;
          ghost.textContent = `${timeLabel(from)} – ${timeLabel(to)}`;
        },
        end: () => { ghost.remove(); editTask({}, { start_at: at(day, from).toISOString(), duration_min: to - from }); },
      });
    },
    // En táctil un toque deja un bloque que se puede estirar
    onclick: (e) => {
      if (e.target !== col || pointer !== 'touch') return;
      touchDraft(col, day, clamp(Math.floor(minutesAt(col, e.clientY) / 30) * 30, 0, 1440 - SNAP));
    },
    ondragover: (e) => e.preventDefault(),
    ondrop: (e) => {
      e.preventDefault();
      const task = state.tasks.find((t) => t.id === Number(e.dataTransfer.getData('text/task')));
      if (task) schedule(task, day, clamp(snap(minutesAt(col, e.clientY)), 0, 1440 - SNAP));
    },
  }, layout(events).map((ev) => eventCard(ev, day)));
  if (sameDay(date, new Date())) {
    const now = new Date();
    col.append(h('div.now', { style: { top: `${((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR}px` } }));
  }
  return col;
}

function timeGrid(days) {
  const chip = (task) => h(`button.chip.cat-${task.category}${task.status === 'done' ? '.done' : ''}`, { onclick: () => editTask(task) }, task.title);
  const scroller = h('div.grid-scroll', { onscroll: (e) => { view.scroll = e.target.scrollTop; } },
    h('div.grid-body', { style: { '--days': days.length, '--hour': `${HOUR}px` } },
      h('div.hours', {}, Array.from({ length: 24 }, (_, i) => h('span', {}, i ? timeLabel(i * 60) : ''))),
      days.map(dayColumn)));
  requestAnimationFrame(() => { scroller.scrollTop = view.scroll ?? Math.max(0, new Date().getHours() - 2) * HOUR; });
  return h('div.time-grid', { style: { '--days': days.length } },
    h('div.grid-head', {},
      h('span'),
      days.map((d) => h(`button.day-name${sameDay(d, new Date()) ? '.today' : ''}`, { onclick: () => { view.mode = 'day'; view.date = d; rerender(); } },
        h('small', {}, fmt(d, { weekday: 'short' })), h('b', {}, d.getDate())))),
    h('div.all-day', {},
      h('span', {}, 'Todo el día'),
      days.map((d) => h('div', {
        ondragover: (e) => e.preventDefault(),
        ondrop: (e) => { e.preventDefault(); const id = Number(e.dataTransfer.getData('text/task')); if (id) run(() => updateItem('tasks', id, { due_date: ymd(d), start_at: null })); },
      }, state.tasks.filter((t) => !t.start_at && t.due_date === ymd(d)).map(chip)))),
    scroller);
}

function monthView() {
  return h('div.month', {},
    ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'].map((d) => h('span.month-head', {}, d)),
    monthGrid(view.date).map((d) => {
      const tasks = state.tasks.filter((t) => taskDay(t) === ymd(d)).sort((a, b) => String(a.start_at).localeCompare(String(b.start_at)));
      return h(`div.cell${d.getMonth() !== view.date.getMonth() ? '.out' : ''}${sameDay(d, new Date()) ? '.today' : ''}`, {
        onclick: (e) => { if (!e.target.closest('button')) editTask({}, { due_date: ymd(d) }); },
      },
      h('button.num', { onclick: () => { view.mode = 'day'; view.date = d; rerender(); } }, d.getDate()),
      tasks.slice(0, 3).map((t) => h(`button.chip.cat-${t.category}${t.status === 'done' ? '.done' : ''}`, { onclick: () => editTask(t) },
        t.start_at ? `${hhmm(new Date(t.start_at))} ` : '', t.title)),
      tasks.length > 3 && h('button.more', { onclick: () => { view.mode = 'day'; view.date = d; rerender(); } }, `+${tasks.length - 3} más`));
    }));
}

function sidePanel() {
  const d = view.date;
  const pending = state.tasks.filter((t) => !t.start_at && t.status !== 'done');
  return h('aside.cal-side', {},
    h('div.mini', {},
      h('div.mini-head', {},
        h('b', {}, fmt(d, { month: 'long', year: 'numeric' })),
        h('button.icon', { onclick: () => { view.date = addMonths(d, -1); rerender(); }, 'aria-label': 'Mes anterior' }, '‹'),
        h('button.icon', { onclick: () => { view.date = addMonths(d, 1); rerender(); }, 'aria-label': 'Mes siguiente' }, '›')),
      h('div.mini-grid', {},
        ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x) => h('span', {}, x)),
        monthGrid(d).map((x) => h(`button${x.getMonth() !== d.getMonth() ? '.out' : ''}${sameDay(x, new Date()) ? '.today' : ''}${sameDay(x, d) ? '.sel' : ''}`,
          { onclick: () => { view.date = x; rerender(); } }, x.getDate())))),
    h('h3', {}, 'Sin hora'),
    h('p.hint', {}, 'Arrástralas a un horario'),
    h('div.backlog', {}, pending.length ? pending.map((t) => h(`button.chip.cat-${t.category}`, {
      draggable: true,
      ondragstart: (e) => e.dataTransfer.setData('text/task', String(t.id)),
      onclick: () => editTask(t),
    }, t.title)) : h('p.hint', {}, 'Nada pendiente 🎉')));
}

let container;
function rerender() {
  const d = view.date;
  const days = view.mode === 'day' ? [d] : Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(d), i));
  const step = (n) => {
    view.date = view.mode === 'month' ? addMonths(view.date, n) : addDays(view.date, n * (view.mode === 'week' ? 7 : 1));
    rerender();
  };
  // La fecha manda: el día o el mes en grande y el resto debajo
  const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
  const title = view.mode === 'day' ? capital(`${fmt(d, { weekday: 'long' })} ${d.getDate()}`) : capital(fmt(d, { month: 'long' }));
  const detail = view.mode === 'day' ? capital(fmt(d, { month: 'long', year: 'numeric' }))
    : view.mode === 'week' ? `Del ${fmt(days[0], { day: 'numeric', month: 'short' })} al ${fmt(days[6], { day: 'numeric', month: 'short' })} de ${days[6].getFullYear()}`
      : String(d.getFullYear());
  container.replaceChildren(
    header(title,
      h('button.btn.ghost.go-today', { onclick: () => { view.date = new Date(); view.scroll = null; rerender(); } }, 'Hoy'),
      h('button.icon', { onclick: () => step(-1), 'aria-label': 'Anterior' }, '‹'),
      h('button.icon', { onclick: () => step(1), 'aria-label': 'Siguiente' }, '›'),
      h('div.segmented', {}, [['day', 'Día'], ['week', 'Semana'], ['month', 'Mes']].map(([m, label]) =>
        h('button', { class: view.mode === m ? 'on' : '', onclick: () => { view.mode = m; rerender(); } }, label))),
      h('button.btn.create', { onclick: () => editTask({}, { due_date: ymd(view.date) }) }, '+ Crear')),
    h('div.cal', {}, sidePanel(), view.mode === 'month' ? monthView() : timeGrid(days)));
  container.querySelector('.view-head h1').after(h('p.sub', {}, detail));
}

export function calendarView() {
  container = h('section.calendar-view');
  rerender();
  return container;
}
