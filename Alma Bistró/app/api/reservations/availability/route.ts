import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"

import {
  getPublicAvailability,
  serializeReservationError,
  toReservationError,
} from "@/lib/reservations/service"

const querySchema = z
  .object({
    settingsSlug: z.string().trim().min(1).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
    partySize: z.coerce.number().int().positive().optional(),
  })
  .refine((value) => Boolean(value.date || value.month), {
    message: "Provide either date or month.",
    path: ["date"],
  })

function buildErrorResponse(error: unknown) {
  if (error instanceof z.ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "invalid_query",
          message: "Invalid availability query parameters.",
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

export async function GET(request: NextRequest) {
  try {
    const parsed = querySchema.parse({
      settingsSlug: request.nextUrl.searchParams.get("settingsSlug") ?? undefined,
      date: request.nextUrl.searchParams.get("date") ?? undefined,
      month: request.nextUrl.searchParams.get("month") ?? undefined,
      partySize: request.nextUrl.searchParams.get("partySize") ?? undefined,
    })

    const data = await getPublicAvailability(parsed)

    return NextResponse.json({ data })
  } catch (error) {
    return buildErrorResponse(error)
  }
}
