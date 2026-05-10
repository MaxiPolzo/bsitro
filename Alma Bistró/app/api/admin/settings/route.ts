import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"

import { buildAdminErrorResponse, getAdminContext } from "@/app/api/admin/utils"

const settingsSchema = z.object({
  restaurant_name: z.string().trim().min(1).optional(),
  capacity_mode: z.enum(["fixed_tables", "seat_pool"]).optional(),
  table_assignment_mode: z.enum(["exact_table", "adjacent_combination"]).optional(),
  min_party_size: z.number().int().min(1).optional(),
  max_party_size: z.number().int().min(1).optional(),
  max_online_party_size: z.number().int().min(1).optional(),
  max_covers_per_slot: z.number().int().min(1).nullable().optional(),
  slot_interval_minutes: z.number().int().min(5).max(240).optional(),
  default_reservation_duration_minutes: z.number().int().min(30).max(480).optional(),
  reservation_grace_period_minutes: z.number().int().min(0).max(240).optional(),
  booking_window_days: z.number().int().min(1).max(365).optional(),
  same_day_cutoff_minutes: z.number().int().min(0).max(1440).optional(),
  cancellation_cutoff_hours: z.number().int().min(0).max(168).optional(),
  confirmation_required: z.boolean().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
})

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json()
    const payload = settingsSchema.parse(body)
    const { client, settings } = await getAdminContext()
    const shouldPropagateCapacityMode =
      payload.capacity_mode !== undefined && payload.capacity_mode !== settings.capacity_mode

    const { data, error } = await client
      .from("restaurant_settings")
      .update(payload)
      .eq("id", settings.id)
      .select("*")
      .single()

    if (error) {
      throw error
    }

    if (shouldPropagateCapacityMode) {
      const nextCapacityMode = payload.capacity_mode!

      const [{ error: rulesError }, { error: overridesError }] = await Promise.all([
        client
          .from("availability_rules")
          .update({ capacity_mode: nextCapacityMode })
          .eq("settings_id", settings.id),
        client
          .from("availability_overrides")
          .update({ capacity_mode: nextCapacityMode })
          .eq("settings_id", settings.id),
      ])

      if (rulesError || overridesError) {
        await client
          .from("restaurant_settings")
          .update({ capacity_mode: settings.capacity_mode })
          .eq("id", settings.id)

        throw rulesError ?? overridesError
      }
    }

    return NextResponse.json({ data })
  } catch (error) {
    return buildAdminErrorResponse(error)
  }
}
