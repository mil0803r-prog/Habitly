// Bloque del asistente dentro de Ajustes: clave de OpenAI, modelo, precio y uso
import { h } from './dom.js';
import { api } from './api.js';
import { run, toast } from './ui.js';

const usd = (n) => `US$${n < 0.01 && n > 0 ? n.toFixed(4) : n.toFixed(2)}`;

export function assistantSettings() {
  const status = h('span', {}, 'Cargando…');
  const key = h('input', { type: 'password', placeholder: 'Pega aquí tu clave (sk-…)', autocomplete: 'off', 'aria-label': 'Clave de OpenAI' });
  const pick = h('select', { 'aria-label': 'Modelo' });
  const price = h('small');
  const bar = h('i');
  const counts = h('small');
  const remove = h('button.btn.danger', { type: 'button', hidden: true, onclick: () => run(async () => { show(await api('PUT', '/assistant', { removeKey: true })); toast('Clave quitada'); }) }, 'Quitar mi clave');
  let models = [], loaded = false;
  const showPrice = () => {
    const m = models.find((x) => x.id === pick.value);
    if (m) price.textContent = `Precio por millón de tokens: entrada ${usd(m.input)} · salida ${usd(m.output)}`;
  };
  pick.addEventListener('change', showPrice);
  function show(info) {
    models = info.models;
    pick.replaceChildren(...models.map((m) => h('option', { value: m.id }, `${m.name} (${m.note})`)));
    pick.value = info.model;
    showPrice();
    status.textContent = info.own ? `Tu clave está guardada (termina en ${info.hint}).` : info.enabled ? 'Estás usando la clave de la app.' : 'Sin clave: el asistente no responde todavía.';
    remove.hidden = !info.own;
    const u = info.usage;
    bar.style.width = `${Math.min(100, (u.today / u.limit) * 100)}%`;
    counts.textContent = `Hoy ${u.today} de ${u.limit} mensajes · Tu gasto del mes ${usd(u.mine)}${info.own ? '' : ` · Toda la app ${usd(u.all)} de ${usd(u.budget)}`}`;
    loaded = true;
  }
  const node = h('div.ai-usage', {}, status, key,
    h('span', {}, 'La clave se crea en ', h('a', { href: 'https://platform.openai.com/api-keys', target: '_blank', rel: 'noopener' }, 'platform.openai.com/api-keys'), '. Se guarda cifrada.'),
    pick, price, h('div.ai-bar', {}, bar), counts, remove);
  // formDialog lee este valor al guardar
  node.value = () => (loaded ? { model: pick.value, key: key.value.trim() || undefined } : null);
  run(async () => show(await api('GET', '/assistant')));
  return node;
}
