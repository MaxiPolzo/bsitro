# Alma Bistró Admin Floor Planner Design

## Objetivo

Evolucionar el admin de Alma Bistró hacia una demo replicable de gestión de mesas y horarios con un floor planner visual persistido en Supabase, manteniendo la estética cálida y premium actual del proyecto y sin sobredimensionar la solución.

## Alcance

Este trabajo cubrirá:

- Reorganización del admin para mostrar solo dos tabs visibles:
  - `Mesas`
  - `Horarios`
- Persistencia de layout visual en Supabase con pisos y elementos de plano.
- Canvas operativo de mesas con drag and drop y panel lateral derecho.
- Edición simple del layout:
  - mover mesas
  - agregar mesas
  - agregar paredes
  - mover, rotar y redimensionar paredes
- Nuevo modo operativo visible para asignación de mesas:
  - `exact_table`
  - `adjacent_combination`
- Cálculo de adyacencia híbrido:
  - geometría del layout como fuente principal
  - `combinable_group` como filtro adicional
- Persistencia real de asignaciones en `reservation_table_assignments`.
- Tab `Horarios` con una sola franja visible por día.
- Límite explícito para reservas online de más de 10 personas mediante `max_online_party_size`.
- Validación frontend y backend para grupos mayores al máximo online.

## No Alcance

Por ahora no se incluirá:

- Editor avanzado tipo Figma.
- Resize libre de mesas.
- Cálculo de adyacencia usando rotación real de polígonos.
- UI visible para múltiples turnos por día.
- Auth para `/admin`.
- CRUD completo de reservas desde el admin.

## Resumen de Arquitectura

La implementación separará tres responsabilidades:

1. Datos operativos del restaurante:
   - `restaurant_settings`
   - `restaurant_tables`
   - `availability_rules`
   - `availability_overrides`
   - `reservations`
   - `reservation_table_assignments`

2. Datos visuales del plano:
   - `restaurant_floors`
   - `floor_plan_items`

3. Motor de disponibilidad y asignación:
   - reutiliza el flujo actual de `availability.ts`, `assignment.ts` y `service.ts`
   - incorpora `table_assignment_mode`
   - mantiene `capacity_mode` soportado internamente para no romper compatibilidad

Decisión principal:

- `restaurant_tables` seguirá siendo la fuente operativa de capacidad, estado y metadata de combinación.
- El plano visual vivirá en tablas separadas para no mezclar geometría y operación.

Tradeoff:

- Esta opción suma queries y sincronización respecto de guardar JSON en settings o geometría directo en mesas, pero deja un modelo mucho más limpio, replicable y extensible para otros restaurantes.

## Modelo de Datos

### 1. `restaurant_settings`

Se conservará la tabla actual y se agregarán:

- `table_assignment_mode`
  - enum o campo textual controlado con valores:
    - `exact_table`
    - `adjacent_combination`
- `max_online_party_size`
  - integer
  - default `10`
  - check `>= 1`

Responsabilidad:

- definir cómo se asignan mesas en modo operativo visible del admin
- limitar reservas online sin depender de `max_party_size`

Compatibilidad:

- `capacity_mode` no se elimina.
- seguirá soportando `fixed_tables` y `seat_pool` en el motor interno.
- la UI admin ya no expondrá ese toggle antiguo.

### 2. `restaurant_floors`

Nueva tabla para pisos o zonas.

Campos:

- `id`
- `settings_id`
- `name`
- `sort_order`
- `width`
- `height`
- `is_active`
- `created_at`
- `updated_at`

Responsabilidad:

- representar zonas como `Salón principal`, `Patio`, `Terraza`, etc.
- dar el contenedor lógico del plano

### 3. `floor_plan_items`

Nueva tabla para elementos visuales del plano.

Campos:

- `id`
- `settings_id`
- `floor_id`
- `table_id` nullable
- `type`
  - `table`
  - `wall`
- `label`
- `x`
- `y`
- `width`
- `height`
- `rotation`
- `z_index`
- `metadata` jsonb
- `created_at`
- `updated_at`

Responsabilidad:

- guardar geometría y orden visual de mesas y paredes
- mantener la relación entre mesa operativa y representación visual

Uso previsto de `metadata`:

- forma visual simple de mesa si hace falta
- flags de render no operativos

No se usarán campos innecesarios para decor u objetos complejos en esta versión.

### 4. `restaurant_tables`

Se conserva como entidad operativa.

Seguirá guardando:

- `name`
- `seats_min`
- `seats_max`
- `is_active`
- `combinable_group`
- `sort_order`
- `location`

Decisión de UI:

- el panel mostrará una capacidad única visible para simplificar.
- internamente se mantendrá `seats_min` y `seats_max`.
- la UI de esta demo editará principalmente `seats_max` como capacidad visible.
- `seats_min` se preservará de forma compatible y, si hace falta al crear nuevas mesas, se inicializará con una regla simple coherente con el tamaño elegido.

### 5. `availability_rules`

Se conserva la tabla actual.

Decisión de UI:

- el tab `Horarios` mostrará solo una franja visible por día.
- si existen varias reglas activas para un mismo día:
  - la UI cargará la primera activa ordenada por `start_time`
  - las reglas adicionales seguirán soportadas internamente

Comportamiento de guardado:

- el guardado desde la UI simple actualizará solo la franja principal mostrada para ese día
- no intentará convertir la UI en multi-turno

Nota técnica para documentación final:

- “La UI semanal muestra la primera regla activa del día; reglas adicionales siguen soportadas internamente.”

## UI de `/admin`

### Estructura General

El admin mantendrá la estética actual de Alma Bistró:

- serif elegante
- tonos terracotta, cream, espresso
- tarjetas suaves
- bordes redondeados
- jerarquía premium

Tabs visibles:

- `Mesas`
- `Horarios`

Tabs ocultos de la navegación visible:

- `Config`
- `Overrides`
- `Reservas`

Las APIs y tablas asociadas podrán seguir existiendo internamente si ayudan a compatibilidad, pero no se expondrán como navegación principal.

### Tab `Mesas`

#### Barra superior

Contendrá:

- selector de fecha
- selector de hora o rango simple
- referencia a duración efectiva
- toggle de asignación:
  - `Solo mesa exacta`
  - `Combinar adyacentes`
- botón `Editar layout`

#### Canvas central

Será un plano visto desde arriba con datos reales.

Mostrará:

- piso o zona actual
- mesas activas e inactivas
- paredes simples
- estados visuales:
  - libre
  - ocupada/reservada
  - seleccionada

Interacciones:

- fuera de modo edición:
  - lectura operativa
  - selección de mesa
- en modo edición:
  - drag de mesas
  - alta de mesa
  - alta de pared
  - mover/rotar/redimensionar paredes

Zoom/pan:

- zoom in
- zoom out
- reset view

Se priorizará una implementación simple con pointer events y transforms.

#### Toolbar de edición

Visible solo en modo edición.

Acciones:

- agregar mesa
- agregar pared
- duplicar elemento simple si aporta valor con bajo costo
- eliminar elemento visual seleccionado

#### Panel lateral derecho

Si no hay mesa seleccionada:

- resumen del piso
- total de mesas
- ocupadas/libres en el rango

Si hay mesa seleccionada:

- nombre
- capacidad
- activa/inactiva
- piso
- grupo combinable
- mesas adyacentes detectadas
- reservas del rango seleccionado
- botón guardar cambios
- botón eliminar mesa

Eliminar mesa:

- si la mesa tiene historial o asignaciones existentes, la acción será desactivación lógica
- se evitará borrar relaciones que puedan romper reservas existentes

### Tab `Horarios`

Mostrará una sola franja semanal visible por cada día.

Cada día tendrá:

- abierto/cerrado
- hora de apertura
- hora de cierre
- última reserva
- duración
- intervalo entre slots
- party size máximo visible si aplica

Habrá:

- botón global `Guardar horarios`
- presets rápidos discretos si ayudan a la demo

La UI será simple y no dependerá visualmente del tab `Config`.

## Layout Inicial

Si no existe layout todavía:

- se creará automáticamente un piso inicial para el restaurante
- se generará un `floor_plan_item` de tipo `table` para cada mesa existente
- las posiciones iniciales se distribuirán en una grilla limpia dentro del piso

Si existe una mesa operativa sin item visual:

- se generará automáticamente un item visual en posición libre razonable

Esto permite migrar el proyecto actual sin requerir intervención manual previa.

## Reglas de Adyacencia

La adyacencia será híbrida y pragmática.

### Fuente principal

Geometría del layout:

- misma zona o `floor_id`
- bounding boxes cercanas o superpuestas con un margen fijo configurable

Datos usados:

- `x`
- `y`
- `width`
- `height`

### Simplificación deliberada

Para esta demo:

- se ignorará `rotation` en el cálculo de adyacencia
- `rotation` se seguirá persistiendo para render y edición visual

Tradeoff:

- ignorar la rotación simplifica mucho el cálculo y lo vuelve más estable
- una mesa muy rotada puede no reflejar con precisión absoluta su borde real, pero es una concesión razonable para una demo mantenible

### `combinable_group`

No definirá adyacencia por sí solo.

Actuará como filtro complementario:

- si ambas mesas tienen `combinable_group` y son distintos:
  - no se combinan
- si comparten grupo:
  - la geometría aún debe validar cercanía
- si una o ambas no tienen grupo:
  - la geometría manda

## Lógica de Asignación

### Modo `exact_table`

Algoritmo:

1. tomar mesas activas
2. excluir mesas ocupadas en el rango
3. buscar mesa individual válida para el tamaño del grupo
4. elegir la de menor desperdicio
5. desempatar por:
   - menor `sort_order`
   - luego nombre
   - luego id

No habrá combinación de mesas en este modo.

### Modo `adjacent_combination`

Algoritmo:

1. ejecutar primero exactamente la misma búsqueda de mesa única que en `exact_table`
2. solo si no existe mesa individual válida:
   - buscar combinaciones de mesas
3. restricciones de combinación:
   - todas activas
   - todas libres en el rango
   - mismo `floor_id`
   - conjunto conectado por adyacencia geométrica
   - no violar filtro de `combinable_group`
4. prioridad de selección:
   - menor cantidad de mesas
   - luego menor desperdicio
   - luego menor `sort_order` agregado

Motivo del orden:

- para la demo visual y operativa importa más no “romper el salón” con combinaciones largas cuando una unión chica resuelve el grupo

## Ocupación y Solapamientos

Una mesa se considerará ocupada si tiene una reserva:

- `pending` o `confirmed`
- cuyo rango se solapa con el rango consultado

El rango operativo se construirá con:

- fecha seleccionada
- hora seleccionada
- duración efectiva del servicio para ese día

Si el usuario no seleccionó rango manual en `Mesas`:

- se usará hoy
- y una referencia práctica de “ahora” o la próxima franja disponible del día

El criterio será simple y consistente, no hiper sofisticado.

## Persistencia de Reservas

Al crear una reserva:

1. recalcular disponibilidad server-side
2. validar restricciones del restaurante
3. insertar la reserva
4. si corresponde, persistir `reservation_table_assignments`

Si falla la persistencia de asignaciones:

- se mantendrá la estrategia actual de cancelar automáticamente la reserva recién creada
- se devolverá error controlado

Esto prioriza consistencia operativa sobre éxito parcial.

## Límite de Reservas Online

Se agregará `max_online_party_size` con default `10`.

### Frontend público

Si el usuario intenta reservar más de 10 personas:

- no seguirá el flujo online normal
- verá un mensaje claro:
  - “Para grupos de más de 10 personas, contactanos por WhatsApp o teléfono para coordinar la reserva.”
- se mostrarán CTA a:
  - teléfono
  - WhatsApp construido desde `RESTAURANT_INFO.phone` si corresponde

El formulario seguirá pidiendo teléfono correctamente.

### Backend

El endpoint de creación de reservas validará también:

- si `partySize > max_online_party_size`
  - responder con error controlado
  - no crear reserva

Esto evita bypassear la regla mediante POST manual.

## APIs

### `GET /api/admin/dashboard`

Deberá ampliar su respuesta para incluir:

- floors
- floor plan items
- mesas
- reservas del rango o del día
- datos suficientes para pintar ocupación y panel lateral

### `POST/PATCH/DELETE /api/admin/tables`

Deberá soportar:

- creación y edición operativa de mesas
- estado activa/inactiva
- capacidad
- piso o sincronización con item visual cuando aplique

El delete visible funcionará como desactivación lógica cuando existan relaciones.

### `POST/PATCH /api/admin/layout` o equivalente

Habrá una API dedicada o una integración clara para persistir:

- cambios de posición de mesas
- altas y cambios de paredes
- pisos
- orden visual

La opción preferida es un endpoint separado de layout para no mezclar demasiado geometría con CRUD operativo de mesas.

### `PATCH /api/admin/settings`

Se actualizará para soportar:

- `table_assignment_mode`
- `max_online_party_size`

La UI visible dejará de exponer el toggle antiguo de `capacity_mode`.

### APIs públicas

`/api/reservations` y `/api/reservations/availability` se actualizarán para:

- respetar `max_online_party_size`
- usar `table_assignment_mode` en modo `fixed_tables`
- mantener compatibilidad con lógica actual

## Validaciones y Casos Límite

### Mesas

- no permitir capacidad menor a 1
- no permitir datos inconsistentes de capacidad
- mesa inactiva no participa en nuevas reservas
- si una mesa tiene reservas asignadas:
  - no hacer hard delete
  - desactivar

### Layout

- si una mesa se mueve, persistir coordenadas reales
- si una pared se mueve/rota/redimensiona, persistir sus cambios
- si no hay layout, generarlo automáticamente

### Asignación

- si se combinan mesas, todas deben estar libres en el rango
- no combinar mesas lejanas solo porque suman capacidad
- si una reserva existente queda con asignaciones inválidas al reevaluar ocupación:
  - el sistema seguirá usando el manejo defensivo actual de conflictos

### Horarios

- UI simple de una sola franja por día
- reglas extra internas no visibles se conservan

## Archivos Probables a Modificar

### Schema y tipos

- `C:\Users\lucia\Downloads\Alma Bistró\supabase\schema.sql`
- `C:\Users\lucia\Downloads\Alma Bistró\lib\types\reservations.ts`

### Queries y servicios

- `C:\Users\lucia\Downloads\Alma Bistró\lib\reservations\queries.ts`
- `C:\Users\lucia\Downloads\Alma Bistró\lib\reservations\assignment.ts`
- `C:\Users\lucia\Downloads\Alma Bistró\lib\reservations\availability.ts`
- `C:\Users\lucia\Downloads\Alma Bistró\lib\reservations\service.ts`

### Admin APIs

- `C:\Users\lucia\Downloads\Alma Bistró\app\api\admin\dashboard\route.ts`
- `C:\Users\lucia\Downloads\Alma Bistró\app\api\admin\tables\route.ts`
- `C:\Users\lucia\Downloads\Alma Bistró\app\api\admin\settings\route.ts`
- nuevo endpoint de layout

### UI admin

- `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\admin-dashboard.tsx`
- componentes auxiliares nuevos para canvas, panel lateral y horarios si el archivo actual queda demasiado grande

### UI pública

- `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\reservation-section.tsx`
- `C:\Users\lucia\Downloads\Alma Bistró\lib\restaurant-data.ts`

## Riesgos y Mitigaciones

### Riesgo 1: complejidad del canvas

Mitigación:

- no usar una librería pesada
- limitar edición a drag de mesas y transformación simple de paredes
- mantener la lectura operativa como prioridad

### Riesgo 2: conflictos entre datos operativos y visuales

Mitigación:

- `restaurant_tables` y `floor_plan_items` tendrán responsabilidades separadas
- item visual de mesa siempre referenciará una mesa operativa

### Riesgo 3: soporte histórico de multi-turno

Mitigación:

- la UI cargará solo la primera regla activa por día
- el resto queda soportado sin exponerse

### Riesgo 4: borrado de mesas con reservas previas

Mitigación:

- delete visible se resuelve como desactivación lógica cuando haya relaciones

## Resultado Esperado

Al finalizar:

- el admin mostrará solo `Mesas` y `Horarios`
- `Mesas` tendrá un floor planner visual persistido en Supabase
- las mesas serán movibles y operativas
- las paredes serán persistidas como elementos visuales simples
- el panel lateral mostrará contexto útil de la mesa seleccionada
- el modo de asignación visible será:
  - `Solo mesa exacta`
  - `Combinar adyacentes`
- la asignación respetará adyacencia real del layout
- `Horarios` permitirá editar una franja simple por cada día
- reservas online mayores a 10 personas quedarán bloqueadas con CTA de contacto

## Nota Operativa

Este diseño prioriza una demo sólida, clara y replicable antes que una solución totalmente general. Las decisiones de simplificación principales son:

- separación limpia entre plano visual y operación
- heurística de adyacencia por bounding boxes
- ignorar rotación para adyacencia
- una sola franja visible por día
- soft delete de mesas en vez de borrado agresivo
