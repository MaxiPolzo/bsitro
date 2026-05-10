"use client"

import { useCallback, useEffect, useState } from "react"
import { format } from "date-fns"
import { es } from "date-fns/locale"

import { FloorPlanner } from "@/components/restaurant/admin/floor-planner"
import { ReservationsPanel } from "@/components/restaurant/admin/reservations-panel"
import {
  makeEmptyDay,
  type WeeklyHoursDayForm,
  WeeklyHoursEditor,
  WEEK_DAYS,
} from "@/components/restaurant/admin/weekly-hours-editor"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type {
  AdminReservationSection,
  AvailabilityRule,
  FloorPlanItem,
  Reservation,
  ReservationStatus,
  ReservationTableAssignment,
  RestaurantFloor,
  RestaurantSettings,
  RestaurantTable,
  TableAvailabilityOverride,
} from "@/lib/types/reservations"

interface DashboardResponse {
  settings: RestaurantSettings
  rules: AvailabilityRule[]
  tables: RestaurantTable[]
  floors: RestaurantFloor[]
  floor_plan_items: FloorPlanItem[]
  table_availability_overrides: TableAvailabilityOverride[]
  reservations: Reservation[]
  assignments: ReservationTableAssignment[]
  selected_date: string
  selected_month: string
}

interface ReservationsResponse {
  sections: AdminReservationSection[]
  tables: RestaurantTable[]
}

interface LayoutSaveOptions {
  silent?: boolean
}

function mapDashboardDays(rules: AvailabilityRule[]) {
  return WEEK_DAYS.map((day) => {
    const segments = rules
      .filter((rule) => rule.day_of_week === day.value && rule.is_active)
      .sort((a, b) => a.start_time.localeCompare(b.start_time))
      .slice(0, 2)
      .map((rule) => ({
        id: rule.id,
        start_time: rule.start_time.slice(0, 5),
        end_time: rule.end_time.slice(0, 5),
      }))

    if (segments.length === 0) {
      return makeEmptyDay(day.value)
    }

    return {
      day_of_week: day.value,
      is_open: true,
      segments,
    } satisfies WeeklyHoursDayForm
  })
}

export function AdminDashboard() {
  const [selectedDate, setSelectedDate] = useState(format(new Date(), "yyyy-MM-dd"))
  const [settings, setSettings] = useState<RestaurantSettings | null>(null)
  const [days, setDays] = useState<WeeklyHoursDayForm[]>(WEEK_DAYS.map((day) => makeEmptyDay(day.value)))
  const [globalDurationMinutes, setGlobalDurationMinutes] = useState(120)
  const [gracePeriodMinutes, setGracePeriodMinutes] = useState(30)
  const [slotIntervalMinutes, setSlotIntervalMinutes] = useState(30)
  const [tables, setTables] = useState<RestaurantTable[]>([])
  const [floors, setFloors] = useState<RestaurantFloor[]>([])
  const [floorPlanItems, setFloorPlanItems] = useState<FloorPlanItem[]>([])
  const [tableAvailabilityOverrides, setTableAvailabilityOverrides] = useState<TableAvailabilityOverride[]>([])
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [assignments, setAssignments] = useState<ReservationTableAssignment[]>([])
  const [reservationSections, setReservationSections] = useState<AdminReservationSection[]>([])
  const [reservationSearchQuery, setReservationSearchQuery] = useState("")
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  useEffect(() => {
    void Promise.all([loadDashboard(selectedDate), loadAdminReservations(reservationSearchQuery)])
  }, [reservationSearchQuery, selectedDate])

  const handleReservationSearch = useCallback(async (query: string) => {
    setReservationSearchQuery(query)
  }, [])

  function pushSuccess(message: string) {
    setSuccess(message)
    setTimeout(() => setSuccess(null), 2200)
  }

  async function loadDashboard(date: string) {
    setIsLoading(true)
    setError(null)

    try {
      const response = await fetch(`/api/admin/dashboard?date=${date}&month=${date.slice(0, 7)}`)
      const payload = await response.json()

      if (!response.ok) {
        throw new Error(payload.error?.message ?? "No se pudo cargar el panel admin.")
      }

      const data = payload.data as DashboardResponse
      setSettings(data.settings)
      setDays(mapDashboardDays(data.rules))
      setGlobalDurationMinutes(data.settings.default_reservation_duration_minutes)
      setGracePeriodMinutes(data.settings.reservation_grace_period_minutes)
      setSlotIntervalMinutes(data.settings.slot_interval_minutes)
      setTables(data.tables)
      setFloors(data.floors)
      setFloorPlanItems(data.floor_plan_items)
      setTableAvailabilityOverrides(data.table_availability_overrides)
      setReservations(data.reservations)
      setAssignments(data.assignments)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el panel.")
    } finally {
      setIsLoading(false)
    }
  }

  async function loadAdminReservations(query = "") {
    try {
      const params = new URLSearchParams()
      if (query.trim()) {
        params.set("query", query.trim())
      }

      const response = await fetch(`/api/admin/reservations${params.toString() ? `?${params.toString()}` : ""}`)
      const payload = await response.json()

      if (!response.ok) {
        throw new Error(payload.error?.message ?? "No se pudieron cargar las reservas.")
      }

      const data = payload.data as ReservationsResponse
      setReservationSections(data.sections)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar las reservas.")
    }
  }

  async function createManualReservation(payload: {
    serviceDate: string
    serviceTime: string
    partySize: number
    guestName: string
    guestPhone: string | null
    guestEmail: string | null
    specialRequests: string | null
    internalNotes: string | null
    tableIds: string[]
  }) {
    setIsSaving(true)
    setError(null)

    try {
      const response = await fetch("/api/admin/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service_date: payload.serviceDate,
          service_time: payload.serviceTime,
          party_size: payload.partySize,
          guest_name: payload.guestName,
          guest_phone: payload.guestPhone,
          guest_email: payload.guestEmail,
          special_requests: payload.specialRequests,
          internal_notes: payload.internalNotes,
          table_ids: payload.tableIds,
        }),
      })
      const responsePayload = await response.json()

      if (!response.ok) {
        throw new Error(responsePayload.error?.message ?? "No se pudo crear la reserva manual.")
      }

      await Promise.all([loadDashboard(selectedDate), loadAdminReservations(reservationSearchQuery)])
      pushSuccess("Reserva manual creada.")
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "No se pudo crear la reserva manual.")
      throw saveError
    } finally {
      setIsSaving(false)
    }
  }

  async function saveSettings(nextSettings = settings) {
    if (!nextSettings) {
      return
    }

    setIsSaving(true)
    setError(null)

    try {
      const response = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurant_name: nextSettings.restaurant_name,
          capacity_mode: nextSettings.capacity_mode,
          table_assignment_mode: nextSettings.table_assignment_mode,
          min_party_size: nextSettings.min_party_size,
          max_party_size: nextSettings.max_party_size,
          max_online_party_size: nextSettings.max_online_party_size,
          max_covers_per_slot: nextSettings.max_covers_per_slot,
          slot_interval_minutes: nextSettings.slot_interval_minutes,
          default_reservation_duration_minutes: nextSettings.default_reservation_duration_minutes,
          reservation_grace_period_minutes: nextSettings.reservation_grace_period_minutes,
          booking_window_days: nextSettings.booking_window_days,
          same_day_cutoff_minutes: nextSettings.same_day_cutoff_minutes,
          cancellation_cutoff_hours: nextSettings.cancellation_cutoff_hours,
          confirmation_required: nextSettings.confirmation_required,
          notes: nextSettings.notes,
        }),
      })
      const payload = await response.json()

      if (!response.ok) {
        throw new Error(payload.error?.message ?? "No se pudo guardar la configuración.")
      }

      setSettings(payload.data)
      pushSuccess("Configuración actualizada.")
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "No se pudo guardar la configuración.")
    } finally {
      setIsSaving(false)
    }
  }

  async function saveRules() {
    setIsSaving(true)
    setError(null)

    try {
      const response = await fetch("/api/admin/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          default_reservation_duration_minutes: globalDurationMinutes,
          reservation_grace_period_minutes: gracePeriodMinutes,
          slot_interval_minutes: slotIntervalMinutes,
          days,
        }),
      })
      const payload = await response.json()

      if (!response.ok) {
        throw new Error(payload.error?.message ?? "No se pudieron guardar los horarios.")
      }

      await loadDashboard(selectedDate)
      pushSuccess("Horarios semanales actualizados.")
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "No se pudieron guardar los horarios.")
    } finally {
      setIsSaving(false)
    }
  }

  async function createTable(payload: {
    name: string
    location: string | null
    seats_min: number
    seats_max: number
    sort_order: number
    is_active: boolean
    combinable_group: string | null
  }) {
    setIsSaving(true)
    setError(null)

    try {
      const response = await fetch("/api/admin/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const responsePayload = await response.json()

      if (!response.ok) {
        throw new Error(responsePayload.error?.message ?? "No se pudo crear la mesa.")
      }

      const createdTable = responsePayload.data as RestaurantTable
      setTables((current) => [...current, createdTable])
      pushSuccess(`Mesa ${createdTable.name} creada.`)

      return createdTable
    } catch (saveError) {
      const message =
        saveError instanceof Error ? saveError.message : "No se pudo crear la mesa."
      setError(message)
      throw saveError
    } finally {
      setIsSaving(false)
    }
  }

  async function saveTable(table: RestaurantTable) {
    setIsSaving(true)
    setError(null)

    try {
      const response = await fetch("/api/admin/tables", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(table),
      })
      const payload = await response.json()

      if (!response.ok) {
        throw new Error(payload.error?.message ?? "No se pudo guardar la mesa.")
      }

      const updatedTable = payload.data as RestaurantTable
      setTables((current) =>
        current.map((item) => (item.id === updatedTable.id ? updatedTable : item)),
      )
      pushSuccess(`Mesa ${updatedTable.name} actualizada.`)
      await loadAdminReservations()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "No se pudo guardar la mesa.")
      throw saveError
    } finally {
      setIsSaving(false)
    }
  }

  async function deleteTable(id: string) {
    setIsSaving(true)
    setError(null)

    try {
      const response = await fetch("/api/admin/tables", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      })
      const payload = await response.json()

      if (!response.ok) {
        throw new Error(payload.error?.message ?? "No se pudo eliminar la mesa.")
      }

      await Promise.all([loadDashboard(selectedDate), loadAdminReservations()])
      pushSuccess(payload.soft_deleted ? "Mesa desactivada." : "Mesa eliminada.")
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "No se pudo eliminar la mesa.")
      throw saveError
    } finally {
      setIsSaving(false)
    }
  }

  async function saveLayout(
    payload: {
      floors: Array<{
        id?: string
        settings_id: string
        name: string
        sort_order: number
        width: number
        height: number
        is_active: boolean
      }>
      items: Array<{
        id?: string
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
      }>
    },
    options?: LayoutSaveOptions,
  ) {
    setIsSaving(true)
    setError(null)

    try {
      const response = await fetch("/api/admin/layout", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const responsePayload = await response.json()

      if (!response.ok) {
        throw new Error(responsePayload.error?.message ?? "No se pudo guardar el layout.")
      }

      const data = responsePayload.data as {
        floors: RestaurantFloor[]
        items: FloorPlanItem[]
      }
      setFloors(data.floors)
      setFloorPlanItems(data.items)
      if (!options?.silent) {
        pushSuccess("Layout guardado.")
      }

      return data
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "No se pudo guardar el layout.")
      throw saveError
    } finally {
      setIsSaving(false)
    }
  }

  async function deleteLayoutItem(itemId: string) {
    setIsSaving(true)
    setError(null)

    try {
      const response = await fetch("/api/admin/layout", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item_id: itemId }),
      })
      const payload = await response.json()

      if (!response.ok) {
        throw new Error(payload.error?.message ?? "No se pudo borrar el elemento visual.")
      }

      setFloorPlanItems((current) => current.filter((item) => item.id !== itemId))
      pushSuccess("Elemento visual eliminado.")
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "No se pudo borrar el elemento visual.",
      )
      throw saveError
    } finally {
      setIsSaving(false)
    }
  }

  async function deleteFloor(floorId: string) {
    setIsSaving(true)
    setError(null)

    try {
      const response = await fetch("/api/admin/layout", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ floor_id: floorId }),
      })
      const payload = await response.json()

      if (!response.ok) {
        throw new Error(payload.error?.message ?? "No se pudo eliminar la zona.")
      }

      await loadDashboard(selectedDate)
      pushSuccess("Zona eliminada.")
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "No se pudo eliminar la zona.")
      throw saveError
    } finally {
      setIsSaving(false)
    }
  }

  async function toggleTableAvailability(payload: {
    tableId: string
    serviceDate: string
    startTime: string
    endTime: string
    blocked: boolean
  }) {
    setIsSaving(true)
    setError(null)

    try {
      const response = await fetch("/api/admin/table-availability", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          table_id: payload.tableId,
          service_date: payload.serviceDate,
          start_time: payload.startTime,
          end_time: payload.endTime,
          blocked: payload.blocked,
        }),
      })
      const responsePayload = await response.json()

      if (!response.ok) {
        throw new Error(responsePayload.error?.message ?? "No se pudo actualizar la disponibilidad de la mesa.")
      }

      await loadDashboard(selectedDate)
      pushSuccess(
        payload.blocked ? "Mesa bloqueada en ese rango." : "Mesa habilitada nuevamente en ese rango.",
      )
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "No se pudo actualizar la disponibilidad de la mesa.",
      )
      throw saveError
    } finally {
      setIsSaving(false)
    }
  }

  async function saveReservation(payload: {
    reservationId: string
    status?: ReservationStatus
    internalNotes: string | null
    tableIds: string[]
  }) {
    setIsSaving(true)
    setError(null)

    try {
      const response = await fetch("/api/admin/reservations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservation_id: payload.reservationId,
          status: payload.status,
          internal_notes: payload.internalNotes,
          table_ids: payload.tableIds,
        }),
      })
      const responsePayload = await response.json()

      if (!response.ok) {
        throw new Error(responsePayload.error?.message ?? "No se pudo actualizar la reserva.")
      }

      await Promise.all([loadDashboard(selectedDate), loadAdminReservations(reservationSearchQuery)])
      pushSuccess("Reserva actualizada.")
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "No se pudo actualizar la reserva.")
      throw saveError
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading && !settings) {
    return (
      <section className="flex min-h-screen items-center justify-center px-6 text-center text-muted-foreground lg:px-8">
        <div className="mx-auto max-w-7xl">Cargando panel admin...</div>
      </section>
    )
  }

  return (
    <section className="min-h-screen px-4 py-6 lg:px-6 lg:py-8">
      <div className="mx-auto max-w-[1720px] space-y-6">
        <div className="rounded-[32px] border border-white/70 bg-white/85 px-6 py-5 shadow-xl shadow-espresso/10 backdrop-blur">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
            <div className="space-y-3">
              <Badge variant="outline" className="border-terracotta/30 text-terracotta">
                Alma Bistro · Admin
              </Badge>
              <div>
                <h1 className="font-serif text-4xl text-espresso md:text-5xl">
                  Operación visual de mesas, horarios y reservas
                </h1>
                <p className="mt-2 max-w-3xl text-sm text-muted-foreground md:text-base">
                  Planner visual, horarios semanales simplificados y tablero operativo de reservas.
                </p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              Fecha visible:{" "}
              <span className="font-medium capitalize text-espresso">
                {format(new Date(`${selectedDate}T00:00:00`), "EEEE d 'de' MMMM", { locale: es })}
              </span>
            </p>
          </div>
        </div>

        {error ? (
          <Card className="border-red-200 bg-red-50">
            <CardContent className="p-4 text-sm text-red-700">{error}</CardContent>
          </Card>
        ) : null}

        {success ? (
          <Card className="border-emerald-200 bg-emerald-50">
            <CardContent className="p-4 text-sm text-emerald-700">{success}</CardContent>
          </Card>
        ) : null}

        {settings ? (
          <Tabs defaultValue="tables" className="w-full">
            <TabsList className="grid h-12 w-full max-w-[520px] grid-cols-3 rounded-2xl border border-white/70 bg-white/90 shadow-sm">
              <TabsTrigger value="tables">Mesas</TabsTrigger>
              <TabsTrigger value="rules">Horarios</TabsTrigger>
              <TabsTrigger value="reservations">Reservas</TabsTrigger>
            </TabsList>

            <TabsContent value="tables" className="mt-6">
              <FloorPlanner
                settings={settings}
                rules={days}
                tables={tables}
                floors={floors}
                items={floorPlanItems}
                tableAvailabilityOverrides={tableAvailabilityOverrides}
                reservations={reservations}
                assignments={assignments}
                selectedDate={selectedDate}
                isSaving={isSaving}
                onSelectedDateChange={setSelectedDate}
                onSaveLayout={saveLayout}
                onCreateTable={createTable}
                onSaveTable={saveTable}
                onDeleteTable={deleteTable}
                onDeleteLayoutItem={deleteLayoutItem}
                onDeleteFloor={deleteFloor}
                onSaveSettings={saveSettings}
                onToggleTableAvailability={toggleTableAvailability}
              />
            </TabsContent>

            <TabsContent value="rules" className="mt-6">
              <WeeklyHoursEditor
                days={days}
                globalDurationMinutes={globalDurationMinutes}
                gracePeriodMinutes={gracePeriodMinutes}
                slotIntervalMinutes={slotIntervalMinutes}
                isSaving={isSaving}
                onChangeDays={setDays}
                onChangeDuration={setGlobalDurationMinutes}
                onChangeGracePeriod={setGracePeriodMinutes}
                onChangeSlotInterval={setSlotIntervalMinutes}
                onSave={saveRules}
              />
            </TabsContent>

            <TabsContent value="reservations" className="mt-6">
              <ReservationsPanel
                sections={reservationSections}
                tables={tables}
                isSaving={isSaving}
                onSaveReservation={saveReservation}
                onSearchReservations={handleReservationSearch}
                onCreateReservation={createManualReservation}
              />
            </TabsContent>
          </Tabs>
        ) : null}
      </div>
    </section>
  )
}
