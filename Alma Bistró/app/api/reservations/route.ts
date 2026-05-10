import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"

import {
  createReservationRecord,
  serializeReservationError,
  toReservationError,
} from "@/lib/reservations/service"

const requestSchema = z.object({
  settingsSlug: z.string().trim().min(1).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  partySize: z.number().int().positive(),
  guestName: z.string().trim().min(1),
  guestEmail: z.string().trim().email(),
  guestPhone: z.string().trim().min(1).optional().nullable(),
  specialRequests: z.string().trim().max(2000).optional().nullable(),
  source: z.string().trim().min(1).optional(),
  quotedDurationMinutes: z.number().int().min(30).max(480).optional().nullable(),
})

function buildErrorResponse(error: unknown) {
  if (error instanceof SyntaxError) {
    return NextResponse.json(
      {
        error: {
          code: "invalid_json",
          message: "Request body must be valid JSON.",
        },
      },
      { status: 400 },
    )
  }

  if (error instanceof z.ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "invalid_body",
          message: "Invalid reservation payload.",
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

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const parsed = requestSchema.parse(body)
    const data = await createReservationRecord(parsed)

    return NextResponse.json({ data }, { status: 201 })
  } catch (error) {
    return buildErrorResponse(error)
  }
}
