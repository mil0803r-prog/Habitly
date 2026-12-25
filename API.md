# API y MCP de Habitly

Crea una clave en la app: botón **Conectar** (icono de enlace) del menú. Se muestra una sola vez.

## MCP (Claude y otros asistentes)
- Dirección con la clave incluida: `https://TU-DOMINIO/api/mcp/TU_CLAVE`
  - Claude: Configuración → Conectores → Añadir conector personalizado.
- Si el cliente permite cabeceras, mejor `https://TU-DOMINIO/api/mcp` con `Authorization: Bearer TU_CLAVE`:

      claude mcp add --transport http habitly https://TU-DOMINIO/api/mcp --header "Authorization: Bearer TU_CLAVE"

Herramientas: `resumen_de_hoy`, `listar_tareas`, `crear_tarea`, `actualizar_tarea`, `borrar_tarea`, `listar_proyectos_y_metas`, `marcar_habito`, `crear_nota`, `registrar_movimiento`.

## API REST
Base: `https://TU-DOMINIO/api`. Todas las peticiones llevan `Authorization: Bearer TU_CLAVE`; el cuerpo es JSON.

| Método y ruta | Qué hace |
|---|---|
| `GET /bootstrap` | Todos tus datos |
| `POST /{recurso}` | Crear |
| `PATCH /{recurso}/{id}` | Cambiar |
| `DELETE /{recurso}/{id}` | Borrar |
| `POST /habits/{id}/toggle` con `{"date":"2026-01-31"}` | Marcar o desmarcar un hábito |

Recursos: `tasks`, `projects`, `goals`, `habits`, `notes`, `transactions`, `pomodoros`, `reviews`.

Ejemplo:

    curl -X POST https://TU-DOMINIO/api/tasks \
      -H "Authorization: Bearer TU_CLAVE" -H "Content-Type: application/json" \
      -d '{"title":"Llamar al proveedor","due_date":"2026-01-31"}'
