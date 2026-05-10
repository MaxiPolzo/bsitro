import { NextResponse } from "next/server"
import { z } from "zod"

import { toReservationError, serializeReservationError } from "@/lib/reservations/service"
import { getReservationsAdminClient, loadRestaurantSettings } from "@/lib/reservations/queries"

export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
export const timeSchema = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/)

export function buildAdminErrorResponse(error: unknown) {
  if (error instanceof z.ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "invalid_body",
          message: "Invalid admin payload.",
          details: error.flatten(),
        },
      },
      { status: 400 },
    )
  }

  const normalized = toReservationError(error)

  return NextResponse.json(
    {
      error: serializeReservationError(normalized),
    },
    { status: normalized.status },
  )
}

export async function getAdminContext(settingsSlug = "default") {
  const client = getReservationsAdminClient()
  const settings = await loadRestaurantSettings(client, settingsSlug)

  return { client, settings }
}
