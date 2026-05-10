import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"

import { buildAdminErrorResponse, getAdminContext, isoDateSchema, timeSchema } from "@/app/api/admin/utils"

const overrideSchema = z.object({
  service_date: isoDateSchema,
  label: z.string().trim().max(120).nullable().optional(),
  is_closed: z.boolean(),
  start_time: timeSchema.nullable().optional(),
  end_time: timeSchema.nullable().optional(),
  last_seating_time: timeSchema.nullable().optional(),
  party_size_min: z.number().int().min(1).nullable().optional(),
  party_size_max: z.number().int().min(1).nullable().optional(),
  max_covers_per_slot: z.number().int().min(1).nullable().optional(),
  slot_interval_minutes: z.number().int().min(5).max(240).nullable().optional(),
  reservation_duration_minutes: z.number().int().min(30).max(480).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
})

const deleteSchema = z.object({
  service_date: isoDateSchema,
})

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const payload = overrideSchema.parse(body)
    const { client, settings } = await getAdminContext()

    const { data, error } = await client
      .from("availability_overrides")
      .upsert(
        {
          settings_id: settings.id,
          service_date: payload.service_date,
          label: payload.label ?? null,
          is_closed: payload.is_closed,
          start_time: payload.is_closed ? null : payload.start_time ?? null,
          end_time: payload.is_closed ? null : payload.end_time ?? null,
          last_seating_time: payload.is_closed ? null : payload.last_seating_time ?? payload.end_time ?? null,
          party_size_min: payload.party_size_min ?? null,
          party_size_max: payload.party_size_max ?? null,
          capacity_mode: settings.capacity_mode,
          max_covers_per_slot: payload.max_covers_per_slot ?? settings.max_covers_per_slot,
          slot_interval_minutes: payload.slot_interval_minutes ?? settings.slot_interval_minutes,
          reservation_duration_minutes:
            payload.reservation_duration_minutes ?? settings.default_reservation_duration_minutes,
          notes: payload.notes ?? null,
        },
        { onConflict: "settings_id,service_date" },
      )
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
    const payload = deleteSchema.parse(body)
    const { client, settings } = await getAdminContext()

    const { error } = await client
      .from("availability_overrides")
      .delete()
      .eq("settings_id", settings.id)
      .eq("service_date", payload.service_date)

    if (error) {
      throw error
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    return buildAdminErrorResponse(error)
  }
}
