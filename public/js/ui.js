import { h } from './dom.js';
import { art } from './art.js';

export const CATEGORIES = ['trabajo', 'negocio', 'salud', 'personal', 'estudio'];
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const options = (list) => list.map((v) => (Array.isArray(v) ? v : [v, cap(v)]));
export const catDot = (cat) => h(`span.dot.cat-${cat}`, { title: cap(cat) });

export function toast(message, kind = 'ok') {
  const el = h(`div.toast.${kind}`, {}, message);
  document.getElementById('toasts').append(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 3500);
}

/** Envuelve una acción asíncrona y muestra el error si falla */
export const run = async (fn) => { try { return await fn(); } catch (e) { toast(e.message, 'error'); } };

export function confetti(x = innerWidth / 2, y = innerHeight / 3) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < 26; i++) {
    const bit = h('i.confetti', { style: { left: `${x}px`, top: `${y}px`, background: `hsl(${(i * 47) % 360} 85% 60%)` } });
    document.body.append(bit);
    const angle = (i / 26) * Math.PI * 2;
    const dist = 50 + Math.random() * 90;
    bit.animate(
      [{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${Math.cos(angle) * dist}px, ${Math.sin(angle) * dist + 80}px) rotate(${360 + i * 20}deg)`, opacity: 0 }],
      { duration: 900, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => bit.remove();
  }
}

export const empty = (kind, title, hint) => h('div.empty', {}, art[kind](), h('h3', {}, title), h('p', {}, hint));

export const progress = (pct, cat = '') => h('div.progress', { role: 'progressbar', 'aria-valuenow': pct },
  h(`i${cat ? `.cat-${cat}` : ''}`, { style: { '--w': `${pct}%` } }));

const SUBTITLES = {
  Tareas: 'Todo lo que tienes por hacer, ordenado por fecha y prioridad',
  Proyectos: 'Agrupa tareas y mira cuánto has avanzado',
  'Metas y propósitos': 'Hacia dónde vas y por qué te importa',
  'Hábitos': 'La constancia se construye un día a la vez',
  Pomodoro: 'Bloques de enfoque con descansos',
  'Revisión semanal': 'Mira tu semana y decide la siguiente',
  'Flujo de dinero': 'Lo que entra, lo que sale y lo que queda',
  Notas: 'Ideas y listas para no olvidar',
};
export const header = (title, ...actions) => h('header.view-head', {},
  h('div', {}, h('h1', {}, title), SUBTITLES[title] && h('p.sub', {}, SUBTITLES[title])),
  h('div.actions', {}, actions));

/** Diálogo con formulario. fields: {name,label,type,options,value,...} o un nodo propio con value() */
export function formDialog({ title, fields, onSave, onDelete, saveLabel = 'Guardar', moreHint, moreOpen }) {
  const inputs = {};
  const basic = [], advanced = [];
  fields.filter(Boolean).forEach((f) => {
    let input;
    if (f.node) input = f.node;
    else if (f.type === 'select') input = h('select', { name: f.name }, f.options.map(([v, l]) => h('option', { value: v }, l)));
    else if (f.type === 'textarea') input = h('textarea', { name: f.name, rows: f.rows || 3, maxLength: f.max || 5000 });
    else input = h('input', { name: f.name, type: f.type || 'text', required: f.required, min: f.min, max: f.max, step: f.step, maxLength: f.maxLength, placeholder: f.placeholder || '', autocomplete: 'off', autofocus: f.autofocus, 'aria-label': f.label });
    if (!f.node) input.value = f.value ?? '';
    inputs[f.name] = input;
    (f.advanced ? advanced : basic).push(h(`${f.node ? 'div' : 'label'}.field${f.half ? '.half' : ''}${f.big ? '.big' : ''}`, {}, h('span', {}, f.label), input));
  });
  const dialog = h('dialog.modal');
  const close = () => dialog.close();
  const save = async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, typeof el.value === 'function' ? el.value() : el.value]));
    await run(async () => { await onSave(data); close(); });
  };
  dialog.append(h('form', { onsubmit: save },
    h('div.modal-head', {}, h('h2', {}, title), h('button.icon', { type: 'button', onclick: close, 'aria-label': 'Cerrar' }, '✕')),
    h('div.fields', {}, basic,
      // Si un campo oculto no es válido, se abre la sección para mostrarlo
      advanced.length > 0 && h('details.more', { open: Boolean(moreOpen) }, h('summary', {}, 'Más opciones', moreHint && h('small', {}, moreHint)), h('div.fields', {}, advanced))),
    h('div.modal-foot', {},
      onDelete && h('button.btn.danger', { type: 'button', onclick: () => confirm('¿Eliminar definitivamente?') && run(async () => { await onDelete(); close(); }) }, 'Eliminar'),
      h('span.spacer'),
      h('button.btn.ghost', { type: 'button', onclick: close }, 'Cancelar'),
      h('button.btn', { type: 'submit' }, saveLabel))));
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('invalid', (e) => { const more = e.target.closest('details'); if (more) more.open = true; }, true);
  document.body.append(dialog);
  dialog.showModal();
}
