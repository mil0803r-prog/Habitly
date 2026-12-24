import { h } from '../dom.js';
import { state, createItem, updateItem, removeItem } from '../store.js';
import { formDialog, header, empty, run, options } from '../ui.js';

const edit = (n = {}) => formDialog({
  title: n.id ? 'Editar nota' : 'Nueva nota',
  fields: [
    { name: 'title', label: 'Título', value: n.title, maxLength: 160 },
    { name: 'body', label: 'Nota', type: 'textarea', rows: 10, max: 20000, value: n.body },
    { name: 'color', label: 'Color', type: 'select', options: options(['amarillo', 'verde', 'azul', 'rosa', 'morado']), value: n.color || 'amarillo' },
  ],
  onSave: (data) => (n.id ? updateItem('notes', n.id, data) : createItem('notes', data)),
  onDelete: n.id && (() => removeItem('notes', n.id)),
});

let search = '';
export function notesView() {
  const grid = h('div.notes');
  const draw = () => {
    const notes = state.notes
      .filter((n) => `${n.title} ${n.body}`.toLowerCase().includes(search.toLowerCase()))
      .sort((a, b) => b.pinned - a.pinned || b.id - a.id);
    grid.replaceChildren(...(notes.length ? notes.map((n) => h(`article.note.${n.color}`, {},
      h('button.pin', { class: n.pinned ? 'on' : '', 'aria-label': 'Fijar', onclick: () => run(() => updateItem('notes', n.id, { pinned: !n.pinned })) }, '📌'),
      h('button.note-body', { onclick: () => edit(n) }, h('h3', {}, n.title || 'Sin título'), h('p', {}, n.body))))
      : [empty('notes', 'Sin notas todavía', 'Guarda aquí ideas, listas y cosas para no olvidar.')]));
  };
  draw();
  return h('section', {},
    header('Notas', h('input', { type: 'search', placeholder: 'Buscar…', value: search, oninput: (e) => { search = e.target.value; draw(); } }),
      h('button.btn', { onclick: () => edit() }, '+ Nueva nota')),
    grid);
}
