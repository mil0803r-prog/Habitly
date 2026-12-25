// Claves para usar Habitly desde Claude (MCP) o desde otros programas (API)
import { h } from './dom.js';
import { api } from './api.js';
import { run, toast } from './ui.js';

function copyRow(label, value) {
  const input = h('input', { readOnly: true, value, 'aria-label': label, onfocus: () => input.select() });
  return h('div', {}, h('b', {}, label), h('div.copy-row', {}, input, h('button.btn.ghost', {
    type: 'button',
    onclick: () => navigator.clipboard.writeText(value).then(() => toast('Copiado'), () => { input.select(); toast('Selecciona y copia el texto'); }),
  }, 'Copiar')));
}

export async function connectDialog() {
  const list = h('div');
  const fresh = h('div');
  const dialog = h('dialog.modal');
  const day = (d) => new Date(d).toLocaleDateString('es');
  const draw = async () => {
    const { tokens } = await api('GET', '/tokens');
    list.replaceChildren(...tokens.map((t) => h('div.token-row', {},
      h('span', {}, t.name, h('small', {}, t.last_used_at ? `Usada el ${day(t.last_used_at)}` : `Creada el ${day(t.created_at)}, sin usar`)),
      h('button.btn.danger', { type: 'button', onclick: () => confirm('¿Anular esta clave? Lo que la use dejará de funcionar.') && run(async () => { await api('DELETE', `/tokens/${t.id}`); fresh.replaceChildren(); await draw(); }) }, 'Anular'))));
  };
  const create = () => run(async () => {
    const { token } = await api('POST', '/tokens', { name: `Clave ${new Date().toLocaleDateString('es')}` });
    fresh.replaceChildren(
      h('p', {}, 'Cópiala ahora: no se vuelve a mostrar. Quien tenga estos datos puede ver y cambiar tus cosas, así que no los compartas.'),
      copyRow('Dirección MCP para Claude', `${location.origin}/api/mcp/${token}`),
      copyRow('Clave para la API', token));
    await draw();
  });
  dialog.append(h('form.connect', { method: 'dialog' },
    h('div.modal-head', {}, h('h2', {}, 'Conectar con Claude'), h('button.icon', { 'aria-label': 'Cerrar' }, '✕')),
    h('p', {}, 'En Claude: Configuración → Conectores → Añadir conector personalizado, y pega la dirección MCP.'),
    h('button.btn', { type: 'button', onclick: create }, 'Crear clave nueva'),
    fresh, list));
  dialog.addEventListener('close', () => dialog.remove());
  await draw();
  document.body.append(dialog);
  dialog.showModal();
}
