import { sendToUser } from './push.js';

function localNow(timezone, now) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  return { date, time: `${p.hour}:${p.minute}`, weekday: new Date(`${date}T12:00:00Z`).getUTCDay() };
}

/** Envía los recordatorios vencidos. Cada uno se marca antes de enviarse para no repetirlo. */
export async function runReminders(db, now = new Date(), notify = sendToUser) {
  let sent = 0;
  const tasks = await db.query(
    `UPDATE tasks SET notified_at = $1
     WHERE reminder_min IS NOT NULL AND notified_at IS NULL AND status <> 'done' AND start_at IS NOT NULL
       AND start_at - make_interval(mins => reminder_min) <= $1::timestamptz
       AND start_at > $1::timestamptz - interval '1 hour'
     RETURNING id, user_id, title, start_at, reminder_min`, [now.toISOString()]);
  for (const t of tasks) {
    const mins = Math.max(0, Math.round((new Date(t.start_at) - now) / 60000));
    await notify(db, t.user_id, { title: t.title, body: mins ? `Empieza en ${mins} min` : 'Empieza ahora', tag: `task-${t.id}`, url: '/#calendario' });
    sent++;
  }
  const habits = await db.query(
    'SELECT h.*, u.timezone FROM habits h JOIN users u ON u.id = h.user_id WHERE h.reminder_time IS NOT NULL');
  for (const h of habits) {
    const local = localNow(h.timezone, now);
    if (h.notified_on === local.date || !h.days.includes(local.weekday) || local.time < h.reminder_time) continue;
    await db.query('UPDATE habits SET notified_on = $1 WHERE id = $2', [local.date, h.id]);
    const [done] = await db.query('SELECT 1 AS ok FROM habit_logs WHERE habit_id = $1 AND date = $2', [h.id, local.date]);
    if (done) continue;
    await notify(db, h.user_id, { title: h.name, body: 'Te falta marcar este hábito hoy', tag: `habit-${h.id}`, url: '/#habitos' });
    sent++;
  }
  return sent;
}
