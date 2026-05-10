import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"

import { buildAdminErrorResponse, getAdminContext } from "@/app/api/admin/utils"
import { buildAdjacentCombinationPredicate, resolveOccupiedTables } from "@/lib/reservations/assignment"
import {
  loadFloorPlanItems,
  loadReservationAssignments,
  loadReservations,
  loadRestaurantFloors,
  loadRestaurantTables,
  loadTableAvailabilityOverrides,
} from "@/lib/reservations/queries"
import { cancelExpiredPendingReservationsForSettings, getPublicAvailability } from "@/lib/reservations/service"
import { parseTimeToMinutes } from "@/lib/reservations/time"
import type { ISODateString, Reservation, TableAvailabilityOverride } from "@/lib/types/reservations"

const querySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  partySize: z.coerce.number().int().positive(),
  time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
})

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
    const query = querySchema.parse({
      date: request.nextUrl.searchParams.get("date") ?? undefined,
      partySize: request.nextUrl.searchParams.get("partySize") ?? undefined,
      time: request.nextUrl.searchParams.get("time") ?? undefined,
    })

    const { client, settings } = await getAdminContext()
    await cancelExpiredPendingReservationsForSettings({ settings })

    const availability = await getPublicAvailability({
      date: query.date,
      month: query.date.slice(0, 7),
      partySize: query.partySize,
    })

    const [tables, floors, items, reservations, tableAvailabilityOverrides] = await Promise.all([
      loadRestaurantTables(client, settings.id),
      loadRestaurantFloors(client, settings.id),
      loadFloorPlanItems(client, settings.id),
      loadReservations(client, settings.id, query.date as ISODateString, query.date as ISODateString),
      loadTableAvailabilityOverrides(client, settings.id, query.date as ISODateString, query.date as ISODateString),
    ])
    const assignments = await loadReservationAssignments(
      client,
      settings.id,
      reservations.map((reservation) => reservation.id),
    )

    const slots = availability.day?.slots ?? []
    const selectedSlot = query.time ? slots.find((slot) => slot.time === query.time) ?? null : null

    let availableTables = tables.filter((table) => table.is_active)

    if (query.time && selectedSlot?.available) {
      const combinationPredicate = buildAdjacentCombinationPredicate({
        itemsByTableId: new Map(
          items
            .filter((item) => item.type === "table" && item.table_id)
            .map((item) => [item.table_id!, item]),
        ),
        floorsById: new Map(floors.map((floor) => [floor.id, floor])),
      })

      const blockedTableIds = new Set(
        tableAvailabilityOverrides
          .filter((override) =>
            tableOverrideOverlapsSelection({
              override,
              serviceDate: query.date as ISODateString,
              serviceTime: query.time!,
              durationMinutes: settings.default_reservation_duration_minutes,
            }),
          )
          .map((override) => override.table_id),
      )

      const occupied = resolveOccupiedTables({
        tables,
        reservations,
        assignments,
        slotTime: query.time as Reservation["service_time"],
        slotDurationMinutes: settings.default_reservation_duration_minutes,
        defaultDurationMinutes: settings.default_reservation_duration_minutes,
        isTableCombinationAllowed:
          settings.table_assignment_mode === "adjacent_combination" ? combinationPredicate : undefined,
      })

      availableTables = tables.filter(
        (table) =>
          table.is_active &&
          !blockedTableIds.has(table.id) &&
          !occupied.occupiedTableIds.has(table.id),
      )
    }

    return NextResponse.json({
      data: {
        slots,
        tables: availableTables.map((table) => ({
          id: table.id,
          name: table.name,
          seats_min: table.seats_min,
          seats_max: table.seats_max,
          combinable_group: table.combinable_group,
        })),
        settings: {
          table_assignment_mode: settings.table_assignment_mode,
          slot_interval_minutes: settings.slot_interval_minutes,
          default_reservation_duration_minutes: settings.default_reservation_duration_minutes,
        },
      },
    })
  } catch (error) {
    return buildAdminErrorResponse(error)
  }
}
