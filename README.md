# Habitly

Tareas, calendario por horarios, proyectos, metas y propósitos, hábitos, pomodoro, revisión semanal, flujo de dinero y notas.
Cada persona tiene su cuenta y solo ve sus datos. Recordatorios y notificaciones push.

## Usarla en tu computador

Requiere Node 20 o superior.

```bash
npm install
```

```bash
npm start
```

Abre http://localhost:3000. Sin configurar nada, los datos se guardan en la carpeta `.data/`.

## Publicarla para que otros la usen

1. Crea una base de datos Postgres (Neon, Supabase o Railway) y copia su dirección en `DATABASE_URL`. Las tablas se crean solas.
2. Elige el hosting:
   - **Servidor siempre encendido** (Railway, Render, VPS): `npm start` con `NODE_ENV=production` y `TRUST_PROXY=1`. Los recordatorios se envían solos.
   - **Vercel**: añade `DATABASE_URL` y `CRON_SECRET`, y configura un servicio que llame cada minuto a `/api/cron` con la cabecera `Authorization: Bearer <CRON_SECRET>`.
3. Usa HTTPS (estos servicios ya lo traen): sin HTTPS no hay notificaciones push.

Las variables disponibles están en `.env.example`.

## Notificaciones

Cada persona las activa en ⚙️ Ajustes. En iPhone hay que añadir antes la app a la pantalla de inicio.

## Estructura

| Carpeta | Contenido |
|---|---|
| `server/` | API, cuentas, base de datos (`schema.sql`), recordatorios |
| `public/` | La app: `js/views/` tiene una pantalla por archivo |
| `api/` | Entrada para Vercel |
| `test/` | Pruebas (`npm test`) |
