# Alma Bistró Admin Floor Planner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert the Alma Bistró admin into a visual floor planner with persistent layout data, a simplified weekly hours editor, adjacent-table assignment logic, and an online group-size cap backed by Supabase.

**Architecture:** Keep `restaurant_tables` as the operational source of truth, add `restaurant_floors` and `floor_plan_items` for the visual plan, and extend the reservation engine with `table_assignment_mode` plus `max_online_party_size`. Reuse the existing availability and assignment flow wherever possible, adding layout-aware adjacency and a focused `/api/admin/layout` surface instead of scattering geometry writes across table CRUD.

**Tech Stack:** Next.js App Router, React 19, TypeScript, Supabase JS, Zod, date-fns, Tailwind CSS, shadcn/ui.

---

### Task 1: Extend the Supabase schema for layout and assignment settings

**Files:**
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\supabase\schema.sql`

- [ ] **Step 1: Add a new assignment mode enum and settings columns**

```sql
do $$
begin
  if not exists (
    select 1
    from pg_type
    where typname = 'table_assignment_mode'
  ) then
    create type table_assignment_mode as enum ('exact_table', 'adjacent_combination');
  end if;
end
$$;

alter table if exists public.restaurant_settings
  add column if not exists table_assignment_mode table_assignment_mode not null default 'exact_table',
  add column if not exists max_online_party_size integer not null default 10
    check (max_online_party_size >= 1);
```

- [ ] **Step 2: Create `restaurant_floors` and `floor_plan_items` with foreign keys, checks, and triggers**

```sql
create table if not exists public.restaurant_floors (
  id uuid primary key default gen_random_uuid(),
  settings_id uuid not null references public.restaurant_settings(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  width integer not null default 1200 check (width >= 400),
  height integer not null default 800 check (height >= 300),
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint restaurant_floors_unique_name unique (settings_id, name)
);

create table if not exists public.floor_plan_items (
  id uuid primary key default gen_random_uuid(),
  settings_id uuid not null references public.restaurant_settings(id) on delete cascade,
  floor_id uuid not null references public.restaurant_floors(id) on delete cascade,
  table_id uuid references public.restaurant_tables(id) on delete cascade,
  type text not null check (type in ('table', 'wall')),
  label text,
  x numeric(10,2) not null default 0,
  y numeric(10,2) not null default 0,
  width numeric(10,2) not null check (width > 0),
  height numeric(10,2) not null check (height > 0),
  rotation numeric(10,2) not null default 0,
  z_index integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint floor_plan_items_table_type_check check (
    (type = 'table' and table_id is not null) or
    (type = 'wall' and table_id is null)
  ),
  constraint floor_plan_items_unique_table unique (table_id)
);
```

- [ ] **Step 3: Add indexes, triggers, and seed defaults for the existing demo restaurant**

```sql
create index if not exists restaurant_floors_lookup_idx
  on public.restaurant_floors (settings_id, is_active, sort_order);

create index if not exists floor_plan_items_floor_idx
  on public.floor_plan_items (settings_id, floor_id, z_index);

drop trigger if exists set_restaurant_floors_updated_at on public.restaurant_floors;
create trigger set_restaurant_floors_updated_at
before update on public.restaurant_floors
for each row
execute function public.set_updated_at();

drop trigger if exists set_floor_plan_items_updated_at on public.floor_plan_items;
create trigger set_floor_plan_items_updated_at
before update on public.floor_plan_items
for each row
execute function public.set_updated_at();
```

- [ ] **Step 4: Seed the new settings defaults without clobbering existing data**

```sql
update public.restaurant_settings
set
  table_assignment_mode = coalesce(table_assignment_mode, 'exact_table'::table_assignment_mode),
  max_online_party_size = greatest(coalesce(max_online_party_size, 10), 1)
where slug = 'default';
```

- [ ] **Step 5: Verify the schema file contains the new tables, columns, and triggers**

Run: `Get-Content supabase\schema.sql`
Expected: includes `table_assignment_mode`, `max_online_party_size`, `restaurant_floors`, and `floor_plan_items`

### Task 2: Extend reservation domain types for layout and admin payloads

**Files:**
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\lib\types\reservations.ts`

- [ ] **Step 1: Add new assignment-mode constants and types**

```ts
export const TABLE_ASSIGNMENT_MODES = [
  "exact_table",
  "adjacent_combination",
] as const

export type TableAssignmentMode = (typeof TABLE_ASSIGNMENT_MODES)[number]
```

- [ ] **Step 2: Add the new settings properties**

```ts
export interface RestaurantSettings extends TimestampedRecord {
  slug: string
  restaurant_name: string
  timezone: string
  capacity_mode: CapacityMode
  table_assignment_mode: TableAssignmentMode
  max_online_party_size: number
  min_party_size: number
  max_party_size: number
  // ...
}
```

- [ ] **Step 3: Define floor-plan records and insert shapes**

```ts
export interface RestaurantFloor extends TimestampedRecord {
  settings_id: string
  name: string
  sort_order: number
  width: number
  height: number
  is_active: boolean
}

export interface FloorPlanItem extends TimestampedRecord {
  settings_id: string
  floor_id: string
  table_id: string | null
  type: "table" | "wall"
  label: string | null
  x: number
  y: number
  width: number
  height: number
  rotation: number
  z_index: number
  metadata: Record<string, unknown>
}
```

- [ ] **Step 4: Add admin-facing helper types for occupancy and selected-table details**

```ts
export interface AdminTableReservationSummary {
  reservation_id: string
  guest_name: string
  party_size: number
  service_date: ISODateString
  service_time: TimeString
  status: ReservationStatus
}

export interface AdminTableOccupancy {
  table_id: string
  occupied: boolean
  reservation_count: number
}
```

- [ ] **Step 5: Verify TypeScript syntax stays clean**

Run: `npx tsc --noEmit`
Expected: no type syntax errors from the expanded reservations types

### Task 3: Expand Supabase query helpers for floors, layout items, and assignment settings

**Files:**
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\lib\reservations\queries.ts`

- [ ] **Step 1: Map the new settings fields in `mapSettingsRow`**

```ts
function mapSettingsRow(row: Record<string, unknown>): RestaurantSettings {
  return {
    id: String(row.id),
    slug: String(row.slug),
    restaurant_name: String(row.restaurant_name),
    timezone: String(row.timezone),
    capacity_mode: row.capacity_mode as RestaurantSettings["capacity_mode"],
    table_assignment_mode:
      row.table_assignment_mode as RestaurantSettings["table_assignment_mode"],
    max_online_party_size: Number(row.max_online_party_size),
    // ...
  }
}
```

- [ ] **Step 2: Add row mappers for floors and plan items**

```ts
function mapFloorRow(row: Record<string, unknown>): RestaurantFloor {
  return {
    id: String(row.id),
    settings_id: String(row.settings_id),
    name: String(row.name),
    sort_order: Number(row.sort_order),
    width: Number(row.width),
    height: Number(row.height),
    is_active: Boolean(row.is_active),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  }
}
```

- [ ] **Step 3: Add loaders for floors and layout items**

```ts
export async function loadRestaurantFloors(
  client: SupabaseAdminClient,
  settingsId: string,
): Promise<RestaurantFloor[]> {
  const { data, error } = await client
    .from("restaurant_floors")
    .select("*")
    .eq("settings_id", settingsId)
    .order("sort_order", { ascending: true })

  if (error) {
    throwQueryError("load restaurant floors", error.message, { settings_id: settingsId }, error)
  }

  return (data ?? []).map(mapFloorRow)
}
```

- [ ] **Step 4: Add simple CRUD helpers for floors and layout items to reuse in admin routes**

```ts
export async function upsertFloorPlanItems(
  client: SupabaseAdminClient,
  payload: FloorPlanItemInsert[],
) {
  const { data, error } = await client
    .from("floor_plan_items")
    .upsert(payload)
    .select("*")

  if (error) {
    throwQueryError("upsert floor plan items", error.message, {}, error)
  }

  return (data ?? []).map(mapFloorPlanItemRow)
}
```

- [ ] **Step 5: Verify the query layer still compiles**

Run: `npx tsc --noEmit`
Expected: no missing imports or mapper mismatches in `lib/reservations/queries.ts`

### Task 4: Add layout utilities for default plans, table geometry, and adjacency

**Files:**
- Create: `C:\Users\lucia\Downloads\Alma Bistró\lib\reservations\layout.ts`

- [ ] **Step 1: Define default floor and grid-seeding helpers**

```ts
export function buildDefaultFloor(settingsId: string): RestaurantFloorInsert {
  return {
    settings_id: settingsId,
    name: "Salón principal",
    sort_order: 0,
    width: 1200,
    height: 820,
    is_active: true,
  }
}
```

- [ ] **Step 2: Add a helper that creates table items for existing operational tables**

```ts
export function buildSeedTableItems(params: {
  settingsId: string
  floorId: string
  tables: RestaurantTable[]
}): FloorPlanItemInsert[] {
  return params.tables.map((table, index) => ({
    settings_id: params.settingsId,
    floor_id: params.floorId,
    table_id: table.id,
    type: "table",
    label: table.name,
    x: 80 + (index % 4) * 220,
    y: 80 + Math.floor(index / 4) * 160,
    width: 120,
    height: 84,
    rotation: 0,
    z_index: index,
    metadata: {},
  }))
}
```

- [ ] **Step 3: Add bounding-box helpers that ignore rotation for adjacency**

```ts
export interface LayoutBounds {
  left: number
  top: number
  right: number
  bottom: number
}

export function getItemBounds(item: Pick<FloorPlanItem, "x" | "y" | "width" | "height">): LayoutBounds {
  return {
    left: item.x,
    top: item.y,
    right: item.x + item.width,
    bottom: item.y + item.height,
  }
}
```

- [ ] **Step 4: Add adjacency graph and connected-set utilities**

```ts
export function areItemsAdjacent(a: FloorPlanItem, b: FloorPlanItem, threshold = 32) {
  const aBox = expandBounds(getItemBounds(a), threshold)
  const bBox = expandBounds(getItemBounds(b), threshold)

  return !(
    aBox.right < bBox.left ||
    aBox.left > bBox.right ||
    aBox.bottom < bBox.top ||
    aBox.top > bBox.bottom
  )
}
```

- [ ] **Step 5: Verify the utility module has no type errors**

Run: `npx tsc --noEmit`
Expected: `layout.ts` compiles and exports its helpers cleanly

### Task 5: Upgrade assignment logic to use `table_assignment_mode` and layout-aware adjacency

**Files:**
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\lib\reservations\assignment.ts`
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\lib\reservations\availability.ts`

- [ ] **Step 1: Add a predicate builder that combines geometry and `combinable_group` filtering**

```ts
export function buildAdjacentCombinationPredicate(params: {
  itemsByTableId: Map<string, FloorPlanItem>
  floorsById: Map<string, RestaurantFloor>
  threshold?: number
}): TableCombinationPredicate {
  return (tables) => {
    if (tables.length < 2) {
      return true
    }

    const items = tables.map((table) => params.itemsByTableId.get(table.id)).filter(Boolean)

    if (items.length !== tables.length) {
      return false
    }

    return isConnectedByAdjacency(tables, items as FloorPlanItem[])
  }
}
```

- [ ] **Step 2: Keep single-table matching as the first choice in every fixed-table search**

```ts
const singleTableMatch = activeTables
  .filter((table) => isTableEligibleForParty(table, partySize))
  .map((table) => finalizeAssignmentResult([table], partySize))
  .sort(compareAssignments)[0]

if (singleTableMatch) {
  return singleTableMatch
}
```

- [ ] **Step 3: Change combination ranking to prioritize fewer tables before waste**

```ts
function compareAssignments(a: TableAssignmentResult, b: TableAssignmentResult) {
  return (
    a.tables.length - b.tables.length ||
    a.waste - b.waste ||
    a.tableIds.join("|").localeCompare(b.tableIds.join("|"))
  )
}
```

- [ ] **Step 4: Thread the combination predicate through occupied-table resolution and slot availability**

```ts
const fixedTablesResult = getFixedTablesAvailability({
  ...baseInput,
  tables,
  assignments,
  maxTablesPerAssignment,
  isTableCombinationAllowed,
})
```

- [ ] **Step 5: Verify the assignment engine still compiles**

Run: `npx tsc --noEmit`
Expected: no type regressions in `assignment.ts` or `availability.ts`

### Task 6: Update reservation services for online group limits and layout-aware assignments

**Files:**
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\lib\reservations\service.ts`

- [ ] **Step 1: Add a guard for `max_online_party_size` distinct from `max_party_size`**

```ts
function assertPartySizeAllowedForOnline(settings: RestaurantSettings, partySize: number) {
  if (partySize > settings.max_online_party_size) {
    throw new ReservationServiceError(
      409,
      "contact_required_for_large_party",
      `Online reservations are only available up to ${settings.max_online_party_size} guests.`,
      { max_online_party_size: settings.max_online_party_size },
    )
  }
}
```

- [ ] **Step 2: Load floors and plan items into the availability dataset**

```ts
interface AvailabilityDataset {
  settings: RestaurantSettings
  rules: AvailabilityRule[]
  overrides: AvailabilityOverride[]
  tables: RestaurantTable[]
  floors: RestaurantFloor[]
  floorPlanItems: FloorPlanItem[]
  reservations: Reservation[]
  assignments: ReservationTableAssignment[]
}
```

- [ ] **Step 3: Build the adjacency predicate only when `table_assignment_mode` allows combinations**

```ts
const combinationPredicate =
  dataset.settings.table_assignment_mode === "adjacent_combination"
    ? buildAdjacentCombinationPredicate({
        itemsByTableId: new Map(dataset.floorPlanItems.filter((item) => item.table_id).map((item) => [item.table_id!, item])),
        floorsById: new Map(dataset.floors.map((floor) => [floor.id, floor])),
      })
    : undefined
```

- [ ] **Step 4: Use the new predicate in daily availability and reservation assignment checks**

```ts
const day = getDateAvailability({
  date,
  window: resolvedWindow.window,
  reservations,
  requestedPartySize: partySize,
  tables: dataset.tables,
  assignments,
  isTableCombinationAllowed: combinationPredicate,
  // ...
})
```

- [ ] **Step 5: Verify the reservation service compiles**

Run: `npx tsc --noEmit`
Expected: no missing dataset fields, imports, or predicate wiring errors

### Task 7: Expand admin API contracts for settings, dashboard data, and safe table deletion

**Files:**
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\app\api\admin\settings\route.ts`
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\app\api\admin\dashboard\route.ts`
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\app\api\admin\tables\route.ts`

- [ ] **Step 1: Extend the settings schema to accept the new admin-facing fields**

```ts
const settingsSchema = z.object({
  restaurant_name: z.string().trim().min(1).optional(),
  table_assignment_mode: z.enum(["exact_table", "adjacent_combination"]).optional(),
  max_online_party_size: z.number().int().min(1).optional(),
  // existing fields...
})
```

- [ ] **Step 2: Include floors, floor-plan items, and assignment summaries in dashboard responses**

```ts
const [rules, overrides, tables, floors, floorPlanItems, reservations] = await Promise.all([
  loadAvailabilityRules(client, settings.id),
  loadAvailabilityOverrides(client, settings.id, startDate, endDate),
  loadRestaurantTables(client, settings.id),
  loadRestaurantFloors(client, settings.id),
  loadFloorPlanItems(client, settings.id),
  loadReservations(client, settings.id, parsedDate, parsedDate),
])
```

- [ ] **Step 3: Make table deletion fall back to deactivation when assignments exist**

```ts
const hasAssignments = await client
  .from("reservation_table_assignments")
  .select("id", { count: "exact", head: true })
  .eq("settings_id", settings.id)
  .eq("table_id", payload.id)

if ((hasAssignments.count ?? 0) > 0) {
  const { data, error } = await client
    .from("restaurant_tables")
    .update({ is_active: false })
    .eq("id", payload.id)
    .eq("settings_id", settings.id)
    .select("*")
    .single()
}
```

- [ ] **Step 4: Keep capacity validation strict in POST/PATCH table payloads**

```ts
const createTableSchema = z.object({
  name: z.string().trim().min(1),
  seats_min: z.number().int().min(1),
  seats_max: z.number().int().min(1),
  // ...
}).refine((value) => value.seats_max >= value.seats_min, {
  message: "seats_max must be greater than or equal to seats_min",
  path: ["seats_max"],
})
```

- [ ] **Step 5: Verify admin route types remain valid**

Run: `npx tsc --noEmit`
Expected: no route-level type errors from the expanded admin payloads

### Task 8: Add a dedicated layout admin API for floors, items, and automatic initialization

**Files:**
- Create: `C:\Users\lucia\Downloads\Alma Bistró\app\api\admin\layout\route.ts`

- [ ] **Step 1: Define Zod schemas for loading, seeding, and saving the floor planner**

```ts
const saveLayoutSchema = z.object({
  floors: z.array(z.object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(1),
    sort_order: z.number().int().min(0),
    width: z.number().positive(),
    height: z.number().positive(),
    is_active: z.boolean(),
  })),
  items: z.array(z.object({
    id: z.string().uuid().optional(),
    floor_id: z.string().uuid(),
    table_id: z.string().uuid().nullable(),
    type: z.enum(["table", "wall"]),
    x: z.number(),
    y: z.number(),
    width: z.number().positive(),
    height: z.number().positive(),
    rotation: z.number(),
    z_index: z.number().int(),
    label: z.string().trim().max(120).nullable().optional(),
  })),
})
```

- [ ] **Step 2: Implement `GET` to return or initialize a layout when missing**

```ts
export async function GET() {
  const { client, settings } = await getAdminContext()
  const tables = await loadRestaurantTables(client, settings.id)
  const floors = await loadRestaurantFloors(client, settings.id)

  if (floors.length === 0) {
    const floor = await insertRestaurantFloor(client, buildDefaultFloor(settings.id))
    const items = await upsertFloorPlanItems(client, buildSeedTableItems({
      settingsId: settings.id,
      floorId: floor.id,
      tables,
    }))

    return NextResponse.json({ data: { floors: [floor], items } })
  }
}
```

- [ ] **Step 3: Implement `PATCH` to upsert floors and items in a single request**

```ts
export async function PATCH(request: NextRequest) {
  const body = await request.json()
  const payload = saveLayoutSchema.parse(body)
  const { client, settings } = await getAdminContext()

  const floors = await upsertRestaurantFloors(client, payload.floors.map((floor) => ({
    settings_id: settings.id,
    ...floor,
  })))

  const items = await upsertFloorPlanItems(client, payload.items.map((item) => ({
    settings_id: settings.id,
    ...item,
  })))

  return NextResponse.json({ data: { floors, items } })
}
```

- [ ] **Step 4: Implement `DELETE` for visual-only walls and optional floor cleanup**

```ts
export async function DELETE(request: NextRequest) {
  const body = await request.json()
  const payload = deleteLayoutSchema.parse(body)
  const { client, settings } = await getAdminContext()

  await client
    .from("floor_plan_items")
    .delete()
    .eq("id", payload.item_id)
    .eq("settings_id", settings.id)
}
```

- [ ] **Step 5: Verify the new layout route compiles**

Run: `npx tsc --noEmit`
Expected: `/api/admin/layout` builds cleanly with the new schemas and helpers

### Task 9: Refactor the admin UI into a focused floor planner and simplified weekly hours editor

**Files:**
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\admin-dashboard.tsx`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\admin\floor-planner.tsx`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\admin\table-detail-panel.tsx`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\admin\weekly-hours-editor.tsx`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\admin\layout-toolbar.tsx`

- [ ] **Step 1: Replace the current tab model with only `tables` and `rules`**

```tsx
<Tabs defaultValue="tables" className="w-full">
  <TabsList className="grid w-full max-w-md grid-cols-2">
    <TabsTrigger value="tables">Mesas</TabsTrigger>
    <TabsTrigger value="rules">Horarios</TabsTrigger>
  </TabsList>
</Tabs>
```

- [ ] **Step 2: Add a floor-planner data model to the dashboard response state**

```ts
interface DashboardResponse {
  settings: RestaurantSettings
  rules: AvailabilityRule[]
  tables: RestaurantTable[]
  floors: RestaurantFloor[]
  floor_plan_items: FloorPlanItem[]
  reservations: Reservation[]
  selected_date: string
  selected_month: string
}
```

- [ ] **Step 3: Build the `Mesas` tab around the new planner component**

```tsx
<TabsContent value="tables" className="mt-6">
  <FloorPlanner
    settings={settings}
    tables={tables}
    floors={floors}
    items={floorPlanItems}
    reservations={reservations}
    selectedDate={selectedDate}
    onSaveLayout={saveLayout}
    onSaveTable={saveTable}
    onDeleteTable={deleteTable}
    onSaveSettings={saveSettings}
  />
</TabsContent>
```

- [ ] **Step 4: Replace the old weekly rules view with a one-rule-per-day editor**

```tsx
<WeeklyHoursEditor
  settings={settings}
  rules={rules}
  onChange={setRules}
  onSave={saveRules}
/>
```

- [ ] **Step 5: Verify the admin dashboard compiles after the split**

Run: `npx tsc --noEmit`
Expected: no missing props, component imports, or stale tab references

### Task 10: Implement drag, selection, zoom, and right-panel flows for the planner

**Files:**
- Create: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\admin\floor-planner.tsx`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\admin\table-detail-panel.tsx`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\admin\layout-toolbar.tsx`

- [ ] **Step 1: Render the planner canvas with warm styling and selected occupancy states**

```tsx
<div className="relative overflow-hidden rounded-[28px] border border-sand/80 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.9),rgba(246,237,224,0.92))] shadow-inner">
  {visibleItems.map((item) => (
    <button
      key={item.id}
      className={cn(
        "absolute rounded-2xl transition-shadow",
        item.type === "table" && occupiedTableIds.has(item.table_id!) && "bg-terracotta text-ivory",
        item.type === "table" && selectedItemId === item.id && "ring-2 ring-espresso/70",
      )}
      style={{
        transform: `translate(${item.x}px, ${item.y}px) rotate(${item.rotation}deg)`,
        width: `${item.width}px`,
        height: `${item.height}px`,
      }}
    />
  ))}
</div>
```

- [ ] **Step 2: Add pointer-event dragging for tables in edit mode**

```tsx
function handlePointerDown(itemId: string, event: React.PointerEvent<HTMLButtonElement>) {
  if (!isEditing) {
    return
  }

  event.currentTarget.setPointerCapture(event.pointerId)
  setDragState({
    itemId,
    originX: event.clientX,
    originY: event.clientY,
  })
}
```

- [ ] **Step 3: Limit wall transforms to move, rotate, and resize controls**

```tsx
{selectedWall ? (
  <div className="grid gap-3">
    <Input type="number" value={selectedWall.width} onChange={updateSelectedWallWidth} />
    <Input type="number" value={selectedWall.height} onChange={updateSelectedWallHeight} />
    <Input type="number" value={selectedWall.rotation} onChange={updateSelectedWallRotation} />
  </div>
) : null}
```

- [ ] **Step 4: Show table details, adjacent tables, and reservations in the right panel**

```tsx
<TableDetailPanel
  table={selectedTable}
  floor={selectedFloor}
  adjacentTables={adjacentTables}
  reservations={selectedTableReservations}
  onSave={handleSaveSelectedTable}
  onDelete={handleDeleteSelectedTable}
/>
```

- [ ] **Step 5: Verify the planner interactions compile**

Run: `npx tsc --noEmit`
Expected: no React event-type errors or missing planner state fields

### Task 11: Update weekly rules handling to preserve multi-turno internally while exposing a single visible band

**Files:**
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\admin-dashboard.tsx`
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\app\api\admin\rules\route.ts`

- [ ] **Step 1: Change admin-side rule mapping to pick the first active rule by `start_time`**

```ts
function mapDashboardRules(rules: AvailabilityRule[]) {
  return WEEK_DAYS.map((day) => {
    const existing = rules
      .filter((rule) => rule.day_of_week === day.value && rule.is_active)
      .sort((a, b) => a.start_time.localeCompare(b.start_time))[0]

    return existing ? mapRuleToForm(existing) : makeEmptyRule(day.value)
  })
}
```

- [ ] **Step 2: Update the rules route to replace only the visible primary band per selected day**

```ts
const existingRules = await client
  .from("availability_rules")
  .select("*")
  .eq("settings_id", settings.id)
  .in("day_of_week", dayValues)

// keep secondary rules intact, update/create the primary visible rule
```

- [ ] **Step 3: Persist the visible band with the current settings defaults where needed**

```ts
const primaryRulePayload = {
  settings_id: settings.id,
  day_of_week: rule.day_of_week,
  label: rule.label ?? null,
  is_active: true,
  start_time: rule.start_time,
  end_time: rule.end_time,
  last_seating_time: rule.last_seating_time ?? rule.end_time,
  capacity_mode: settings.capacity_mode,
  max_covers_per_slot: rule.max_covers_per_slot ?? settings.max_covers_per_slot,
  slot_interval_minutes: rule.slot_interval_minutes ?? settings.slot_interval_minutes,
  reservation_duration_minutes:
    rule.reservation_duration_minutes ?? settings.default_reservation_duration_minutes,
}
```

- [ ] **Step 4: Add a technical note to the admin UI copy**

```tsx
<p className="text-xs text-muted-foreground">
  La UI semanal muestra la primera regla activa del día. Reglas adicionales siguen soportadas internamente.
</p>
```

- [ ] **Step 5: Verify the rules flow compiles**

Run: `npx tsc --noEmit`
Expected: no rule-route or dashboard mapping errors

### Task 12: Update the public reservation flow for the >10 guests contact path

**Files:**
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\reservation-section.tsx`
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\lib\restaurant-data.ts`
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\app\api\reservations\route.ts`

- [ ] **Step 1: Add a small helper to derive a WhatsApp contact URL from the restaurant phone**

```ts
export function buildWhatsAppUrl(phone: string) {
  const digits = phone.replace(/\D/g, "")
  return `https://wa.me/${digits}`
}
```

- [ ] **Step 2: Stop the normal flow in the guest step when the requested group exceeds the online max**

```tsx
const exceedsOnlineLimit =
  reservation.guests > (availability?.settings.max_online_party_size ?? 10)

if (exceedsOnlineLimit) {
  setStep("details")
  return
}
```

- [ ] **Step 3: Replace the submit form with a contact card for large groups**

```tsx
{exceedsOnlineLimit ? (
  <div className="rounded-2xl border border-terracotta/30 bg-cream p-6">
    <p className="text-sm text-muted-foreground">
      Para grupos de más de 10 personas, contactanos por WhatsApp o teléfono para coordinar la reserva.
    </p>
    <div className="mt-4 flex flex-wrap gap-3">
      <Button asChild><a href={`tel:${RESTAURANT_INFO.phone}`}>Llamar</a></Button>
      <Button asChild variant="outline"><a href={buildWhatsAppUrl(RESTAURANT_INFO.phone)}>WhatsApp</a></Button>
    </div>
  </div>
) : (
  <form onSubmit={handleSubmit}>...</form>
)}
```

- [ ] **Step 4: Return a controlled API error when the payload exceeds `max_online_party_size`**

```ts
if (parsed.partySize > dataset.settings.max_online_party_size) {
  throw new ReservationServiceError(
    409,
    "contact_required_for_large_party",
    "For groups larger than the online limit, please contact the restaurant directly.",
    { max_online_party_size: dataset.settings.max_online_party_size },
  )
}
```

- [ ] **Step 5: Verify the public reservation flow compiles**

Run: `npx tsc --noEmit`
Expected: no prop or API contract mismatches in the public reservation flow

### Task 13: Run quality checks and document any environment blockers

**Files:**
- Verify: `C:\Users\lucia\Downloads\Alma Bistró\supabase\schema.sql`
- Verify: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\admin-dashboard.tsx`
- Verify: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\reservation-section.tsx`

- [ ] **Step 1: Run lint**

Run: `npm run lint`
Expected: passes or reports concrete lint issues to fix before completion

- [ ] **Step 2: Run a full TypeScript-aware production build**

Run: `npm run build`
Expected: Next.js production build succeeds

- [ ] **Step 3: If Supabase env vars block build/runtime checks, record that explicitly instead of masking it**

```text
If build or runtime verification fails because NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
or SUPABASE_SERVICE_ROLE_KEY are absent or invalid, stop and report the exact missing configuration.
```

- [ ] **Step 4: Manually sanity-check the highest-risk behaviors**

```text
1. New restaurants get a default floor and seeded table items
2. Table drag persists positions after reload
3. Walls persist move/resize/rotation
4. Adjacent-combination mode only combines nearby tables
5. Deleting a table with assignment history deactivates it instead of breaking records
6. Large-party public flow shows contact CTAs and API rejects direct POSTs
```
