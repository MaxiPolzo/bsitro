import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"

import { buildAdminErrorResponse, getAdminContext } from "@/app/api/admin/utils"
import { detachAssignmentsForDeletedTable, ReservationError } from "@/lib/reservations/queries"
import { cancelExpiredPendingReservationsForSettings } from "@/lib/reservations/service"

const createTableSchemaBase = z.object({
  name: z.string().trim().min(1),
  location: z.string().trim().max(120).nullable().optional(),
  seats_min: z.number().int().min(1),
  seats_max: z.number().int().min(1),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional(),
  combinable_group: z.string().trim().max(120).nullable().optional(),
})

const createTableSchema = createTableSchemaBase.refine((value) => value.seats_max >= value.seats_min, {
  message: "seats_max must be greater than or equal to seats_min",
  path: ["seats_max"],
})

const updateTableSchema = createTableSchemaBase.extend({
  id: z.string().uuid(),
}).refine((value) => value.seats_max >= value.seats_min, {
  message: "seats_max must be greater than or equal to seats_min",
  path: ["seats_max"],
})

const deleteTableSchema = z.object({
  id: z.string().uuid(),
})

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const payload = createTableSchema.parse(body)
    const { client, settings } = await getAdminContext()

    const { data, error } = await client
      .from("restaurant_tables")
      .insert({
        settings_id: settings.id,
        ...payload,
        sort_order: payload.sort_order ?? 0,
        is_active: payload.is_active ?? true,
      })
      .select("*")
      .single()

    if (error) {
      throw error
    }

    return NextResponse.json({ data }, { status: 201 })
  } catch (error) {
    return buildAdminErrorResponse(error)
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json()
    const payload = updateTableSchema.parse(body)
    const { client, settings } = await getAdminContext()

    const { id, ...updates } = payload
    const { data, error } = await client
      .from("restaurant_tables")
      .update(updates)
      .eq("id", id)
      .eq("settings_id", settings.id)
      .select("*")
      .single()

    if (error) {
      throw error
    }

    return NextResponse.json({ data })
  } catch (error) {
    return buildAdminErrorResponse(error)
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json()
    const payload = deleteTableSchema.parse(body)
    const { client, settings } = await getAdminContext()
    await cancelExpiredPendingReservationsForSettings({ settings })

    const { data: table, error: tableError } = await client
      .from("restaurant_tables")
      .select("*")
      .eq("id", payload.id)
      .eq("settings_id", settings.id)
      .single()

    if (tableError) {
      throw tableError
    }

    const nowFormatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: settings.timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
    const nowParts = Object.fromEntries(nowFormatter.formatToParts(new Date()).map((part) => [part.type, part.value]))
    const nowDate = `${nowParts.year}-${nowParts.month}-${nowParts.day}`
    const nowTime = `${nowParts.hour}:${nowParts.minute}:00`

    const { data: tableAssignments, error: futureAssignmentsError } = await client
      .from("reservation_table_assignments")
      .select("id, reservations!inner(id, status, service_date, service_time)")
      .eq("settings_id", settings.id)
      .eq("table_id", payload.id)

    if (futureAssignmentsError) {
      throw futureAssignmentsError
    }

    const futureAssignments = (tableAssignments ?? []).filter((row) => {
      const reservation = Array.isArray(row.reservations) ? row.reservations[0] : row.reservations
      if (!reservation) {
        return false
      }

      return (
        (reservation.status === "pending" || reservation.status === "confirmed") &&
        (reservation.service_date > nowDate ||
          (reservation.service_date === nowDate && reservation.service_time >= nowTime))
      )
    })

    if (futureAssignments.length > 0) {
      throw new ReservationError(
        409,
        "table_has_future_reservations",
        "Reasigna o cancela las reservas futuras de esta mesa antes de eliminarla.",
        { table_id: payload.id },
      )
    }

    await detachAssignmentsForDeletedTable(client, {
      settingsId: settings.id,
      tableId: payload.id,
      tableName: String(table.name),
    })

    const { error } = await client
      .from("restaurant_tables")
      .delete()
      .eq("id", payload.id)
      .eq("settings_id", settings.id)

    if (error) {
      throw error
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    return buildAdminErrorResponse(error)
  }
}
