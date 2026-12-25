// Botón flotante con el asistente de IA
import { h } from './dom.js';
import { api } from './api.js';
import { load } from './store.js';
import { isLocal } from './local.js';

const messages = []; // solo en memoria: se borra al recargar
const IDEAS = ['¿Qué tengo para hoy?', 'Agenda gimnasio mañana a las 7', 'Anota un gasto de 20000 en almuerzo'];
let panel, openSettings;

function open() {
  if (panel) return close();
  const list = h('div.ai-list', { role: 'log', 'aria-live': 'polite' });
  const input = h('input', { name: 'text', placeholder: 'Escribe aquí…', maxLength: 2000, autocomplete: 'off', 'aria-label': 'Mensaje para el asistente' });
  const send = h('button.btn', { type: 'submit' }, 'Enviar');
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
      const { reply, changed } = await api('POST', '/assistant', { messages: messages.slice(-12) });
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
    h('form.ai-form', { onsubmit: (e) => { e.preventDefault(); ask(input.value); } }, input, send));
  document.body.append(panel);
  if (isLocal()) {
    bubble('assistant', 'Para usar el asistente necesitas entrar con una cuenta.');
    input.disabled = send.disabled = true;
    return;
  }
  // Sin clave todavía: lleva directo a Ajustes
  api('GET', '/assistant').then((info) => {
    if (info.enabled || !list.isConnected) return;
    list.querySelector('.ai-ideas')?.remove();
    list.append(h('button.btn', { type: 'button', onclick: () => { close(); openSettings(); } }, 'Poner mi clave de OpenAI en Ajustes'));
  }).catch(() => {});
  bubble('assistant', 'Hola, pídeme que anote una tarea, un gasto o una nota, o que te cuente tu día.');
  for (const m of messages) bubble(m.role, m.text);
  if (!messages.length) list.append(h('div.ai-ideas', {}, IDEAS.map((idea) => h('button', { type: 'button', onclick: () => ask(idea) }, idea))));
  if (matchMedia('(min-width: 821px)').matches) input.focus();
}

export function close() {
  panel?.remove();
  panel = null;
}

export const assistantButton = (settings) => (openSettings = settings, h('button.fab.ai-fab', { title: 'Asistente de IA', 'aria-label': 'Asistente de IA', onclick: open }, '✨'));

addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
