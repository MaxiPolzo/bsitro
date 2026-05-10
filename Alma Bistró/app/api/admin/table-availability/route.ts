import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"

import { buildAdminErrorResponse, getAdminContext, isoDateSchema, timeSchema } from "@/app/api/admin/utils"
import { reservationOverlapsSlot } from "@/lib/reservations/assignment"
import {
  createTableAvailabilityOverride,
  deleteTableAvailabilityOverride,
  loadReservationAssignments,
  loadReservations,
  loadTableAvailabilityOverrides,
  ReservationError,
} from "@/lib/reservations/queries"
import { cancelExpiredPendingReservationsForSettings } from "@/lib/reservations/service"
import { formatMinutesToTime, parseTimeToMinutes } from "@/lib/reservations/time"
import type { ISODateString, TimeString } from "@/lib/types/reservations"

const tableAvailabilitySchema = z.object({
  table_id: z.string().uuid(),
  service_date: isoDateSchema,
  start_time: timeSchema,
  end_time: timeSchema,
  blocked: z.boolean(),
  notes: z.string().trim().max(500).nullable().optional(),
})

function getNowInZone(timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
  const record = Object.fromEntries(
    formatter.formatToParts(new Date()).map((part) => [part.type, part.value]),
  )

  return {
    date: `${record.year}-${record.month}-${record.day}`,
    minutes: Number(record.hour) * 60 + Number(record.minute),
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json()
    const payload = tableAvailabilitySchema.parse(body)
    const { client, settings } = await getAdminContext()
    await cancelExpiredPendingReservationsForSettings({ settings })

    const now = getNowInZone(settings.timezone)
    const startMinutes = parseTimeToMinutes(payload.start_time)
    const endMinutes = parseTimeToMinutes(payload.end_time)
    const normalizedStartTime = formatMinutesToTime(startMinutes)
    const normalizedEndTime = formatMinutesToTime(endMinutes)

    if (endMinutes <= startMinutes) {
      throw new ReservationError(400, "invalid_block_window", "El rango a bloquear no es valido.")
    }

    if (
      payload.service_date < (now.date as ISODateString) ||
      (payload.service_date === (now.date as ISODateString) && endMinutes <= now.minutes)
    ) {
      throw new ReservationError(
        409,
        "past_table_block_not_allowed",
        "Solo podes bloquear o desbloquear mesas en rangos presentes o futuros.",
      )
    }

    const existingOverrides = await loadTableAvailabilityOverrides(
      client,
      settings.id,
      payload.service_date as ISODateString,
      payload.service_date as ISODateString,
    )
    const matchingOverrides = existingOverrides.filter(
      (override) =>
        override.table_id === payload.table_id &&
        override.service_date === payload.service_date &&
        parseTimeToMinutes(override.start_time) === startMinutes &&
        parseTimeToMinutes(override.end_time) === endMinutes,
    )
    const matchingOverride =
      matchingOverrides.find(
        (override) =>
          override.start_time === normalizedStartTime &&
          override.end_time === normalizedEndTime,
      ) ?? null

    if (!payload.blocked) {
      if (matchingOverrides.length > 0) {
        await Promise.all(
          matchingOverrides.map((override) =>
            deleteTableAvailabilityOverride(client, {
              overrideId: override.id,
              settingsId: settings.id,
            }),
          ),
        )
      }

      return NextResponse.json({ success: true, data: null })
    }

    if (matchingOverride) {
      return NextResponse.json({ success: true, data: matchingOverride })
    }

    const reservations = await loadReservations(
      client,
      settings.id,
      payload.service_date as ISODateString,
      payload.service_date as ISODateString,
    )
    const activeReservations = reservations.filter((reservation) =>
      reservation.status === "pending" || reservation.status === "confirmed",
    )
    const assignments = await loadReservationAssignments(
      client,
      settings.id,
      activeReservations.map((reservation) => reservation.id),
    )

    const hasOverlappingReservation = activeReservations.some((reservation) => {
      const reservationAssignments = assignments.filter(
        (assignment) => assignment.reservation_id === reservation.id && assignment.table_id === payload.table_id,
      )

      if (reservationAssignments.length === 0) {
        return false
      }

      return reservationOverlapsSlot({
        reservation,
        slotTime: payload.start_time as TimeString,
        slotDurationMinutes: endMinutes - startMinutes,
        defaultDurationMinutes: reservation.quoted_duration_minutes ?? settings.default_reservation_duration_minutes,
      })
    })

    if (hasOverlappingReservation) {
      throw new ReservationError(
        409,
        "table_block_conflict",
        "Reasigna o cancela las reservas de ese rango antes de bloquear la mesa.",
      )
    }

    const data = await createTableAvailabilityOverride(client, {
      settings_id: settings.id,
      table_id: payload.table_id,
      service_date: payload.service_date as ISODateString,
      start_time: normalizedStartTime as TimeString,
      end_time: normalizedEndTime as TimeString,
      notes: payload.notes ?? null,
    })

    return NextResponse.json({ success: true, data })
  } catch (error) {
    return buildAdminErrorResponse(error)
  }
}
