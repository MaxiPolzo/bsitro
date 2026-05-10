import { NextRequest, NextResponse } from "next/server"

import {
  loadTableAvailabilityOverrides,
  loadAvailabilityOverrides,
  loadAvailabilityRules,
  loadFloorPlanItems,
  loadReservationAssignments,
  loadReservations,
  loadRestaurantFloors,
  loadRestaurantSettings,
  loadRestaurantTables,
  getReservationsAdminClient,
  insertRestaurantFloor,
  upsertFloorPlanItems,
} from "@/lib/reservations/queries"
import { cancelExpiredPendingReservationsForSettings } from "@/lib/reservations/service"
import { buildAdminErrorResponse, isoDateSchema } from "@/app/api/admin/utils"
import { buildDefaultFloor, buildSeedTableItems } from "@/lib/reservations/layout"
import type { ISODateString } from "@/lib/types/reservations"

function toMonthRange(month: string) {
  const [year, rawMonth] = month.split("-").map(Number)
  const firstDay = new Date(Date.UTC(year, rawMonth - 1, 1))
  const lastDay = new Date(Date.UTC(year, rawMonth, 0))

  const formatDate = (date: Date) =>
    `${date.getUTCFullYear().toString().padStart(4, "0")}-${(date.getUTCMonth() + 1)
      .toString()
      .padStart(2, "0")}-${date.getUTCDate().toString().padStart(2, "0")}`

  return {
    startDate: formatDate(firstDay) as ISODateString,
    endDate: formatDate(lastDay) as ISODateString,
  }
}

function getCurrentDateInTimeZone(timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })

  const parts = formatter.formatToParts(new Date())
  const record = Object.fromEntries(parts.map((part) => [part.type, part.value]))

  return `${record.year}-${record.month}-${record.day}` as ISODateString
}

export async function GET(request: NextRequest) {
  try {
    const client = getReservationsAdminClient()
    const settings = await loadRestaurantSettings(client)
    await cancelExpiredPendingReservationsForSettings({ settings })

    const selectedDateRaw =
      request.nextUrl.searchParams.get("date") ?? getCurrentDateInTimeZone(settings.timezone)
    const parsedDate = isoDateSchema.parse(selectedDateRaw) as ISODateString
    const selectedMonth = request.nextUrl.searchParams.get("month") ?? parsedDate.slice(0, 7)
    const { startDate, endDate } = toMonthRange(selectedMonth)

    const [rules, overrides, tables, initialFloors, initialFloorPlanItems, tableAvailabilityOverrides, reservations] = await Promise.all([
      loadAvailabilityRules(client, settings.id),
      loadAvailabilityOverrides(client, settings.id, startDate, endDate),
      loadRestaurantTables(client, settings.id),
      loadRestaurantFloors(client, settings.id),
      loadFloorPlanItems(client, settings.id),
      loadTableAvailabilityOverrides(client, settings.id, parsedDate, parsedDate),
      loadReservations(client, settings.id, parsedDate, parsedDate),
    ])
    let floors = initialFloors
    let floorPlanItems = initialFloorPlanItems

    if (floors.length === 0) {
      const insertedFloor = await insertRestaurantFloor(client, buildDefaultFloor(settings.id))
      floors = [insertedFloor]
      floorPlanItems = await upsertFloorPlanItems(
        client,
        buildSeedTableItems({
          settingsId: settings.id,
          floorId: insertedFloor.id,
          tables,
        }),
      )
    } else {
      const primaryFloorId = floors[0]?.id
      const tablesWithoutItems = tables.filter(
        (table) => !floorPlanItems.some((item) => item.table_id === table.id),
      )

      if (primaryFloorId && tablesWithoutItems.length > 0) {
        const seededItems = await upsertFloorPlanItems(
          client,
          buildSeedTableItems({
            settingsId: settings.id,
            floorId: primaryFloorId,
            tables: tablesWithoutItems,
          }),
        )

        floorPlanItems = [...floorPlanItems, ...seededItems].sort((a, b) => a.z_index - b.z_index)
      }
    }

    const assignments = await loadReservationAssignments(
      client,
      settings.id,
      reservations.map((reservation) => reservation.id),
    )

    return NextResponse.json({
      data: {
        settings,
        rules,
        overrides,
        tables,
        floors,
        floor_plan_items: floorPlanItems,
        table_availability_overrides: tableAvailabilityOverrides,
        reservations,
        assignments,
        selected_date: parsedDate,
        selected_month: selectedMonth,
      },
    })
  } catch (error) {
    return buildAdminErrorResponse(error)
  }
}
