import type {
  AvailabilitySlot,
  AvailabilityWindow,
  DailyAvailability,
  Reservation,
  ReservationStatus,
  ReservationTableAssignment,
  RestaurantTable,
  ISODateString,
  TimeString,
} from "@/lib/types/reservations"
import {
  findBestTableAssignment,
  isTableCombinationAllowedByCombinableGroup,
  resolveOccupiedTables,
  reservationOverlapsSlot,
  type TableCombinationPredicate,
  type TableAssignmentResult,
} from "@/lib/reservations/assignment"
import { buildSlotTimes } from "@/lib/reservations/time"

const DEFAULT_ACTIVE_STATUSES: ReservationStatus[] = ["pending", "confirmed"]

export interface BaseAvailabilityInput {
  reservations: Reservation[]
  requestedPartySize: number
  slotTime: TimeString
  slotDurationMinutes: number
  defaultDurationMinutes?: number
  activeStatuses?: ReservationStatus[]
  excludeReservationId?: string
}

export interface SeatPoolAvailabilityInput extends BaseAvailabilityInput {
  maxCoversPerSlot: number | null
}

export interface FixedTablesAvailabilityInput extends BaseAvailabilityInput {
  tables: RestaurantTable[]
  assignments?: ReservationTableAssignment[]
  maxTablesPerAssignment?: number
  isTableCombinationAllowed?: TableCombinationPredicate
}

export interface AvailabilityComputationResult {
  available: boolean
  remainingCapacity: number | null
  remainingTables: number | null
  reason: string | null
}

export interface FixedTablesAvailabilityResult extends AvailabilityComputationResult {
  assignment: TableAssignmentResult | null
  occupiedTableIds: string[]
}

export interface SlotAvailabilityInput {
  date: ISODateString
  time: TimeString
  window: AvailabilityWindow
  requestedPartySize: number
  reservations: Reservation[]
  tables?: RestaurantTable[]
  assignments?: ReservationTableAssignment[]
  maxTablesPerAssignment?: number
  isTableCombinationAllowed?: TableCombinationPredicate
  blockedTableIds?: Set<string>
  activeStatuses?: ReservationStatus[]
  excludeReservationId?: string
}

export interface DateAvailabilityInput {
  date: ISODateString
  window: AvailabilityWindow | null
  reservations: Reservation[]
  requestedPartySize?: number
  tables?: RestaurantTable[]
  assignments?: ReservationTableAssignment[]
  maxTablesPerAssignment?: number
  isTableCombinationAllowed?: TableCombinationPredicate
  blockedTableIdsByTime?: Map<TimeString, Set<string>>
  appliedRuleId?: string | null
  appliedOverrideId?: string | null
  isClosed?: boolean
  activeStatuses?: ReservationStatus[]
  excludeReservationId?: string
}

function isPartySizeWithinWindow(
  partySize: number,
  window: AvailabilityWindow,
) {
  return partySize >= window.party_size_min && partySize <= window.party_size_max
}

function getEffectiveStatuses(activeStatuses?: ReservationStatus[]) {
  return activeStatuses ?? DEFAULT_ACTIVE_STATUSES
}

function getRelevantReservations(
  reservations: Reservation[],
  activeStatuses: ReservationStatus[],
  excludeReservationId?: string,
) {
  return reservations.filter(
    (reservation) =>
      reservation.id !== excludeReservationId &&
      activeStatuses.includes(reservation.status),
  )
}

export { isTableCombinationAllowedByCombinableGroup }

export function getSeatPoolAvailability({
  reservations,
  requestedPartySize,
  slotTime,
  slotDurationMinutes,
  maxCoversPerSlot,
  defaultDurationMinutes = slotDurationMinutes,
  activeStatuses = DEFAULT_ACTIVE_STATUSES,
  excludeReservationId,
}: SeatPoolAvailabilityInput): AvailabilityComputationResult {
  if (maxCoversPerSlot === null) {
    return {
      available: false,
      remainingCapacity: null,
      remainingTables: null,
      reason: "missing_capacity_config",
    }
  }

  const reservedSeats = reservations
    .filter((reservation) => reservation.id !== excludeReservationId)
    .filter((reservation) => activeStatuses.includes(reservation.status))
    .filter((reservation) =>
      reservationOverlapsSlot({
        reservation,
        slotTime,
        slotDurationMinutes,
        defaultDurationMinutes,
      }),
    )
    .reduce((sum, reservation) => sum + reservation.party_size, 0)

  const remainingCapacity = Math.max(maxCoversPerSlot - reservedSeats, 0)

  return {
    available: remainingCapacity >= requestedPartySize,
    remainingCapacity,
    remainingTables: null,
    reason: remainingCapacity >= requestedPartySize ? null : "insufficient_capacity",
  }
}

export function getFixedTablesAvailability({
  reservations,
  requestedPartySize,
  slotTime,
  slotDurationMinutes,
  tables,
  assignments = [],
  maxTablesPerAssignment,
  isTableCombinationAllowed,
  defaultDurationMinutes = slotDurationMinutes,
  activeStatuses = DEFAULT_ACTIVE_STATUSES,
  excludeReservationId,
}: FixedTablesAvailabilityInput): FixedTablesAvailabilityResult {
  const activeTables = tables.filter((table) => table.is_active)

  if (activeTables.length === 0) {
    return {
      available: false,
      remainingCapacity: null,
      remainingTables: 0,
      reason: "no_active_tables",
      assignment: null,
      occupiedTableIds: [],
    }
  }

  const occupied = resolveOccupiedTables({
    tables: activeTables,
    reservations,
    assignments,
    slotTime,
    slotDurationMinutes,
    defaultDurationMinutes,
    activeStatuses,
    excludeReservationId,
    maxTablesPerAssignment,
    isTableCombinationAllowed,
  })

  if (occupied.unresolvedReservationIds.length > 0) {
    return {
      available: false,
      remainingCapacity: null,
      remainingTables: Math.max(activeTables.length - occupied.occupiedTableIds.size, 0),
      reason: "unresolved_existing_assignments",
      assignment: null,
      occupiedTableIds: [...occupied.occupiedTableIds],
    }
  }

  const freeTables = activeTables.filter(
    (table) => !occupied.occupiedTableIds.has(table.id),
  )
  const assignment = findBestTableAssignment({
    tables: freeTables,
    partySize: requestedPartySize,
    maxTablesPerAssignment,
    isTableCombinationAllowed,
  })

  return {
    available: Boolean(assignment),
    remainingCapacity: null,
    remainingTables: freeTables.length,
    reason: assignment ? null : "insufficient_capacity",
    assignment,
    occupiedTableIds: [...occupied.occupiedTableIds],
  }
}

export function getSlotAvailability({
  date,
  time,
  window,
  requestedPartySize,
  reservations,
  tables = [],
  assignments = [],
  maxTablesPerAssignment,
  isTableCombinationAllowed,
  blockedTableIds,
  activeStatuses,
  excludeReservationId,
}: SlotAvailabilityInput): AvailabilitySlot {
  if (!isPartySizeWithinWindow(requestedPartySize, window)) {
    return {
      date,
      time,
      available: false,
      remaining_capacity: null,
      remaining_tables: null,
      reason: "party_size_out_of_range",
      window_start_time: window.start_time,
      window_end_time: window.end_time,
      reservation_duration_minutes: window.reservation_duration_minutes,
      capacity_mode: window.capacity_mode,
      max_covers_per_slot: window.max_covers_per_slot,
    }
  }

  const baseInput = {
    reservations,
    requestedPartySize,
    slotTime: time,
    slotDurationMinutes: window.reservation_duration_minutes,
    defaultDurationMinutes: window.reservation_duration_minutes,
    activeStatuses: getEffectiveStatuses(activeStatuses),
    excludeReservationId,
  }

  if (window.capacity_mode === "seat_pool") {
    const seatPoolResult = getSeatPoolAvailability({
      ...baseInput,
      maxCoversPerSlot: window.max_covers_per_slot,
    })

    return {
      date,
      time,
      available: seatPoolResult.available,
      remaining_capacity: seatPoolResult.remainingCapacity,
      remaining_tables: seatPoolResult.remainingTables,
      reason: seatPoolResult.reason,
      window_start_time: window.start_time,
      window_end_time: window.end_time,
      reservation_duration_minutes: window.reservation_duration_minutes,
      capacity_mode: window.capacity_mode,
      max_covers_per_slot: window.max_covers_per_slot,
    }
  }

  const fixedTablesResult = getFixedTablesAvailability({
    ...baseInput,
    tables: tables.filter((table) => !blockedTableIds?.has(table.id)),
    assignments,
    maxTablesPerAssignment,
    isTableCombinationAllowed,
  })

  return {
    date,
    time,
    available: fixedTablesResult.available,
    remaining_capacity: fixedTablesResult.remainingCapacity,
    remaining_tables: fixedTablesResult.remainingTables,
    reason: fixedTablesResult.reason,
    window_start_time: window.start_time,
    window_end_time: window.end_time,
    reservation_duration_minutes: window.reservation_duration_minutes,
    capacity_mode: window.capacity_mode,
    max_covers_per_slot: window.max_covers_per_slot,
  }
}

export function getDateAvailability({
  date,
  window,
  reservations,
  requestedPartySize,
  tables = [],
  assignments = [],
  maxTablesPerAssignment,
  isTableCombinationAllowed,
  blockedTableIdsByTime,
  appliedRuleId = null,
  appliedOverrideId = null,
  isClosed = false,
  activeStatuses,
  excludeReservationId,
}: DateAvailabilityInput): DailyAvailability {
  if (isClosed || !window) {
    return {
      date,
      is_closed: true,
      window: null,
      windows: [],
      slots: [],
      applied_rule_id: appliedRuleId,
      applied_override_id: appliedOverrideId,
    }
  }

  const effectivePartySize = requestedPartySize ?? window.party_size_min
  const effectiveStatuses = getEffectiveStatuses(activeStatuses)
  const relevantReservations = getRelevantReservations(
    reservations,
    effectiveStatuses,
    excludeReservationId,
  )

  if (!isPartySizeWithinWindow(effectivePartySize, window)) {
    const slots = buildSlotTimes({
      startTime: window.start_time,
      endTime: window.end_time,
      lastSeatingTime: window.last_seating_time,
      slotIntervalMinutes: window.slot_interval_minutes,
    }).map((time) => ({
      date,
      time,
      available: false,
      remaining_capacity: null,
      remaining_tables: null,
      reason: "party_size_out_of_range",
      window_start_time: window.start_time,
      window_end_time: window.end_time,
      reservation_duration_minutes: window.reservation_duration_minutes,
      capacity_mode: window.capacity_mode,
      max_covers_per_slot: window.max_covers_per_slot,
    }))

    return {
      date,
      is_closed: false,
      window,
      windows: [window],
      slots,
      applied_rule_id: appliedRuleId,
      applied_override_id: appliedOverrideId,
    }
  }

  const slotTimes = buildSlotTimes({
    startTime: window.start_time,
    endTime: window.end_time,
    lastSeatingTime: window.last_seating_time,
    slotIntervalMinutes: window.slot_interval_minutes,
  })

  const slots = slotTimes.map((time) =>
    getSlotAvailability({
      date,
      time,
      window,
      requestedPartySize: effectivePartySize,
      reservations: relevantReservations,
      tables,
      assignments,
      maxTablesPerAssignment,
      isTableCombinationAllowed,
      blockedTableIds: blockedTableIdsByTime?.get(time),
      activeStatuses: effectiveStatuses,
    }),
  )

  return {
    date,
    is_closed: false,
    window,
    windows: [window],
    slots,
    applied_rule_id: appliedRuleId,
    applied_override_id: appliedOverrideId,
  }
}
