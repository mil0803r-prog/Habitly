import { api } from './api.js';

export const state = { user: null };
const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
const emit = () => listeners.forEach((fn) => fn());

export async function load() {
  Object.assign(state, await api('GET', '/bootstrap'));
  emit();
}
export async function createItem(res, data) {
  const { item } = await api('POST', `/${res}`, data);
  state[res] = [...state[res].filter((x) => x.id !== item.id), item];
  emit();
  return item;
}
export async function updateItem(res, id, data) {
  const { item, created } = await api('PATCH', `/${res}/${id}`, data);
  state[res] = state[res].map((x) => (x.id === id ? item : x));
  if (created) state[res].push(created);
  emit();
  return item;
}
export async function removeItem(res, id) {
  await api('DELETE', `/${res}/${id}`, {});
  await load(); // el borrado puede desvincular otros elementos
}
export async function toggleHabit(habitId, date) {
  const { done } = await api('POST', `/habits/${habitId}/toggle`, { date });
  state.habit_logs = state.habit_logs.filter((l) => !(l.habit_id === habitId && l.date === date));
  if (done) state.habit_logs.push({ habit_id: habitId, date });
  emit();
  return done;
}
