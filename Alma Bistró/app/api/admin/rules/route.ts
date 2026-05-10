import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"

import { buildAdminErrorResponse, getAdminContext, timeSchema } from "@/app/api/admin/utils"
import { deriveLastSeatingTime } from "@/lib/reservations/time"

const segmentSchema = z.object({
  id: z.string().uuid().optional(),
  start_time: timeSchema,
  end_time: timeSchema,
})

const daySchema = z.object({
  day_of_week: z.number().int().min(0).max(6),
  is_open: z.boolean(),
  segments: z.array(segmentSchema).max(2),
})

const rulesSchema = z.object({
  default_reservation_duration_minutes: z.number().int().min(30).max(480),
  reservation_grace_period_minutes: z.number().int().min(0).max(240),
  slot_interval_minutes: z.number().int().min(5).max(240),
  days: z.array(daySchema).length(7),
})

function buildLastSeatingTime(startTime: string, endTime: string, slotIntervalMinutes: number) {
  return deriveLastSeatingTime({
    startTime: startTime as `${number}:${number}`,
    endTime: endTime as `${number}:${number}`,
    minutesBeforeEnd: 60,
    slotIntervalMinutes,
  })
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const payload = rulesSchema.parse(body)
    const { client, settings } = await getAdminContext()

    const dayValues = payload.days.map((day) => day.day_of_week)
    const { data: existingRules, error: existingError } = await client
      .from("availability_rules")
      .select("*")
      .eq("settings_id", settings.id)
      .in("day_of_week", dayValues)

    if (existingError) {
      throw existingError
    }

    const { error: settingsError } = await client
      .from("restaurant_settings")
      .update({
        default_reservation_duration_minutes: payload.default_reservation_duration_minutes,
        reservation_grace_period_minutes: payload.reservation_grace_period_minutes,
        slot_interval_minutes: payload.slot_interval_minutes,
      })
      .eq("id", settings.id)

    if (settingsError) {
      throw settingsError
    }

    for (const day of payload.days) {
      const matchingRules = (existingRules ?? [])
        .filter((rule) => rule.day_of_week === day.day_of_week)
        .sort((a, b) => String(a.start_time).localeCompare(String(b.start_time)))

      if (!day.is_open || day.segments.length === 0) {
        const { error: deactivateError } = await client
          .from("availability_rules")
          .update({ is_active: false })
          .eq("settings_id", settings.id)
          .eq("day_of_week", day.day_of_week)

        if (deactivateError) {
          throw deactivateError
        }

        continue
      }

      const usedRuleIds = new Set<string>()

      for (const [index, segment] of day.segments.entries()) {
        const sourceRule =
          matchingRules.find((rule) => rule.id === segment.id) ??
          matchingRules[index] ??
          null

        const payloadForSegment = {
          settings_id: settings.id,
          day_of_week: day.day_of_week,
          label: sourceRule?.label ?? null,
          is_active: true,
          start_time: segment.start_time,
          end_time: segment.end_time,
          last_seating_time: buildLastSeatingTime(
            segment.start_time,
            segment.end_time,
            payload.slot_interval_minutes,
          ),
          party_size_min: sourceRule?.party_size_min ?? settings.min_party_size,
          party_size_max: sourceRule?.party_size_max ?? settings.max_party_size,
          capacity_mode: settings.capacity_mode,
          max_covers_per_slot: sourceRule?.max_covers_per_slot ?? settings.max_covers_per_slot,
          slot_interval_minutes: payload.slot_interval_minutes,
          reservation_duration_minutes: payload.default_reservation_duration_minutes,
        }

        if (sourceRule) {
          usedRuleIds.add(sourceRule.id)
          const { error: updateError } = await client
            .from("availability_rules")
            .update(payloadForSegment)
            .eq("id", sourceRule.id)
            .eq("settings_id", settings.id)

          if (updateError) {
            throw updateError
          }

          continue
        }

        const { data: insertedRule, error: insertError } = await client
          .from("availability_rules")
          .insert(payloadForSegment)
          .select("id")
          .single()

        if (insertError) {
          throw insertError
        }

        usedRuleIds.add(String(insertedRule.id))
      }

      const staleRuleIds = matchingRules
        .map((rule) => rule.id)
        .filter((ruleId) => !usedRuleIds.has(ruleId))

      if (staleRuleIds.length > 0) {
        const { error: deactivateStaleError } = await client
          .from("availability_rules")
          .update({ is_active: false })
          .eq("settings_id", settings.id)
          .in("id", staleRuleIds)

        if (deactivateStaleError) {
          throw deactivateStaleError
        }
      }
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    return buildAdminErrorResponse(error)
  }
}
