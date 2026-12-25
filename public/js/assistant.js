// Botón flotante con el asistente de IA
import { h } from './dom.js';
import { api } from './api.js';
import { load } from './store.js';
import { isLocal } from './local.js';

const messages = []; // solo en memoria: se borra al recargar
const IDEAS = ['¿Qué tengo para hoy?', 'Agenda gimnasio mañana a las 7', 'Anota un gasto de 20000 en almuerzo'];
let panel;

function open() {
  if (panel) return close();
  const list = h('div.ai-list', { role: 'log', 'aria-live': 'polite' });
  const input = h('input', { name: 'text', placeholder: 'Escribe aquí…', maxLength: 2000, autocomplete: 'off', 'aria-label': 'Mensaje para el asistente' });
  const send = h('button.btn', { type: 'submit' }, 'Enviar');
  const pick = h('select', { 'aria-label': 'Modelo', onchange: () => { localStorage.setItem('habitly.model', pick.value); price(); } });
  const cost = h('small');
  const bar = h('i');
  const counts = h('small');
  const usage = h('div.ai-usage', { hidden: true }, h('label', {}, h('span', {}, 'Modelo'), pick), cost, h('div.ai-bar', {}, bar), counts);
  let models = [];
  const usd = (n) => `US$${n < 0.01 && n > 0 ? n.toFixed(4) : n.toFixed(2)}`;
  const price = () => {
    const m = models.find((x) => x.id === pick.value);
    if (m) cost.textContent = `Precio por millón de tokens: entrada ${usd(m.input)} · salida ${usd(m.output)}`;
  };
  const show = (info) => {
    models = info.models;
    if (!pick.options.length) {
      pick.append(...models.map((m) => h('option', { value: m.id }, `${m.name} (${m.note})`)));
      const saved = localStorage.getItem('habitly.model');
      pick.value = models.some((m) => m.id === saved) ? saved : info.model;
      price();
    }
    const u = info.usage;
    bar.style.width = `${Math.min(100, (u.today / u.limit) * 100)}%`;
    counts.textContent = `Hoy ${u.today} de ${u.limit} mensajes · Tu gasto del mes ${usd(u.mine)} · Toda la app ${usd(u.all)} de ${usd(u.budget)}`;
    usage.hidden = false;
  };
  const bubble = (role, text) => { const el = h(`p.ai-msg.${role}`, {}, text); list.append(el); list.scrollTop = list.scrollHeight; return el; };
  const ask = async (text) => {
    if (!text.trim() || send.disabled) return;
    list.querySelector('.ai-ideas')?.remove();
    bubble('user', text);
    messages.push({ role: 'user', text });
    input.value = '';
    send.disabled = true;
    const wait = bubble('assistant', 'Pensando…');
    try {
      const res = await api('POST', '/assistant', { messages: messages.slice(-12), model: pick.value || undefined });
      const { reply, changed } = res;
      show(res);
      wait.textContent = reply;
      messages.push({ role: 'assistant', text: reply });
      if (changed) await load();
    } catch (e) {
      wait.textContent = e.message;
      wait.classList.add('error');
      messages.pop();
    }
    send.disabled = false;
    list.scrollTop = list.scrollHeight;
  };
  panel = h('section.ai-panel', { 'aria-label': 'Asistente' },
    h('div.ai-head', {}, h('b', {}, '✨ Asistente'), h('button.icon', { type: 'button', 'aria-label': 'Cerrar', onclick: close }, '✕')),
    list,
    h('form.ai-form', { onsubmit: (e) => { e.preventDefault(); ask(input.value); } }, input, send),
    usage);
  document.body.append(panel);
  if (isLocal()) {
    bubble('assistant', 'Para usar el asistente necesitas entrar con una cuenta.');
    input.disabled = send.disabled = true;
    return;
  }
  api('GET', '/assistant').then(show).catch(() => {});
  bubble('assistant', 'Hola, pídeme que anote una tarea, un gasto o una nota, o que te cuente tu día.');
  for (const m of messages) bubble(m.role, m.text);
  if (!messages.length) list.append(h('div.ai-ideas', {}, IDEAS.map((idea) => h('button', { type: 'button', onclick: () => ask(idea) }, idea))));
  if (matchMedia('(min-width: 821px)').matches) input.focus();
}

export function close() {
  panel?.remove();
  panel = null;
}

export const assistantButton = () => h('button.fab.ai-fab', { title: 'Asistente de IA', 'aria-label': 'Asistente de IA', onclick: open }, '✨');

addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
