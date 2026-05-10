import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"

import { buildAdminErrorResponse, getAdminContext } from "@/app/api/admin/utils"
import { buildAdjacentCombinationPredicate, resolveOccupiedTables } from "@/lib/reservations/assignment"
import { cancelExpiredPendingReservationsForSettings, getPublicAvailability } from "@/lib/reservations/service"
import {
  insertReservation,
  insertReservationAssignments,
  loadFloorPlanItems,
  loadReservationAssignments,
  loadReservationById,
  loadReservations,
  loadRestaurantFloors,
  loadRestaurantTables,
  loadTableAvailabilityOverrides,
  replaceReservationAssignments,
  updateReservationRecord,
} from "@/lib/reservations/queries"
import { parseTimeToMinutes } from "@/lib/reservations/time"
import type {
  AdminReservationListItem,
  AdminReservationSection,
  ISODateString,
  Reservation,
  ReservationTableAssignmentInsert,
  ReservationStatus,
  RestaurantTable,
  TableAvailabilityOverride,
} from "@/lib/types/reservations"

const updateReservationSchema = z.object({
  reservation_id: z.string().uuid(),
  status: z.enum(["pending", "confirmed", "cancelled"]).optional(),
  internal_notes: z.string().trim().max(2000).nullable().optional(),
  table_ids: z.array(z.string().uuid()).max(4).optional(),
})

const createReservationSchema = z.object({
  service_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  service_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  party_size: z.number().int().positive(),
  guest_name: z.string().trim().min(1),
  guest_phone: z.string().trim().max(120).nullable().optional(),
  guest_email: z.string().trim().email().nullable().optional(),
  special_requests: z.string().trim().max(2000).nullable().optional(),
  internal_notes: z.string().trim().max(2000).nullable().optional(),
  table_ids: z.array(z.string().uuid()).min(1).max(4),
})

function getCurrentDatePartsInTimeZone(timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })

  const parts = formatter.formatToParts(new Date())
  const record = Object.fromEntries(parts.map((part) => [part.type, part.value]))

  return {
    date: `${record.year}-${record.month}-${record.day}` as ISODateString,
    minutes: Number(record.hour) * 60 + Number(record.minute),
  }
}

function addDays(date: ISODateString, daysToAdd: number) {
  const [year, month, day] = date.split("-").map(Number)
  const nextDate = new Date(Date.UTC(year, month - 1, day))
  nextDate.setUTCDate(nextDate.getUTCDate() + daysToAdd)

  return `${nextDate.getUTCFullYear().toString().padStart(4, "0")}-${(nextDate.getUTCMonth() + 1)
    .toString()
    .padStart(2, "0")}-${nextDate.getUTCDate().toString().padStart(2, "0")}` as ISODateString
}

function buildReservationTableNames(params: {
  reservations: Reservation[]
  assignments: { reservation_id: string; table_id: string | null; table_name_snapshot: string | null }[]
  tables: RestaurantTable[]
}) {
  const reservationTableIds = new Map<string, string[]>()
  const tableNamesById = new Map(params.tables.map((table) => [table.id, table.name]))

  for (const assignment of params.assignments) {
    const current = reservationTableIds.get(assignment.reservation_id) ?? []
    current.push(
      (assignment.table_id ? tableNamesById.get(assignment.table_id) : null) ??
        assignment.table_name_snapshot ??
        "Mesa sin nombre",
    )
    reservationTableIds.set(assignment.reservation_id, current)
  }

  return params.reservations.map((reservation) => ({
    reservation,
    table_names: reservationTableIds.get(reservation.id) ?? [],
  }))
}

function buildSections(params: {
  nowDate: ISODateString
  reservations: AdminReservationListItem[]
}) {
  return [
    {
      id: "today",
      label: "Hoy",
      reservations: params.reservations
        .filter((item) => item.reservation.service_date === params.nowDate)
        .sort((a, b) => a.reservation.service_time.localeCompare(b.reservation.service_time)),
      read_only: false,
    },
    {
      id: "upcoming",
      label: "Por venir",
      reservations: params.reservations
        .filter((item) => item.reservation.service_date > params.nowDate)
        .sort((a, b) => {
          const dateDiff = a.reservation.service_date.localeCompare(b.reservation.service_date)
          return dateDiff || a.reservation.service_time.localeCompare(b.reservation.service_time)
        }),
      read_only: false,
    },
    {
      id: "past",
      label: "Pasadas",
      reservations: params.reservations
        .filter((item) => item.reservation.service_date < params.nowDate)
        .sort((a, b) => {
          const dateDiff = b.reservation.service_date.localeCompare(a.reservation.service_date)
          return dateDiff || b.reservation.service_time.localeCompare(a.reservation.service_time)
        })
        .slice(0, 60),
      read_only: true,
    },
  ] satisfies AdminReservationSection[]
}

function buildAssignmentPayload(params: {
  reservationId: string
  settingsId: string
  partySize: number
  tables: RestaurantTable[]
}) {
  const baseGuestCount = Math.floor(params.partySize / params.tables.length)
  const remainder = params.partySize % params.tables.length

  return params.tables.map((table, index) => ({
    reservation_id: params.reservationId,
    settings_id: params.settingsId,
    table_id: table.id,
    table_name_snapshot: table.name,
    assigned_guest_count: baseGuestCount + (index < remainder ? 1 : 0),
  })) satisfies ReservationTableAssignmentInsert[]
}

function isSameTableSelection(a: string[], b: string[]) {
  return a.length === b.length && a.every((tableId) => b.includes(tableId))
}

function appendReservationNote(currentNotes: string | null, extraNote: string) {
  return [currentNotes?.trim(), extraNote].filter(Boolean).join("\n")
}

function buildAdminFallbackEmail(guestName: string) {
  const slug = guestName
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

  return `${slug || "reserva"}+${Date.now()}@almabistro.local`
}

function tableOverrideOverlapsSelection(params: {
  override: TableAvailabilityOverride
  serviceDate: ISODateString
  serviceTime: string
  durationMinutes: number
}) {
  if (params.override.service_date !== params.serviceDate) {
    return false
  }

  const slotStart = parseTimeToMinutes(params.serviceTime as `${number}:${number}`)
  const slotEnd = slotStart + params.durationMinutes
  const blockStart = parseTimeToMinutes(params.override.start_time)
  const blockEnd = parseTimeToMinutes(params.override.end_time)

  return blockStart < slotEnd && blockEnd > slotStart
}

export async function GET(request: NextRequest) {
  try {
    const query = request.nextUrl.searchParams.get("query")?.trim().toLowerCase() ?? ""
    const { client, settings } = await getAdminContext()
    await cancelExpiredPendingReservationsForSettings({ settings })
    const now = getCurrentDatePartsInTimeZone(settings.timezone)
    const startDate = addDays(now.date, -45)
    const endDate = addDays(now.date, 45)

    const [tables, reservations] = await Promise.all([
      loadRestaurantTables(client, settings.id),
      loadReservations(client, settings.id, startDate, endDate),
    ])
    const assignments = await loadReservationAssignments(
      client,
      settings.id,
      reservations.map((reservation) => reservation.id),
    )

    const reservationItems = buildReservationTableNames({
      reservations,
      assignments,
      tables,
    }).filter((item) => {
      if (!query) {
        return true
      }

      const haystack = [
        item.reservation.guest_name,
        item.reservation.guest_email,
        item.reservation.guest_phone ?? "",
        item.reservation.confirmation_code,
        item.table_names.join(" "),
      ]
        .join(" ")
        .toLowerCase()

      return haystack.includes(query)
    })

    return NextResponse.json({
      data: {
        sections: buildSections({
          nowDate: now.date,
          reservations: reservationItems,
        }),
        tables,
      },
    })
  } catch (error) {
    return buildAdminErrorResponse(error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const payload = createReservationSchema.parse(body)
    const { client, settings } = await getAdminContext()
    await cancelExpiredPendingReservationsForSettings({ settings })

    if (payload.party_size < settings.min_party_size || payload.party_size > settings.max_party_size) {
      return NextResponse.json(
        {
          error: {
            code: "invalid_party_size",
            message: `La reserva debe estar entre ${settings.min_party_size} y ${settings.max_party_size} personas.`,
          },
        },
        { status: 400 },
      )
    }

    const availability = await getPublicAvailability({
      date: payload.service_date,
      month: payload.service_date.slice(0, 7),
      partySize: payload.party_size,
    })
    const selectedSlot = availability.day?.slots.find((slot) => slot.time === payload.service_time.slice(0, 5)) ?? null

    if (!selectedSlot || !selectedSlot.available) {
      return NextResponse.json(
        {
          error: {
            code: "slot_unavailable",
            message: "Ese horario ya no esta disponible para la fecha elegida.",
          },
        },
        { status: 409 },
      )
    }

    const [tables, floors, items, sameDayReservations, tableAvailabilityOverrides] = await Promise.all([
      loadRestaurantTables(client, settings.id),
      loadRestaurantFloors(client, settings.id),
      loadFloorPlanItems(client, settings.id),
      loadReservations(client, settings.id, payload.service_date as ISODateString, payload.service_date as ISODateString),
      loadTableAvailabilityOverrides(client, settings.id, payload.service_date as ISODateString, payload.service_date as ISODateString),
    ])
    const sameDayAssignments = await loadReservationAssignments(
      client,
      settings.id,
      sameDayReservations.map((reservation) => reservation.id),
    )

    const selectedTables = payload.table_ids
      .map((tableId) => tables.find((table) => table.id === tableId) ?? null)
      .filter((table): table is RestaurantTable => Boolean(table))

    if (selectedTables.length !== payload.table_ids.length || selectedTables.some((table) => !table.is_active)) {
      return NextResponse.json(
        {
          error: {
            code: "invalid_table_selection",
            message: "La seleccion incluye mesas inexistentes o inactivas.",
          },
        },
        { status: 400 },
      )
    }

    const totalSeatsMin = selectedTables.reduce((sum, table) => sum + table.seats_min, 0)
    const totalSeatsMax = selectedTables.reduce((sum, table) => sum + table.seats_max, 0)

    if (payload.party_size < totalSeatsMin || payload.party_size > totalSeatsMax) {
      return NextResponse.json(
        {
          error: {
            code: "invalid_assignment_capacity",
            message: "Las mesas elegidas no alcanzan la capacidad necesaria.",
          },
        },
        { status: 409 },
      )
    }

    const combinationPredicate = buildAdjacentCombinationPredicate({
      itemsByTableId: new Map(
        items
          .filter((item) => item.type === "table" && item.table_id)
          .map((item) => [item.table_id!, item]),
      ),
      floorsById: new Map(floors.map((floor) => [floor.id, floor])),
    })

    if (selectedTables.length > 1 && settings.table_assignment_mode !== "adjacent_combination") {
      return NextResponse.json(
        {
          error: {
            code: "combination_disabled",
            message: "La configuracion actual solo permite una mesa exacta.",
          },
        },
        { status: 409 },
      )
    }

    if (selectedTables.length > 1 && !combinationPredicate(selectedTables)) {
      return NextResponse.json(
        {
          error: {
            code: "invalid_table_combination",
            message: "Las mesas elegidas no son adyacentes o no se pueden combinar entre si.",
          },
        },
        { status: 409 },
      )
    }

    const blockedTableIds = new Set(
      tableAvailabilityOverrides
        .filter((override) =>
          tableOverrideOverlapsSelection({
            override,
            serviceDate: payload.service_date as ISODateString,
            serviceTime: payload.service_time,
            durationMinutes: settings.default_reservation_duration_minutes,
          }),
        )
        .map((override) => override.table_id),
    )

    if (payload.table_ids.some((tableId) => blockedTableIds.has(tableId))) {
      return NextResponse.json(
        {
          error: {
            code: "table_blocked",
            message: "Una de las mesas elegidas esta bloqueada en ese rango.",
          },
        },
        { status: 409 },
      )
    }

    const occupied = resolveOccupiedTables({
      tables,
      reservations: sameDayReservations,
      assignments: sameDayAssignments,
      slotTime: payload.service_time.slice(0, 5) as Reservation["service_time"],
      slotDurationMinutes: settings.default_reservation_duration_minutes,
      defaultDurationMinutes: settings.default_reservation_duration_minutes,
      isTableCombinationAllowed:
        settings.table_assignment_mode === "adjacent_combination" ? combinationPredicate : undefined,
    })

    if (payload.table_ids.some((tableId) => occupied.occupiedTableIds.has(tableId))) {
      return NextResponse.json(
        {
          error: {
            code: "table_unavailable",
            message: "Una de las mesas elegidas ya esta reservada en ese horario.",
          },
        },
        { status: 409 },
      )
    }

    const reservation = await insertReservation(client, {
      settings_id: settings.id,
      service_date: payload.service_date as ISODateString,
      service_time: payload.service_time.slice(0, 5) as Reservation["service_time"],
      party_size: payload.party_size,
      guest_name: payload.guest_name.trim(),
      guest_email: payload.guest_email?.trim().toLowerCase() || buildAdminFallbackEmail(payload.guest_name),
      guest_phone: payload.guest_phone?.trim() || null,
      special_requests: payload.special_requests?.trim() || null,
      source: "admin_manual",
      quoted_duration_minutes: settings.default_reservation_duration_minutes,
    })

    const assignments = await insertReservationAssignments(
      client,
      buildAssignmentPayload({
        reservationId: reservation.id,
        settingsId: settings.id,
        partySize: payload.party_size,
        tables: selectedTables,
      }),
    )

    const finalReservation =
      payload.internal_notes !== undefined
        ? await updateReservationRecord(client, {
            reservationId: reservation.id,
            settingsId: settings.id,
            internalNotes: payload.internal_notes?.trim() || null,
          })
        : reservation

    return NextResponse.json({ data: { reservation: finalReservation, assignments } }, { status: 201 })
  } catch (error) {
    return buildAdminErrorResponse(error)
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json()
    const payload = updateReservationSchema.parse(body)
    const { client, settings } = await getAdminContext()
    await cancelExpiredPendingReservationsForSettings({ settings })

    const reservation = await loadReservationById(client, settings.id, payload.reservation_id)
    const currentAssignments = await loadReservationAssignments(client, settings.id, [reservation.id])
    const currentAssignedTableIds = [
      ...new Set(
        currentAssignments
          .map((assignment) => assignment.table_id)
          .filter((tableId): tableId is string => Boolean(tableId)),
      ),
    ]

    if (payload.table_ids) {
      const uniqueTableIds = [...new Set(payload.table_ids)]
      const [tables, floors, items, sameDayReservations] = await Promise.all([
        loadRestaurantTables(client, settings.id),
        loadRestaurantFloors(client, settings.id),
        loadFloorPlanItems(client, settings.id),
        loadReservations(client, settings.id, reservation.service_date, reservation.service_date),
      ])
      const selectedTables = uniqueTableIds
        .map((tableId) => tables.find((table) => table.id === tableId) ?? null)
        .filter((table): table is RestaurantTable => Boolean(table))
      const sameSelectionAsCurrent = isSameTableSelection(uniqueTableIds, currentAssignedTableIds)

      if (
        selectedTables.length !== uniqueTableIds.length ||
        selectedTables.some((table) => !table.is_active && !currentAssignedTableIds.includes(table.id))
      ) {
        return NextResponse.json(
          {
            error: {
              code: "invalid_table_selection",
              message: "La mesa seleccionada no es valida o esta inactiva.",
            },
          },
          { status: 400 },
        )
      }

      const totalSeatsMin = selectedTables.reduce((sum, table) => sum + table.seats_min, 0)
      const totalSeatsMax = selectedTables.reduce((sum, table) => sum + table.seats_max, 0)

      if (reservation.party_size < totalSeatsMin || reservation.party_size > totalSeatsMax) {
        return NextResponse.json(
          {
            error: {
              code: "invalid_assignment_capacity",
              message: "La combinacion elegida no puede alojar la reserva.",
            },
          },
          { status: 409 },
        )
      }

      if (
        selectedTables.length > 1 &&
        settings.table_assignment_mode !== "adjacent_combination" &&
        !sameSelectionAsCurrent
      ) {
        return NextResponse.json(
          {
            error: {
              code: "combination_disabled",
              message: "La combinacion de mesas esta desactivada para este restaurante.",
            },
          },
          { status: 409 },
        )
      }

      const combinationPredicate = buildAdjacentCombinationPredicate({
        itemsByTableId: new Map(
          items
            .filter((item) => item.type === "table" && item.table_id)
            .map((item) => [item.table_id!, item]),
        ),
        floorsById: new Map(floors.map((floor) => [floor.id, floor])),
      })

      if (selectedTables.length > 1 && !sameSelectionAsCurrent && !combinationPredicate(selectedTables)) {
        return NextResponse.json(
          {
            error: {
              code: "invalid_table_combination",
              message: "Las mesas elegidas no son adyacentes o no son combinables entre si.",
            },
          },
          { status: 409 },
        )
      }

      const sameDayAssignments = await loadReservationAssignments(
        client,
        settings.id,
        sameDayReservations.map((item) => item.id),
      )

      const occupied = resolveOccupiedTables({
        tables,
        reservations: sameDayReservations,
        assignments: sameDayAssignments,
        slotTime: reservation.service_time,
        slotDurationMinutes:
          reservation.quoted_duration_minutes ?? settings.default_reservation_duration_minutes,
        defaultDurationMinutes: settings.default_reservation_duration_minutes,
        excludeReservationId: reservation.id,
        isTableCombinationAllowed:
          settings.table_assignment_mode === "adjacent_combination" ? combinationPredicate : undefined,
      })

      if (uniqueTableIds.some((tableId) => occupied.occupiedTableIds.has(tableId))) {
        return NextResponse.json(
          {
            error: {
              code: "table_unavailable",
              message: "Una de las mesas elegidas ya esta ocupada en ese rango horario.",
            },
          },
          { status: 409 },
        )
      }

      await replaceReservationAssignments(client, {
        settingsId: settings.id,
        reservationId: reservation.id,
        assignments: buildAssignmentPayload({
          reservationId: reservation.id,
          settingsId: settings.id,
          partySize: reservation.party_size,
          tables: selectedTables,
        }),
      })
    }

    let nextStatus: ReservationStatus | undefined = payload.status
    if (payload.status === "confirmed") {
      nextStatus = "confirmed"
    }

    const updatedReservation =
      payload.status !== undefined || payload.internal_notes !== undefined
        ? await updateReservationRecord(client, {
            reservationId: reservation.id,
            settingsId: settings.id,
            status: nextStatus,
            internalNotes:
              payload.status === "cancelled"
                ? appendReservationNote(
                    payload.internal_notes ?? reservation.internal_notes,
                    "Cancelada desde el panel admin.",
                  )
                : payload.internal_notes,
          })
        : reservation

    return NextResponse.json({ data: updatedReservation })
  } catch (error) {
    return buildAdminErrorResponse(error)
  }
}
