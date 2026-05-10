import { z } from "zod"

import {
  getDateAvailability,
  getFixedTablesAvailability,
  getSeatPoolAvailability,
} from "@/lib/reservations/availability"
import { buildAdjacentCombinationPredicate } from "@/lib/reservations/assignment"
import {
  cancelReservation,
  getReservationsAdminClient,
  insertReservation,
  insertReservationAssignments,
  loadAvailabilityOverrides,
  loadAvailabilityRules,
  loadFloorPlanItems,
  loadReservationAssignments,
  loadReservations,
  loadPendingReservationsThroughDate,
  loadRestaurantFloors,
  loadRestaurantSettings,
  loadRestaurantTables,
  loadTableAvailabilityOverrides,
  ReservationError,
  serializeReservationError,
  toReservationError,
} from "@/lib/reservations/queries"
import { buildSlotTimes, deriveLastSeatingTime, parseTimeToMinutes } from "@/lib/reservations/time"
import type {
  AvailabilityOverride,
  AvailabilityRule,
  AvailabilitySlot,
  AvailabilityWindow,
  DailyAvailability,
  FloorPlanItem,
  ISODateString,
  Reservation,
  ReservationInsert,
  ReservationTableAssignment,
  RestaurantFloor,
  RestaurantSettings,
  RestaurantTable,
  TableAvailabilityOverride,
  TimeString,
} from "@/lib/types/reservations"

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const monthSchema = z.string().regex(/^\d{4}-\d{2}$/)
const timeSchema = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/)

export class ReservationServiceError extends ReservationError {}

export { serializeReservationError, toReservationError }

export interface ResolvedAvailabilityWindow {
  date: ISODateString
  windows: AvailabilityWindow[]
  isClosed: boolean
  appliedRuleId: string | null
  appliedOverrideId: string | null
}

export interface AvailabilityDaySummary {
  date: ISODateString
  is_closed: boolean
  has_availability: boolean
  available_slot_count: number
  first_available_time: TimeString | null
  applied_rule_id: string | null
  applied_override_id: string | null
}

export interface MonthAvailabilityResult {
  month: string
  requested_party_size: number | null
  days: AvailabilityDaySummary[]
}

export interface AvailabilityResponse {
  settings: Pick<
    RestaurantSettings,
    | "id"
    | "slug"
    | "restaurant_name"
    | "timezone"
    | "capacity_mode"
    | "table_assignment_mode"
    | "min_party_size"
    | "max_party_size"
    | "max_online_party_size"
    | "booking_window_days"
    | "same_day_cutoff_minutes"
  >
  requested_party_size: number | null
  day: DailyAvailability | null
  month: MonthAvailabilityResult | null
}

export interface CreateReservationInput {
  settingsSlug?: string
  date: string
  time: string
  partySize: number
  guestName: string
  guestEmail: string
  guestPhone?: string | null
  specialRequests?: string | null
  source?: string
  quotedDurationMinutes?: number | null
}

export interface CreateReservationResult {
  reservation: Reservation
  assignments: ReservationTableAssignment[]
  day: DailyAvailability
}

interface AvailabilityDataset {
  settings: RestaurantSettings
  rules: AvailabilityRule[]
  overrides: AvailabilityOverride[]
  tables: RestaurantTable[]
  floors: RestaurantFloor[]
  floorPlanItems: FloorPlanItem[]
  tableAvailabilityOverrides: TableAvailabilityOverride[]
  reservations: Reservation[]
  assignments: ReservationTableAssignment[]
}

interface DateParts {
  year: number
  month: number
  day: number
}

function getDaysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function isValidMonth(year: number, month: number) {
  return Number.isInteger(year) && Number.isInteger(month) && month >= 1 && month <= 12
}

function isValidDate(year: number, month: number, day: number) {
  return (
    isValidMonth(year, month) &&
    Number.isInteger(day) &&
    day >= 1 &&
    day <= getDaysInMonth(year, month)
  )
}

function parseISODate(value: string): DateParts {
  const parsed = isoDateSchema.safeParse(value)

  if (!parsed.success) {
    throw new ReservationServiceError(400, "invalid_date", "Date must use YYYY-MM-DD format.")
  }

  const [year, month, day] = parsed.data.split("-").map(Number)

  if (!isValidDate(year, month, day)) {
    throw new ReservationServiceError(
      400,
      "invalid_date",
      "Date must be a real calendar date.",
      { date: value },
    )
  }

  return { year, month, day }
}

function parseMonth(value: string) {
  const parsed = monthSchema.safeParse(value)

  if (!parsed.success) {
    throw new ReservationServiceError(400, "invalid_month", "Month must use YYYY-MM format.")
  }

  const [year, month] = parsed.data.split("-").map(Number)

  if (!isValidMonth(year, month)) {
    throw new ReservationServiceError(
      400,
      "invalid_month",
      "Month must be a real calendar month.",
      { month: value },
    )
  }

  return { year, month }
}

function toISODateString(parts: DateParts): ISODateString {
  return `${parts.year.toString().padStart(4, "0")}-${parts.month
    .toString()
    .padStart(2, "0")}-${parts.day.toString().padStart(2, "0")}` as ISODateString
}

function addDays(date: ISODateString, daysToAdd: number): ISODateString {
  const { year, month, day } = parseISODate(date)
  const utcDate = new Date(Date.UTC(year, month - 1, day))
  utcDate.setUTCDate(utcDate.getUTCDate() + daysToAdd)

  return toISODateString({
    year: utcDate.getUTCFullYear(),
    month: utcDate.getUTCMonth() + 1,
    day: utcDate.getUTCDate(),
  })
}

function compareISODate(a: ISODateString, b: ISODateString) {
  return a.localeCompare(b)
}

function getDayOfWeek(date: ISODateString) {
  const { year, month, day } = parseISODate(date)
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay() as AvailabilityRule["day_of_week"]
}

function getDatesForMonth(monthValue: string): ISODateString[] {
  const { year, month } = parseMonth(monthValue)
  const firstDay = new Date(Date.UTC(year, month - 1, 1))
  const dates: ISODateString[] = []

  while (firstDay.getUTCMonth() === month - 1) {
    dates.push(
      toISODateString({
        year: firstDay.getUTCFullYear(),
        month: firstDay.getUTCMonth() + 1,
        day: firstDay.getUTCDate(),
      }),
    )
    firstDay.setUTCDate(firstDay.getUTCDate() + 1)
  }

  return dates
}

function getMonthRange(monthValue: string) {
  const dates = getDatesForMonth(monthValue)

  return {
    startDate: dates[0],
    endDate: dates[dates.length - 1],
    dates,
  }
}

function getTimePartsInZone(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
  const parts = formatter.formatToParts(date)
  const record = Object.fromEntries(parts.map((part) => [part.type, part.value]))

  return {
    date: `${record.year}-${record.month}-${record.day}` as ISODateString,
    minutes: Number(record.hour) * 60 + Number(record.minute),
  }
}

function buildExpiredPendingCutoff(settings: RestaurantSettings) {
  const now = getTimePartsInZone(new Date(), settings.timezone)

  return {
    nowDate: now.date,
    cutoffMinutes: now.minutes - settings.reservation_grace_period_minutes,
  }
}

function isReservationExpiredPending(
  reservation: Reservation,
  settings: RestaurantSettings,
) {
  if (reservation.status !== "pending") {
    return false
  }

  const { nowDate, cutoffMinutes } = buildExpiredPendingCutoff(settings)

  if (reservation.service_date < nowDate) {
    return true
  }

  if (reservation.service_date > nowDate || cutoffMinutes < 0) {
    return false
  }

  return parseTimeToMinutes(reservation.service_time) <= cutoffMinutes
}

function tableBlockOverlapsSlot(params: {
  override: TableAvailabilityOverride
  slotDate: ISODateString
  slotTime: TimeString
  slotDurationMinutes: number
}) {
  if (params.override.service_date !== params.slotDate) {
    return false
  }

  const slotStart = parseTimeToMinutes(params.slotTime)
  const slotEnd = slotStart + params.slotDurationMinutes
  const blockStart = parseTimeToMinutes(params.override.start_time)
  const blockEnd = parseTimeToMinutes(params.override.end_time)

  return blockStart < slotEnd && blockEnd > slotStart
}

function pickActiveRules(
  rules: AvailabilityRule[],
  date: ISODateString,
) {
  const dayOfWeek = getDayOfWeek(date)

  return rules
    .filter((rule) => rule.day_of_week === dayOfWeek && rule.is_active)
    .sort((a, b) => a.start_time.localeCompare(b.start_time))
}

function buildWindowFromBase(
  settings: RestaurantSettings,
  rule: AvailabilityRule,
): AvailabilityWindow | null {
  const endTime = rule.end_time

  return {
    start_time: rule.start_time,
    end_time: endTime,
    last_seating_time: deriveLastSeatingTime({
      startTime: rule.start_time,
      endTime,
      minutesBeforeEnd: 60,
      slotIntervalMinutes: rule.slot_interval_minutes ?? settings.slot_interval_minutes,
    }),
    party_size_min: rule.party_size_min ?? settings.min_party_size,
    party_size_max: rule.party_size_max ?? settings.max_party_size,
    slot_interval_minutes: rule.slot_interval_minutes ?? settings.slot_interval_minutes,
    reservation_duration_minutes:
      rule.reservation_duration_minutes ?? settings.default_reservation_duration_minutes,
    capacity_mode: rule.capacity_mode ?? settings.capacity_mode,
    max_covers_per_slot: rule.max_covers_per_slot ?? settings.max_covers_per_slot,
  }
}

function buildWindowFromOverride(
  settings: RestaurantSettings,
  override: AvailabilityOverride,
  baseWindow: AvailabilityWindow | null,
): AvailabilityWindow {
  const startTime = override.start_time ?? baseWindow?.start_time ?? "00:00"
  const endTime = override.end_time ?? baseWindow?.end_time ?? "23:59"
  const slotIntervalMinutes =
    override.slot_interval_minutes ?? baseWindow?.slot_interval_minutes ?? settings.slot_interval_minutes

  return {
    start_time: startTime,
    end_time: endTime,
    last_seating_time: deriveLastSeatingTime({
      startTime,
      endTime,
      minutesBeforeEnd: 60,
      slotIntervalMinutes,
    }),
    party_size_min: override.party_size_min ?? baseWindow?.party_size_min ?? settings.min_party_size,
    party_size_max: override.party_size_max ?? baseWindow?.party_size_max ?? settings.max_party_size,
    slot_interval_minutes: slotIntervalMinutes,
    reservation_duration_minutes:
      override.reservation_duration_minutes ??
      baseWindow?.reservation_duration_minutes ??
      settings.default_reservation_duration_minutes,
    capacity_mode: override.capacity_mode ?? baseWindow?.capacity_mode ?? settings.capacity_mode,
    max_covers_per_slot:
      override.max_covers_per_slot ?? baseWindow?.max_covers_per_slot ?? settings.max_covers_per_slot,
  }
}

function isDateWithinBookingWindow(
  settings: RestaurantSettings,
  date: ISODateString,
): { allowed: boolean; reason: string | null } {
  const now = getTimePartsInZone(new Date(), settings.timezone)
  const latestBookableDate = addDays(now.date, settings.booking_window_days)

  if (compareISODate(date, now.date) < 0) {
    return { allowed: false, reason: "past_date" }
  }

  if (compareISODate(date, latestBookableDate) > 0) {
    return { allowed: false, reason: "outside_booking_window" }
  }

  return { allowed: true, reason: null }
}

function buildSameDayCutoffPredicate(
  settings: RestaurantSettings,
  date: ISODateString,
) {
  const now = getTimePartsInZone(new Date(), settings.timezone)

  if (date !== now.date) {
    return (time: TimeString) => ({ blocked: false, reason: null as string | null })
  }

  const cutoffMinutes = now.minutes + settings.same_day_cutoff_minutes

  return (time: TimeString) => {
    const blocked = parseTimeToMinutes(time) < cutoffMinutes

    return {
      blocked,
      reason: blocked ? "same_day_cutoff" : null,
    }
  }
}

function applySameDayCutoff(
  settings: RestaurantSettings,
  day: DailyAvailability,
): DailyAvailability {
  if (day.is_closed || day.windows.length === 0) {
    return day
  }

  const isBlocked = buildSameDayCutoffPredicate(settings, day.date)
  const slots = day.slots.map((slot) => {
    const cutoff = isBlocked(slot.time)

    if (!cutoff.blocked) {
      return slot
    }

    return {
      ...slot,
      available: false,
      reason: cutoff.reason,
    }
  })

  return {
    ...day,
    slots,
  }
}

function summarizeDay(day: DailyAvailability): AvailabilityDaySummary {
  const availableSlots = day.slots.filter((slot) => slot.available)

  return {
    date: day.date,
    is_closed: day.is_closed,
    has_availability: availableSlots.length > 0,
    available_slot_count: availableSlots.length,
    first_available_time: availableSlots[0]?.time ?? null,
    applied_rule_id: day.applied_rule_id,
    applied_override_id: day.applied_override_id,
  }
}

function filterReservationsForDate(
  reservations: Reservation[],
  date: ISODateString,
) {
  return reservations.filter((reservation) => reservation.service_date === date)
}

function filterAssignmentsForReservations(
  assignments: ReservationTableAssignment[],
  reservationIds: string[],
) {
  const reservationIdSet = new Set(reservationIds)

  return assignments.filter(
    (assignment) =>
      reservationIdSet.has(assignment.reservation_id) && assignment.table_id !== null,
  )
}

function getBlockedTableIds(params: {
  overrides: TableAvailabilityOverride[]
  date: ISODateString
  time: TimeString
  durationMinutes: number
}) {
  return new Set(
    params.overrides
      .filter((override) =>
        tableBlockOverlapsSlot({
          override,
          slotDate: params.date,
          slotTime: params.time,
          slotDurationMinutes: params.durationMinutes,
        }),
      )
      .map((override) => override.table_id),
  )
}

function buildCombinationPredicate(dataset: AvailabilityDataset) {
  if (dataset.settings.table_assignment_mode !== "adjacent_combination") {
    return undefined
  }

  return buildAdjacentCombinationPredicate({
    itemsByTableId: new Map(
      dataset.floorPlanItems
        .filter((item) => item.type === "table" && item.table_id)
        .map((item) => [item.table_id!, item]),
    ),
    floorsById: new Map(dataset.floors.map((floor) => [floor.id, floor])),
  })
}

export async function cancelExpiredPendingReservationsForSettings(params: {
  settingsSlug?: string
  settings?: RestaurantSettings
}) {
  const client = getReservationsAdminClient()
  const settings = params.settings ?? (await loadRestaurantSettings(client, params.settingsSlug ?? "default"))
  const { nowDate } = buildExpiredPendingCutoff(settings)
  const pendingReservations = await loadPendingReservationsThroughDate(client, settings.id, nowDate)
  const expiredReservations = pendingReservations.filter((reservation) =>
    isReservationExpiredPending(reservation, settings),
  )

  if (expiredReservations.length === 0) {
    return {
      settings,
      cancelledCount: 0,
    }
  }

  for (const reservation of expiredReservations) {
    await cancelReservation(client, {
      reservationId: reservation.id,
      settingsId: settings.id,
      internalNotes: [
        reservation.internal_notes?.trim(),
        `Cancelada automaticamente por tolerancia de ${settings.reservation_grace_period_minutes} minutos.`,
      ]
        .filter(Boolean)
        .join("\n"),
    })
  }

  return {
    settings,
    cancelledCount: expiredReservations.length,
  }
}

async function loadAvailabilityDataset(
  startDate: ISODateString,
  endDate: ISODateString,
  settingsSlug = "default",
): Promise<AvailabilityDataset> {
  const client = getReservationsAdminClient()
  const settings = await loadRestaurantSettings(client, settingsSlug)
  await cancelExpiredPendingReservationsForSettings({ settings })

  const [rules, overrides, tables, floors, floorPlanItems, tableAvailabilityOverrides, reservations] = await Promise.all([
    loadAvailabilityRules(client, settings.id),
    loadAvailabilityOverrides(client, settings.id, startDate, endDate),
    loadRestaurantTables(client, settings.id),
    loadRestaurantFloors(client, settings.id),
    loadFloorPlanItems(client, settings.id),
    loadTableAvailabilityOverrides(client, settings.id, startDate, endDate),
    loadReservations(client, settings.id, startDate, endDate),
  ])

  const assignments = await loadReservationAssignments(
    client,
    settings.id,
    reservations.map((reservation) => reservation.id),
  )

  return {
    settings,
    rules,
    overrides,
    tables,
    floors,
    floorPlanItems,
    tableAvailabilityOverrides,
    reservations,
    assignments,
  }
}

export function resolveEffectiveAvailabilityWindow(params: {
  settings: RestaurantSettings
  rules: AvailabilityRule[]
  overrides: AvailabilityOverride[]
  date: ISODateString
}): ResolvedAvailabilityWindow {
  const { settings, rules, overrides, date } = params
  const policyWindow = isDateWithinBookingWindow(settings, date)

  if (!policyWindow.allowed) {
    return {
      date,
      windows: [],
      isClosed: true,
      appliedRuleId: null,
      appliedOverrideId: null,
    }
  }

  const matchingRules = pickActiveRules(rules, date)
  const matchingOverride = overrides.find((override) => override.service_date === date) ?? null
  const baseWindows = matchingRules
    .map((rule) => buildWindowFromBase(settings, rule))
    .filter((window): window is AvailabilityWindow => Boolean(window))
  const baseWindow = baseWindows[0] ?? null

  if (matchingOverride?.is_closed) {
    return {
      date,
      windows: [],
      isClosed: true,
      appliedRuleId: matchingRules[0]?.id ?? null,
      appliedOverrideId: matchingOverride.id,
    }
  }

  if (matchingOverride) {
    return {
      date,
      windows: [buildWindowFromOverride(settings, matchingOverride, baseWindow)],
      isClosed: false,
      appliedRuleId: matchingRules[0]?.id ?? null,
      appliedOverrideId: matchingOverride.id,
    }
  }

  return {
    date,
    windows: baseWindows,
    isClosed: baseWindows.length === 0,
    appliedRuleId: matchingRules[0]?.id ?? null,
    appliedOverrideId: null,
  }
}

function mergeDailySlots(slotGroups: AvailabilitySlot[][]) {
  return slotGroups
    .flat()
    .sort((a, b) => a.time.localeCompare(b.time))
    .filter((slot, index, collection) => {
      const previous = collection[index - 1]
      return !previous || previous.time !== slot.time
    })
}

function buildDailyAvailability(
  dataset: AvailabilityDataset,
  date: ISODateString,
  partySize?: number,
): DailyAvailability {
  const resolvedWindow = resolveEffectiveAvailabilityWindow({
    settings: dataset.settings,
    rules: dataset.rules,
    overrides: dataset.overrides,
    date,
  })
  const reservations = filterReservationsForDate(dataset.reservations, date)
  const assignments = filterAssignmentsForReservations(
    dataset.assignments,
    reservations.map((reservation) => reservation.id),
  )
  const tableAvailabilityOverrides = dataset.tableAvailabilityOverrides.filter(
    (override) => override.service_date === date,
  )
  const maxTablesPerAssignment =
    dataset.settings.table_assignment_mode === "exact_table" ? 1 : undefined

  if (resolvedWindow.isClosed || resolvedWindow.windows.length === 0) {
    return applySameDayCutoff(
      dataset.settings,
      getDateAvailability({
        date,
        window: null,
        reservations,
        requestedPartySize: partySize,
        tables: dataset.tables,
        assignments,
        maxTablesPerAssignment,
        isTableCombinationAllowed: buildCombinationPredicate(dataset),
        appliedRuleId: resolvedWindow.appliedRuleId,
        appliedOverrideId: resolvedWindow.appliedOverrideId,
        isClosed: true,
      }),
    )
  }

  const windowDays = resolvedWindow.windows.map((window) =>
    getDateAvailability({
      date,
      window,
      reservations,
      requestedPartySize: partySize,
      tables: dataset.tables,
      assignments,
      maxTablesPerAssignment,
      isTableCombinationAllowed: buildCombinationPredicate(dataset),
      blockedTableIdsByTime: new Map(
        buildSlotTimes({
          startTime: window.start_time,
          endTime: window.end_time,
          lastSeatingTime: window.last_seating_time,
          slotIntervalMinutes: window.slot_interval_minutes,
        }).map((slotTime: TimeString) => [
          slotTime,
          getBlockedTableIds({
            overrides: tableAvailabilityOverrides,
            date,
            time: slotTime,
            durationMinutes: window.reservation_duration_minutes,
          }),
        ]),
      ),
      appliedRuleId: resolvedWindow.appliedRuleId,
      appliedOverrideId: resolvedWindow.appliedOverrideId,
      isClosed: false,
    }),
  )

  const day: DailyAvailability = {
    date,
    is_closed: false,
    window: resolvedWindow.windows[0] ?? null,
    windows: resolvedWindow.windows,
    slots: mergeDailySlots(windowDays.map((entry) => entry.slots)),
    applied_rule_id: resolvedWindow.appliedRuleId,
    applied_override_id: resolvedWindow.appliedOverrideId,
  }

  return applySameDayCutoff(dataset.settings, day)
}

function buildAvailabilitySuccessPayload(
  dataset: AvailabilityDataset,
  requestedPartySize: number | null,
  day: DailyAvailability | null,
  month: MonthAvailabilityResult | null,
): AvailabilityResponse {
  return {
    settings: {
      id: dataset.settings.id,
      slug: dataset.settings.slug,
      restaurant_name: dataset.settings.restaurant_name,
      timezone: dataset.settings.timezone,
      capacity_mode: dataset.settings.capacity_mode,
      table_assignment_mode: dataset.settings.table_assignment_mode,
      min_party_size: dataset.settings.min_party_size,
      max_party_size: dataset.settings.max_party_size,
      max_online_party_size: dataset.settings.max_online_party_size,
      booking_window_days: dataset.settings.booking_window_days,
      same_day_cutoff_minutes: dataset.settings.same_day_cutoff_minutes,
    },
    requested_party_size: requestedPartySize,
    day,
    month,
  }
}

function parseISODateString(value: string): ISODateString {
  const parts = parseISODate(value)
  return toISODateString(parts)
}

function ensureDateMatchesMonth(date: ISODateString, month: string) {
  const monthParts = parseMonth(month)
  const dateParts = parseISODate(date)

  if (monthParts.year !== dateParts.year || monthParts.month !== dateParts.month) {
    throw new ReservationServiceError(
      400,
      "date_month_mismatch",
      "The provided date must belong to the provided month.",
      { date, month },
    )
  }
}

async function cancelReservationAfterAssignmentFailure(params: {
  reservationId: string
  settingsId: string
  originalError: unknown
}) {
  const { reservationId, settingsId, originalError } = params
  const client = getReservationsAdminClient()
  const normalizedOriginalError = toReservationError(originalError)

  try {
    await cancelReservation(client, {
      reservationId,
      settingsId,
      internalNotes:
        "Automatically cancelled after reservation table assignment persistence failed.",
    })

    throw new ReservationServiceError(
      500,
      "assignment_persistence_failed",
      "Reservation table assignment persistence failed after reservation creation. The reservation was cancelled.",
      {
        reservation_id: reservationId,
        cleanup_performed: true,
        assignment_error: serializeReservationError(normalizedOriginalError),
      },
      normalizedOriginalError,
    )
  } catch (cleanupError) {
    if (cleanupError instanceof ReservationServiceError) {
      throw cleanupError
    }

    throw new ReservationServiceError(
      500,
      "assignment_persistence_failed",
      "Reservation table assignment persistence failed after reservation creation, and cleanup did not complete cleanly.",
      {
        reservation_id: reservationId,
        cleanup_performed: false,
        assignment_error: serializeReservationError(normalizedOriginalError),
        cleanup_error: serializeReservationError(cleanupError),
      },
      normalizedOriginalError,
    )
  }
}

export async function getPublicAvailability(params: {
  settingsSlug?: string
  date?: string
  month?: string
  partySize?: number
}): Promise<AvailabilityResponse> {
  try {
    const { settingsSlug = "default", partySize } = params

    if (!params.date && !params.month) {
      throw new ReservationServiceError(
        400,
        "missing_availability_target",
        "Provide either a date or a month when requesting availability.",
      )
    }

    let startDate: ISODateString
    let endDate: ISODateString
    let monthInfo: { month: string; dates: ISODateString[] } | null = null

    if (params.month) {
      const monthRange = getMonthRange(params.month)
      startDate = monthRange.startDate
      endDate = monthRange.endDate
      monthInfo = {
        month: params.month,
        dates: monthRange.dates,
      }
    } else {
      const parsedDate = parseISODateString(params.date!)
      startDate = parsedDate
      endDate = parsedDate
    }

    if (params.date) {
      const parsedDate = parseISODateString(params.date)

      if (monthInfo) {
        ensureDateMatchesMonth(parsedDate, monthInfo.month)
      } else {
        startDate = parsedDate
        endDate = parsedDate
      }
    }

    const dataset = await loadAvailabilityDataset(startDate, endDate, settingsSlug)
    const normalizedPartySize = partySize ?? null

    const day = params.date
      ? buildDailyAvailability(
          dataset,
          parseISODateString(params.date),
          normalizedPartySize ?? undefined,
        )
      : null
    const month = monthInfo
      ? {
          month: monthInfo.month,
          requested_party_size: normalizedPartySize,
          days: monthInfo.dates.map((date) =>
            summarizeDay(buildDailyAvailability(dataset, date, normalizedPartySize ?? undefined)),
          ),
        }
      : null

    return buildAvailabilitySuccessPayload(dataset, normalizedPartySize, day, month)
  } catch (error) {
    throw toReservationError(error)
  }
}

function findMatchingSlot(day: DailyAvailability, requestedTime: TimeString) {
  return day.slots.find((slot) => slot.time === requestedTime) ?? null
}

function assertPartySizeWithinSettings(settings: RestaurantSettings, partySize: number) {
  if (!Number.isInteger(partySize) || partySize < settings.min_party_size || partySize > settings.max_party_size) {
    throw new ReservationServiceError(
      400,
      "invalid_party_size",
      `Party size must be between ${settings.min_party_size} and ${settings.max_party_size}.`,
      {
        min_party_size: settings.min_party_size,
        max_party_size: settings.max_party_size,
      },
    )
  }
}

function assertPartySizeAllowedForOnline(settings: RestaurantSettings, partySize: number) {
  if (partySize > settings.max_online_party_size) {
    throw new ReservationServiceError(
      409,
      "contact_required_for_large_party",
      `Online reservations are only available up to ${settings.max_online_party_size} guests.`,
      {
        max_online_party_size: settings.max_online_party_size,
      },
    )
  }
}

function assertTimeFormat(time: string): TimeString {
  const parsed = timeSchema.safeParse(time)

  if (!parsed.success) {
    throw new ReservationServiceError(400, "invalid_time", "Time must use HH:MM format.")
  }

  return parsed.data as TimeString
}

function assertSlotAvailable(day: DailyAvailability, time: TimeString) {
  const slot = findMatchingSlot(day, time)

  if (!slot) {
    throw new ReservationServiceError(
      400,
      "invalid_slot",
      "The selected time is not part of the current availability window.",
      { available_slots: day.slots.map((candidate) => candidate.time) },
    )
  }

  if (!slot.available) {
    throw new ReservationServiceError(
      409,
      "slot_unavailable",
      "The selected reservation time is no longer available.",
      { reason: slot.reason, time: slot.time, date: slot.date },
    )
  }

  return slot
}

function buildReservationInsertPayload(
  settings: RestaurantSettings,
  input: Omit<CreateReservationInput, "date" | "time"> & {
    date: ISODateString
    time: TimeString
  },
): ReservationInsert {
  return {
    settings_id: settings.id,
    service_date: input.date,
    service_time: input.time,
    party_size: input.partySize,
    guest_name: input.guestName.trim(),
    guest_email: input.guestEmail.trim().toLowerCase(),
    guest_phone: input.guestPhone?.trim() || null,
    special_requests: input.specialRequests?.trim() || null,
    source: input.source?.trim() || "website",
    quoted_duration_minutes: input.quotedDurationMinutes ?? null,
  }
}

function buildAssignmentInserts(params: {
  reservationId: string
  settingsId: string
  partySize: number
  tables: RestaurantTable[]
}) {
  const { reservationId, settingsId, partySize, tables } = params
  const baseGuestCount = Math.floor(partySize / tables.length)
  const remainder = partySize % tables.length

  return tables.map((table, index) => ({
    reservation_id: reservationId,
    settings_id: settingsId,
    table_id: table.id,
    table_name_snapshot: table.name,
    assigned_guest_count: baseGuestCount + (index < remainder ? 1 : 0),
  }))
}

function getSelectedTimeAssignment(params: {
  slot: AvailabilitySlot
  dataset: AvailabilityDataset
  date: ISODateString
  time: TimeString
  partySize: number
}) {
  const { slot, dataset, date, time, partySize } = params

  const reservations = filterReservationsForDate(dataset.reservations, date)
  const assignments = filterAssignmentsForReservations(
    dataset.assignments,
    reservations.map((reservation) => reservation.id),
  )
  const blockedTableIds = getBlockedTableIds({
    overrides: dataset.tableAvailabilityOverrides,
    date,
    time,
    durationMinutes:
      slot.reservation_duration_minutes ?? dataset.settings.default_reservation_duration_minutes,
  })

  if (slot.capacity_mode === "seat_pool") {
    const result = getSeatPoolAvailability({
      reservations,
      requestedPartySize: partySize,
      slotTime: time,
      slotDurationMinutes: slot.reservation_duration_minutes ?? dataset.settings.default_reservation_duration_minutes,
      maxCoversPerSlot: slot.max_covers_per_slot,
    })

    return {
      available: result.available,
      assignmentTableIds: [] as string[],
      capacityMode: "seat_pool" as const,
    }
  }

  const result = getFixedTablesAvailability({
    reservations,
    requestedPartySize: partySize,
    slotTime: time,
    slotDurationMinutes: slot.reservation_duration_minutes ?? dataset.settings.default_reservation_duration_minutes,
    tables: dataset.tables.filter((table) => !blockedTableIds.has(table.id)),
    assignments,
    maxTablesPerAssignment:
      dataset.settings.table_assignment_mode === "exact_table" ? 1 : undefined,
    isTableCombinationAllowed: buildCombinationPredicate(dataset),
  })

  return {
    available: result.available,
    assignmentTableIds: result.assignment?.tableIds ?? [],
    capacityMode: "fixed_tables" as const,
  }
}

export async function createReservationRecord(
  input: CreateReservationInput,
): Promise<CreateReservationResult> {
  try {
    const normalizedDate = parseISODateString(input.date)
    const normalizedTime = assertTimeFormat(input.time)
    const dataset = await loadAvailabilityDataset(
      normalizedDate,
      normalizedDate,
      input.settingsSlug ?? "default",
    )

    assertPartySizeWithinSettings(dataset.settings, input.partySize)
    assertPartySizeAllowedForOnline(dataset.settings, input.partySize)

    const day = buildDailyAvailability(dataset, normalizedDate, input.partySize)

    if (day.is_closed || day.windows.length === 0) {
      throw new ReservationServiceError(
        409,
        "date_unavailable",
        "Reservations are not available for the selected date.",
        { date: normalizedDate },
      )
    }

    const selectedSlot = assertSlotAvailable(day, normalizedTime)

    const assignmentCheck = getSelectedTimeAssignment({
      slot: selectedSlot,
      dataset,
      date: normalizedDate,
      time: normalizedTime,
      partySize: input.partySize,
    })

    if (!assignmentCheck?.available) {
      throw new ReservationServiceError(
        409,
        "slot_unavailable",
        "The selected reservation time is no longer available.",
        { date: normalizedDate, time: normalizedTime },
      )
    }

    const client = getReservationsAdminClient()
    const reservation = await insertReservation(
      client,
      buildReservationInsertPayload(dataset.settings, {
        ...input,
        date: normalizedDate,
        time: normalizedTime,
      }),
    )

    let assignments: ReservationTableAssignment[] = []

    if (
      assignmentCheck.capacityMode === "fixed_tables" &&
      assignmentCheck.assignmentTableIds.length > 0
    ) {
      try {
        assignments = await insertReservationAssignments(
          client,
          buildAssignmentInserts({
            reservationId: reservation.id,
            settingsId: dataset.settings.id,
            partySize: input.partySize,
            tables: dataset.tables.filter((table) =>
              assignmentCheck.assignmentTableIds.includes(table.id),
            ),
          }),
        )
      } catch (assignmentError) {
        await cancelReservationAfterAssignmentFailure({
          reservationId: reservation.id,
          settingsId: dataset.settings.id,
          originalError: assignmentError,
        })
      }
    }

    const refreshedDataset = await loadAvailabilityDataset(
      normalizedDate,
      normalizedDate,
      input.settingsSlug ?? "default",
    )

    return {
      reservation,
      assignments,
      day: buildDailyAvailability(refreshedDataset, normalizedDate, input.partySize),
    }
  } catch (error) {
    throw toReservationError(error)
  }
}
