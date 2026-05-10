# Alma Bistró Reservas Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrar reservas reales con Supabase, agregar un panel `/admin` demo para operar mesas y disponibilidad, y hacer que `/reservas` consulte capacidad real según el modo activo del restaurante.

**Architecture:** La app incorporará una capa de acceso a datos para Supabase, un motor de disponibilidad compartido entre la página pública y el admin, y endpoints/server actions para persistir configuraciones, mesas, overrides y reservas. El modo operativo (`fixed_tables` o `seat_pool`) definirá si la disponibilidad se calcula por asignación de mesas o por cupos por franja.

**Tech Stack:** Next.js App Router, React 19, TypeScript, Supabase JS, Server Routes/Actions, date-fns, Tailwind/shadcn.

---

### Task 1: Preparar dependencias, entorno y tipos base

**Files:**
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\package.json`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\.env.example`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\lib\types\reservations.ts`

- [ ] **Step 1: Add Supabase SDK to dependencies**

```json
{
  "dependencies": {
    "@supabase/supabase-js": "^2.49.8"
  }
}
```

- [ ] **Step 2: Create `.env.example` with required variables**

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

- [ ] **Step 3: Add domain types for settings, tables, rules, overrides, reservations, and availability results**

```ts
export type CapacityMode = "fixed_tables" | "seat_pool"

export interface RestaurantSettings {
  id: string
  capacity_mode: CapacityMode
  default_reservation_duration_minutes: number
  max_party_size: number
  booking_window_days: number
  slot_interval_minutes: number
}

export interface RestaurantTable {
  id: string
  name: string
  capacity: number
  is_active: boolean
  sort_order: number
  notes: string | null
}
```

- [ ] **Step 4: Install dependencies**

Run: `npm install`
Expected: `added ... packages` and lockfile updated without install errors

### Task 2: Crear clientes Supabase y helpers de configuración

**Files:**
- Create: `C:\Users\lucia\Downloads\Alma Bistró\lib\supabase\client.ts`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\lib\supabase\server.ts`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\lib\env.ts`
- Test: `C:\Users\lucia\Downloads\Alma Bistró\lib\env.ts`

- [ ] **Step 1: Write a failing verification by importing env helpers from a temporary build path**

```ts
export function getPublicSupabaseEnv() {
  throw new Error("not implemented")
}

export function getServiceSupabaseEnv() {
  throw new Error("not implemented")
}
```

- [ ] **Step 2: Verify current build fails if these helpers are imported by a route**

Run: `npm run build`
Expected: FAIL once the helper is referenced from code because the implementation is incomplete

- [ ] **Step 3: Implement env helpers and browser/server Supabase clients**

```ts
import { createClient } from "@supabase/supabase-js"

export function getPublicSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !anonKey) {
    throw new Error("Missing public Supabase environment variables")
  }

  return { url, anonKey }
}

export function createBrowserSupabaseClient() {
  const { url, anonKey } = getPublicSupabaseEnv()
  return createClient(url, anonKey)
}
```

- [ ] **Step 4: Verify build passes with the helpers in place**

Run: `npm run build`
Expected: PASS or, if envs are absent, build still passes because env access is only evaluated at runtime

### Task 3: Entregar el esquema SQL para Supabase

**Files:**
- Create: `C:\Users\lucia\Downloads\Alma Bistró\supabase\schema.sql`
- Test: `C:\Users\lucia\Downloads\Alma Bistró\supabase\schema.sql`

- [ ] **Step 1: Write the SQL schema with enums and tables**

```sql
create type capacity_mode as enum ('fixed_tables', 'seat_pool');
create type reservation_status as enum ('pending', 'confirmed', 'cancelled');

create table if not exists restaurant_settings (
  id uuid primary key default gen_random_uuid(),
  capacity_mode capacity_mode not null default 'fixed_tables',
  default_reservation_duration_minutes integer not null default 120,
  max_party_size integer not null default 12,
  booking_window_days integer not null default 60,
  slot_interval_minutes integer not null default 30,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```

- [ ] **Step 2: Add remaining tables, FKs, indexes, and seed rows**

```sql
create table if not exists restaurant_tables (...);
create table if not exists availability_rules (...);
create table if not exists availability_overrides (...);
create table if not exists reservations (...);
create table if not exists reservation_table_assignments (...);
```

- [ ] **Step 3: Verify the SQL file is present and readable**

Run: `Get-Content supabase\schema.sql`
Expected: outputs full schema including seed inserts for settings, weekly rules, and demo tables

### Task 4: Implementar el motor de disponibilidad compartido

**Files:**
- Create: `C:\Users\lucia\Downloads\Alma Bistró\lib\reservations\time.ts`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\lib\reservations\availability.ts`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\lib\reservations\assignment.ts`
- Test: `C:\Users\lucia\Downloads\Alma Bistró\lib\reservations\availability.ts`

- [ ] **Step 1: Write a failing availability test harness using pure functions**

```ts
const result = getSlotAvailability({
  capacityMode: "seat_pool",
  seatCapacity: 10,
  reservedSeats: 8,
  requestedPartySize: 4,
})

if (result.isAvailable !== false) {
  throw new Error("Expected slot to be unavailable when remaining seats are insufficient")
}
```

- [ ] **Step 2: Run the harness to verify failure**

Run: `node -e "require('./lib/reservations/availability.ts')"`
Expected: FAIL because the exported functions do not exist yet

- [ ] **Step 3: Implement pure functions for**

```ts
export function buildTimeSlots(...)
export function getSlotAvailability(...)
export function getDateAvailability(...)
export function findBestTableAssignment(...)
```

Rules to encode:

```ts
// fixed_tables:
// 1. try single table
// 2. then combinations sorted by least waste
// seat_pool:
// remaining = seatCapacity - reservedSeats
// available when remaining >= requestedPartySize
```

- [ ] **Step 4: Re-run the harness**

Run: `npm run build`
Expected: PASS with no TypeScript or module errors from the new availability layer

### Task 5: Conectar consultas y mutaciones de reservas a Supabase

**Files:**
- Create: `C:\Users\lucia\Downloads\Alma Bistró\lib\reservations\queries.ts`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\lib\reservations\service.ts`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\app\api\reservations\availability\route.ts`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\app\api\reservations\route.ts`

- [ ] **Step 1: Implement data fetchers for settings, rules, overrides, tables, and reservations**

```ts
export async function getRestaurantSettings()
export async function getAvailabilityRules()
export async function getAvailabilityOverrides(dateFrom?: string, dateTo?: string)
export async function getRestaurantTables()
export async function getReservationsByDate(date: string)
```

- [ ] **Step 2: Implement a reservation creation service with server-side revalidation**

```ts
export async function createReservation(input: CreateReservationInput) {
  // load settings
  // load rules/overrides/tables/reservations
  // validate slot
  // insert reservation
  // assign tables if needed
  // return structured success/error payload
}
```

- [ ] **Step 3: Expose GET availability and POST reservation APIs**

```ts
export async function GET(request: Request) {}
export async function POST(request: Request) {}
```

- [ ] **Step 4: Verify the routes compile**

Run: `npm run build`
Expected: PASS and route list includes `/api/reservations` plus `/api/reservations/availability`

### Task 6: Reemplazar mocks en la experiencia pública de reservas

**Files:**
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\reservation-section.tsx`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\hooks\use-reservation-availability.ts`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\lib\reservation-form.ts`

- [ ] **Step 1: Add a hook that loads availability from the API**

```ts
export function useReservationAvailability(month: Date, partySize: number) {
  const [state, setState] = useState(...)
  // fetch /api/reservations/availability
}
```

- [ ] **Step 2: Replace hardcoded `BLOCKED_DATES` and `RESTAURANT_INFO.timeSlots` logic**

```ts
const dateAvailability = availabilityByDate[dateKey]
const selectable = Boolean(dateAvailability?.hasAvailability)
const slots = selectedDateAvailability?.slots ?? []
```

- [ ] **Step 3: Submit the reservation form to the POST API**

```ts
const response = await fetch("/api/reservations", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(payload),
})
```

- [ ] **Step 4: Reflect unavailable days and times in the existing gray/red styles**

```ts
disabled={!slot.isAvailable}
className={slot.isAvailable ? "bg-sand/50 hover:bg-terracotta/10" : "bg-gray-100 text-muted-foreground/50"}
```

- [ ] **Step 5: Verify the public reservations page still compiles**

Run: `npm run build`
Expected: PASS and `/reservas` remains statically routable with runtime data fetching from the client

### Task 7: Construir `/admin` con la misma estética y el toggle de modo dual

**Files:**
- Create: `C:\Users\lucia\Downloads\Alma Bistró\app\admin\page.tsx`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\admin-dashboard.tsx`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\admin\settings-card.tsx`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\admin\tables-card.tsx`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\admin\rules-card.tsx`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\admin\overrides-card.tsx`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\admin\reservations-card.tsx`

- [ ] **Step 1: Add the `/admin` route using the existing site shell**

```tsx
export default function AdminPage() {
  return (
    <SiteShell>
      <main className="min-h-screen pt-20">
        <AdminDashboard />
      </main>
    </SiteShell>
  )
}
```

- [ ] **Step 2: Build the dashboard sections with the current visual language**

```tsx
<Tabs defaultValue="settings">
  <TabsList>...</TabsList>
  <TabsContent value="settings"><SettingsCard /></TabsContent>
  <TabsContent value="tables"><TablesCard /></TabsContent>
</Tabs>
```

- [ ] **Step 3: Add the capacity mode toggle and explanatory copy**

```tsx
<Switch checked={capacityMode === "seat_pool"} onCheckedChange={...} />
```

The UI must clearly show:

```tsx
// Mesas fijas: capacidad por mesas reales
// Capacidad por sillas: cupos totales por franja
```

- [ ] **Step 4: Add forms for**

```tsx
// settings
// create/edit tables
// weekly day rules
// per-date overrides
// reservation list
```

- [ ] **Step 5: Verify the admin route compiles**

Run: `npm run build`
Expected: PASS and route list includes `/admin`

### Task 8: Conectar acciones administrativas con Supabase

**Files:**
- Create: `C:\Users\lucia\Downloads\Alma Bistró\app\api\admin\settings\route.ts`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\app\api\admin\tables\route.ts`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\app\api\admin\rules\route.ts`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\app\api\admin\overrides\route.ts`
- Create: `C:\Users\lucia\Downloads\Alma Bistró\app\api\admin\reservations\route.ts`
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\admin-dashboard.tsx`

- [ ] **Step 1: Implement GET/POST/PATCH handlers for settings and tables**

```ts
export async function GET() {}
export async function POST(request: Request) {}
export async function PATCH(request: Request) {}
```

- [ ] **Step 2: Implement handlers for weekly rules and overrides**

```ts
// list rules
// upsert day rule
// create override
// update override
```

- [ ] **Step 3: Implement a reservations admin list API**

```ts
// supports ?date=YYYY-MM-DD&status=pending
```

- [ ] **Step 4: Wire the admin UI to these APIs**

```ts
await fetch("/api/admin/tables", { method: "POST", ... })
```

- [ ] **Step 5: Verify the full admin flow compiles**

Run: `npm run build`
Expected: PASS with `/admin` and all `/api/admin/*` routes compiling

### Task 9: Actualizar navegación y UX de demo

**Files:**
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\lib\site-navigation.ts`
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\navbar.tsx`
- Modify: `C:\Users\lucia\Downloads\Alma Bistró\components\restaurant\home-overview.tsx`

- [ ] **Step 1: Add `/admin` to navigation where appropriate**

```ts
{ href: "/admin", label: "Admin" }
```

- [ ] **Step 2: Keep the public site feeling coherent**

```tsx
// admin link visible but not dominant
// no auth messaging
// preserve demo tone
```

- [ ] **Step 3: Verify navigation still builds**

Run: `npm run build`
Expected: PASS and no broken imports from the updated nav structure

### Task 10: Verificación final end-to-end de implementación

**Files:**
- Verify: `C:\Users\lucia\Downloads\Alma Bistró\app\admin\page.tsx`
- Verify: `C:\Users\lucia\Downloads\Alma Bistró\app\reservas\page.tsx`
- Verify: `C:\Users\lucia\Downloads\Alma Bistró\supabase\schema.sql`
- Verify: `C:\Users\lucia\Downloads\Alma Bistró\.env.example`

- [ ] **Step 1: Run production build**

Run: `npm run build`
Expected: PASS with routes:

```text
/ 
/menu
/nosotros
/reservas
/admin
```

- [ ] **Step 2: Run local dev server for manual smoke test**

Run: `npm run dev`
Expected: server starts without module resolution errors

- [ ] **Step 3: Manually validate these scenarios**

```text
1. /reservas loads availability from API
2. unavailable dates appear disabled
3. unavailable time slots appear disabled
4. successful reservation returns success state
5. /admin can toggle mode and persist it
6. /admin can create/edit tables
7. /admin can edit weekly rules and overrides
```

- [ ] **Step 4: Record any remaining demo limitations in comments or README-adjacent copy**

```text
- no auth on /admin by design
- concurrency protection is best-effort for demo use
- requires Supabase env variables and schema execution before data persists
```
