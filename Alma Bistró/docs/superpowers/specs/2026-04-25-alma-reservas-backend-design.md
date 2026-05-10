# Alma Bistró Reservas Backend Design

## Objetivo

Agregar backend real para reservas usando Supabase, con un flujo público en `/reservas` que consulte disponibilidad real y un panel demo en `/admin` para administrar mesas, reglas de disponibilidad, presets y el modo operativo del restaurante.

## Alcance

El trabajo cubrirá:

- Integración de Next.js con Supabase mediante variables de entorno.
- Persistencia de reservas reales en una tabla `reservations`.
- Persistencia de mesas físicas en una tabla `restaurant_tables`.
- Configuración del restaurante para elegir entre dos modos:
  - `fixed_tables`: mesas físicas con capacidad definida.
  - `seat_pool`: capacidad total por franja horaria basada en sillas/cupos.
- Reglas semanales de disponibilidad y horarios editables desde `/admin`.
- Overrides por fecha para cierres o bloqueos puntuales.
- Cálculo de disponibilidad para el calendario y los horarios del flujo público.
- Página `/admin` sin autenticación, con estética consistente con el sitio actual.
- Entrega de `.env.example` y un archivo `.sql` para inicializar el esquema en Supabase.

## No Alcance

Por ahora no se incluirá:

- Auth para `/admin`.
- Pagos.
- Confirmaciones por email o WhatsApp.
- Webhooks o integraciones externas.
- Motor sofisticado de optimización de ocupación más allá de una asignación automática razonable.

## Enfoque General

La app va a quedar dividida en dos capas:

1. Capa de datos y servicios:
   - cliente Supabase para browser y server.
   - funciones para leer configuración, disponibilidad, mesas y reservas.
   - acciones del servidor o route handlers para crear y administrar datos.

2. Capa de UI:
   - `/reservas` deja de usar mocks y pasa a consultar disponibilidad real.
   - `/admin` ofrece formularios y vistas para operar la demo.

La disponibilidad se calculará combinando:

- reglas semanales de apertura,
- overrides por fecha,
- modo operativo activo,
- reservas ya existentes,
- configuración de mesas o cupos.

## Modelo de Datos

### 1. `restaurant_settings`

Tabla para configuración global del restaurante.

Campos principales:

- `id`
- `capacity_mode` (`fixed_tables` o `seat_pool`)
- `default_reservation_duration_minutes`
- `max_party_size`
- `booking_window_days`
- `slot_interval_minutes`
- `created_at`
- `updated_at`

Responsabilidad:

- indicar cómo debe interpretarse la disponibilidad.
- definir defaults globales para el motor de reservas.

### 2. `availability_rules`

Tabla para reglas semanales de apertura.

Campos principales:

- `id`
- `day_of_week` (`0-6`)
- `is_enabled`
- `start_time`
- `end_time`
- `slot_interval_minutes`
- `seat_capacity`
- `preset_name` nullable
- `created_at`
- `updated_at`

Responsabilidad:

- definir qué días y horarios están abiertos.
- en modo `seat_pool`, aportar la capacidad por franja.
- en modo `fixed_tables`, servir para construir slots habilitados.

### 3. `availability_overrides`

Tabla para excepciones por fecha.

Campos principales:

- `id`
- `date`
- `is_closed`
- `start_time` nullable
- `end_time` nullable
- `seat_capacity` nullable
- `note`
- `created_at`
- `updated_at`

Responsabilidad:

- cerrar una fecha completa,
- ajustar horarios,
- reducir o ampliar cupos puntuales.

### 4. `restaurant_tables`

Tabla de mesas físicas.

Campos principales:

- `id`
- `name`
- `capacity`
- `is_active`
- `sort_order`
- `notes`
- `created_at`
- `updated_at`

Responsabilidad:

- representar las mesas cuando el modo activo es `fixed_tables`.

### 5. `reservations`

Tabla de reservas.

Campos principales:

- `id`
- `reservation_date`
- `reservation_time`
- `party_size`
- `guest_name`
- `guest_phone`
- `guest_email`
- `notes`
- `status` (`pending`, `confirmed`, `cancelled`)
- `capacity_mode_snapshot`
- `created_at`
- `updated_at`

Responsabilidad:

- almacenar la reserva del cliente,
- conservar el modo usado al momento de reservar.

### 6. `reservation_table_assignments`

Tabla de relación reserva-mesa.

Campos principales:

- `id`
- `reservation_id`
- `table_id`
- `created_at`

Responsabilidad:

- guardar la asignación de una reserva a una o varias mesas en modo `fixed_tables`.

## Reglas de Negocio

### Modo `fixed_tables`

- Solo cuenta mesas activas.
- Una reserva se acepta si existe:
  - una mesa individual con capacidad suficiente, o
  - una combinación de mesas cuya suma alcance la cantidad de personas.
- Se elegirá la combinación válida más chica posible para evitar desperdicio de capacidad.
- Si una reserva está `cancelled`, deja de bloquear capacidad.

### Modo `seat_pool`

- Cada franja consume cupos de `seat_capacity`.
- La reserva se acepta si `capacidad_total - reservas_confirmadas_o_pending >= party_size`.
- Si una fecha tiene override con capacidad específica, esa capacidad reemplaza la regla semanal.

### Reglas comunes

- Lunes puede quedar cerrado por configuración, no hardcodeado.
- El calendario público marcará un día como no disponible si:
  - está fuera de la ventana de reserva,
  - la regla semanal lo deshabilita,
  - hay override de cierre total,
  - o no queda ningún horario disponible.
- Los horarios se deshabilitan si no tienen capacidad suficiente para la cantidad de personas elegida.

## Diseño de `/reservas`

La experiencia pública actual se conservará visualmente, pero la lógica cambiará.

Flujo propuesto:

1. El usuario elige fecha.
2. El sistema consulta disponibilidad real de ese día.
3. El usuario elige horario entre los slots disponibles.
4. El usuario elige cantidad de personas.
5. El sistema vuelve a validar disponibilidad con esa cantidad.
6. El usuario completa datos.
7. Se crea la reserva en Supabase.
8. Si el modo es `fixed_tables`, se intenta persistir asignación de mesa(s).
9. Se muestra estado de éxito real o error.

Ajuste importante:

- Conviene mover la elección de cantidad de personas antes de la elección final de horario o recalcular horarios al cambiar party size.
- Para minimizar cambios visuales, podemos mantener el paso actual, pero al entrar en `time` cargar slots base y al confirmar party size revalidar.
- Si el horario elegido dejó de estar disponible tras elegir personas, el usuario vuelve al paso de horario con feedback claro.

## Diseño de `/admin`

Página demo sin auth con shell visual consistente con el sitio.

Bloques principales:

### 1. Configuración general

- toggle de modo:
  - `Mesas fijas`
  - `Capacidad por sillas`
- duración de reserva
- ventana máxima de reserva
- tamaño máximo de grupo
- intervalo entre slots

### 2. Gestión de mesas

Visible y editable para mostrar la idea incluso si no es el modo activo.

- listado de mesas
- alta de mesa
- edición de nombre/capacidad/estado
- eliminación lógica o desactivación

### 3. Disponibilidad semanal

- reglas por día de la semana
- abrir/cerrar día
- hora inicio/fin
- capacidad por sillas para ese día
- aplicar preset rápido

### 4. Presets

Para la demo no hace falta una tabla separada inicialmente.

Se pueden ofrecer presets frontend que completan formularios, por ejemplo:

- `Cena estándar`
- `Brunch domingo`
- `Día cerrado`

Si más adelante hiciera falta persistencia de presets, se puede agregar `availability_presets`.

### 5. Overrides por fecha

- cerrar fecha puntual
- modificar rango horario
- ajustar cupos
- nota interna

### 6. Reservas

- listado de reservas
- filtros por fecha y estado
- cambio de estado simple
- visualización de mesa asignada o consumo de cupos

## API / Servicios

Se crearán utilidades y acciones para:

- obtener configuración del restaurante,
- obtener reglas semanales,
- obtener overrides,
- obtener mesas,
- obtener reservas por fecha,
- calcular disponibilidad por día,
- calcular slots disponibles,
- crear reserva,
- crear/editar mesas,
- crear/editar reglas semanales,
- crear/editar overrides,
- listar reservas para admin.

## Estructura Técnica Propuesta

Archivos nuevos esperados:

- `lib/supabase/client.ts`
- `lib/supabase/server.ts`
- `lib/types/reservations.ts`
- `lib/reservations/availability.ts`
- `lib/reservations/slots.ts`
- `lib/reservations/admin.ts`
- `app/admin/page.tsx`
- `app/api/reservations/route.ts` o server actions equivalentes
- `app/api/admin/...` para mesas, reglas y overrides
- `supabase/schema.sql`
- `.env.example`

Posible refactor del componente actual:

- extraer lógica de reserva desde `components/restaurant/reservation-section.tsx`
- separar consultas y tipos para que el componente quede más mantenible

## SQL

El archivo `.sql` debe incluir:

- creación de enums
- creación de tablas
- foreign keys
- índices por fecha/estado
- timestamps y triggers de `updated_at` si se desea
- datos seed mínimos:
  - una fila en `restaurant_settings`
  - algunas reglas semanales
  - algunas mesas demo

## Variables de Entorno

`.env.example` tendrá como mínimo:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

Uso esperado:

- `anon key` para lecturas públicas seguras y operaciones permitidas.
- `service role` solo en server code para operaciones administrativas demo.

## Manejo de Errores

- Si faltan variables de entorno, la UI debe mostrar un estado claro en admin y reservas.
- Si Supabase falla, el usuario no debe quedar en un éxito falso.
- La reserva debe confirmarse solo si la escritura fue exitosa.
- La asignación de mesas debe ser transaccional en lo posible desde lógica server.

## Riesgos y Decisiones

### Riesgo 1: carrera entre dos reservas simultáneas

Como demo, podemos resolver con una validación server-side inmediata antes de insertar y una segunda verificación para asignación. No será infalible a escala alta, pero sí consistente para una demo realista.

### Riesgo 2: complejidad de combinación de mesas

Vamos a usar una estrategia simple:

- buscar primero mesa única,
- si no existe, probar combinaciones ordenadas por menor capacidad sobrante,
- cortar al encontrar la mejor opción razonable.

### Riesgo 3: UI actual asume mocks

Se resolverá reemplazando `BLOCKED_DATES` y `timeSlots` hardcodeados por datos calculados.

## Testing y Verificación

Validaciones mínimas deseadas:

- cálculo correcto de días no disponibles,
- cálculo correcto de slots según reglas semanales,
- bloqueo de horarios completos,
- creación exitosa de reserva,
- asignación de mesa en modo `fixed_tables`,
- consumo de cupos en modo `seat_pool`,
- admin capaz de crear mesas y reglas.

## Resultado Esperado

Al finalizar:

- `/reservas` funcionará con Supabase y disponibilidad real.
- `/admin` permitirá administrar operación demo del restaurante.
- el proyecto tendrá esquema SQL y variables de entorno documentadas.
- la app seguirá manteniendo la estética actual mientras suma backend real.
