import { createSupabaseAdminClient } from "@/lib/supabase/server"
import type {
  AvailabilityOverride,
  AvailabilityRule,
  FloorPlanItem,
  FloorPlanItemInsert,
  ISODateString,
  Reservation,
  ReservationInsert,
  ReservationTableAssignment,
  ReservationTableAssignmentInsert,
  TableAvailabilityOverride,
  TableAvailabilityOverrideInsert,
  RestaurantFloor,
  RestaurantFloorInsert,
  RestaurantSettings,
  RestaurantTable,
  TimeString,
} from "@/lib/types/reservations"

type SupabaseAdminClient = ReturnType<typeof createSupabaseAdminClient>

export class ReservationError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: Record<string, unknown>
  readonly cause?: unknown

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, unknown>,
    cause?: unknown,
  ) {
    super(message)
    this.name = "ReservationError"
    this.status = status
    this.code = code
    this.details = details
    this.cause = cause
  }
}

export interface SerializedReservationError {
  code: string
  message: string
  details: Record<string, unknown> | null
}

function normalizeDate(value: string): ISODateString {
  return value as ISODateString
}

function normalizeTime(value: string): TimeString {
  return value as TimeString
}

function mapSettingsRow(row: Record<string, unknown>): RestaurantSettings {
  return {
    id: String(row.id),
    slug: String(row.slug),
    restaurant_name: String(row.restaurant_name),
    timezone: String(row.timezone),
    capacity_mode: row.capacity_mode as RestaurantSettings["capacity_mode"],
    table_assignment_mode: row.table_assignment_mode as RestaurantSettings["table_assignment_mode"],
    min_party_size: Number(row.min_party_size),
    max_party_size: Number(row.max_party_size),
    max_online_party_size: Number(row.max_online_party_size),
    max_covers_per_slot: row.max_covers_per_slot === null ? null : Number(row.max_covers_per_slot),
    slot_interval_minutes: Number(row.slot_interval_minutes),
    default_reservation_duration_minutes: Number(row.default_reservation_duration_minutes),
    reservation_grace_period_minutes: Number(row.reservation_grace_period_minutes),
    booking_window_days: Number(row.booking_window_days),
    same_day_cutoff_minutes: Number(row.same_day_cutoff_minutes),
    cancellation_cutoff_hours: Number(row.cancellation_cutoff_hours),
    confirmation_required: Boolean(row.confirmation_required),
    notes: row.notes === null ? null : String(row.notes),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  }
}

function mapRuleRow(row: Record<string, unknown>): AvailabilityRule {
  return {
    id: String(row.id),
    settings_id: String(row.settings_id),
    label: row.label === null ? null : String(row.label),
    day_of_week: Number(row.day_of_week) as AvailabilityRule["day_of_week"],
    is_active: Boolean(row.is_active),
    start_time: normalizeTime(String(row.start_time)),
    end_time: normalizeTime(String(row.end_time)),
    last_seating_time: row.last_seating_time === null ? null : normalizeTime(String(row.last_seating_time)),
    party_size_min: row.party_size_min === null ? null : Number(row.party_size_min),
    party_size_max: row.party_size_max === null ? null : Number(row.party_size_max),
    capacity_mode: row.capacity_mode as AvailabilityRule["capacity_mode"],
    max_covers_per_slot: row.max_covers_per_slot === null ? null : Number(row.max_covers_per_slot),
    slot_interval_minutes:
      row.slot_interval_minutes === null ? null : Number(row.slot_interval_minutes),
    reservation_duration_minutes:
      row.reservation_duration_minutes === null
        ? null
        : Number(row.reservation_duration_minutes),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  }
}

function mapOverrideRow(row: Record<string, unknown>): AvailabilityOverride {
  return {
    id: String(row.id),
    settings_id: String(row.settings_id),
    label: row.label === null ? null : String(row.label),
    service_date: normalizeDate(String(row.service_date)),
    is_closed: Boolean(row.is_closed),
    start_time: row.start_time === null ? null : normalizeTime(String(row.start_time)),
    end_time: row.end_time === null ? null : normalizeTime(String(row.end_time)),
    last_seating_time: row.last_seating_time === null ? null : normalizeTime(String(row.last_seating_time)),
    party_size_min: row.party_size_min === null ? null : Number(row.party_size_min),
    party_size_max: row.party_size_max === null ? null : Number(row.party_size_max),
    capacity_mode: row.capacity_mode as AvailabilityOverride["capacity_mode"],
    max_covers_per_slot: row.max_covers_per_slot === null ? null : Number(row.max_covers_per_slot),
    slot_interval_minutes:
      row.slot_interval_minutes === null ? null : Number(row.slot_interval_minutes),
    reservation_duration_minutes:
      row.reservation_duration_minutes === null
        ? null
        : Number(row.reservation_duration_minutes),
    notes: row.notes === null ? null : String(row.notes),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  }
}

function mapTableRow(row: Record<string, unknown>): RestaurantTable {
  return {
    id: String(row.id),
    settings_id: String(row.settings_id),
    name: String(row.name),
    location: row.location === null ? null : String(row.location),
    seats_min: Number(row.seats_min),
    seats_max: Number(row.seats_max),
    sort_order: Number(row.sort_order),
    is_active: Boolean(row.is_active),
    combinable_group: row.combinable_group === null ? null : String(row.combinable_group),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  }
}

function mapFloorRow(row: Record<string, unknown>): RestaurantFloor {
  return {
    id: String(row.id),
    settings_id: String(row.settings_id),
    name: String(row.name),
    sort_order: Number(row.sort_order),
    width: Number(row.width),
    height: Number(row.height),
    is_active: Boolean(row.is_active),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  }
}

function mapFloorPlanItemRow(row: Record<string, unknown>): FloorPlanItem {
  return {
    id: String(row.id),
    settings_id: String(row.settings_id),
    floor_id: String(row.floor_id),
    table_id: row.table_id === null ? null : String(row.table_id),
    type: row.type as FloorPlanItem["type"],
    label: row.label === null ? null : String(row.label),
    x: Number(row.x),
    y: Number(row.y),
    width: Number(row.width),
    height: Number(row.height),
    rotation: Number(row.rotation),
    z_index: Number(row.z_index),
    metadata:
      row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : {},
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  }
}

function mapReservationRow(row: Record<string, unknown>): Reservation {
  return {
    id: String(row.id),
    settings_id: String(row.settings_id),
    confirmation_code: String(row.confirmation_code),
    status: row.status as Reservation["status"],
    service_date: normalizeDate(String(row.service_date)),
    service_time: normalizeTime(String(row.service_time)),
    party_size: Number(row.party_size),
    guest_name: String(row.guest_name),
    guest_email: String(row.guest_email),
    guest_phone: row.guest_phone === null ? null : String(row.guest_phone),
    special_requests: row.special_requests === null ? null : String(row.special_requests),
    internal_notes: row.internal_notes === null ? null : String(row.internal_notes),
    source: String(row.source),
    quoted_duration_minutes:
      row.quoted_duration_minutes === null ? null : Number(row.quoted_duration_minutes),
    hold_expires_at: row.hold_expires_at === null ? null : String(row.hold_expires_at),
    cancelled_at: row.cancelled_at === null ? null : String(row.cancelled_at),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  }
}

function mapAssignmentRow(row: Record<string, unknown>): ReservationTableAssignment {
  return {
    id: String(row.id),
    settings_id: String(row.settings_id),
    reservation_id: String(row.reservation_id),
    table_id: row.table_id === null ? null : String(row.table_id),
    table_name_snapshot: row.table_name_snapshot === null ? null : String(row.table_name_snapshot),
    assigned_guest_count:
      row.assigned_guest_count === null ? null : Number(row.assigned_guest_count),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  }
}

function mapTableAvailabilityOverrideRow(row: Record<string, unknown>): TableAvailabilityOverride {
  return {
    id: String(row.id),
    settings_id: String(row.settings_id),
    table_id: String(row.table_id),
    service_date: normalizeDate(String(row.service_date)),
    start_time: normalizeTime(String(row.start_time)),
    end_time: normalizeTime(String(row.end_time)),
    notes: row.notes === null ? null : String(row.notes),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  }
}

function buildErrorMessage(action: string, message: string) {
  return `Failed to ${action}: ${message}`
}

function stripUndefinedId<TRecord extends { id?: string }>(record: TRecord): TRecord | Omit<TRecord, "id"> {
  if (record.id) {
    return record
  }

  const { id, ...rest } = record
  return rest
}

function throwQueryError(
  action: string,
  message: string,
  details?: Record<string, unknown>,
  cause?: unknown,
): never {
  throw new ReservationError(
    500,
    "reservation_query_failed",
    buildErrorMessage(action, message),
    {
      action,
      ...details,
    },
    cause,
  )
}

export function toReservationError(error: unknown): ReservationError {
  if (error instanceof ReservationError) {
    return error
  }

  if (error instanceof Error) {
    return new ReservationError(
      500,
      "reservation_runtime_error",
      error.message || "Unexpected reservation runtime error.",
      {
        name: error.name,
      },
      error,
    )
  }

  return new ReservationError(
    500,
    "reservation_runtime_error",
    "Unexpected reservation runtime error.",
    {
      received_type: typeof error,
    },
    error,
  )
}

export function serializeReservationError(error: unknown): SerializedReservationError {
  const normalized = toReservationError(error)

  return {
    code: normalized.code,
    message: normalized.message,
    details: normalized.details ?? null,
  }
}

export function getReservationsAdminClient() {
  return createSupabaseAdminClient()
}

export async function loadRestaurantSettings(
  client: SupabaseAdminClient,
  slug = "default",
): Promise<RestaurantSettings> {
  const { data, error } = await client
    .from("restaurant_settings")
    .select("*")
    .eq("slug", slug)
    .maybeSingle()

  if (error) {
    throwQueryError(
      "load restaurant settings",
      error.message,
      { slug, supabase_code: error.code ?? null },
      error,
    )
  }

  if (!data) {
    throw new ReservationError(
      404,
      "restaurant_settings_not_found",
      buildErrorMessage("load restaurant settings", `no settings found for slug "${slug}"`),
      { slug },
    )
  }

  return mapSettingsRow(data)
}

export async function loadAvailabilityRules(
  client: SupabaseAdminClient,
  settingsId: string,
): Promise<AvailabilityRule[]> {
  const { data, error } = await client
    .from("availability_rules")
    .select("*")
    .eq("settings_id", settingsId)
    .eq("is_active", true)
    .order("day_of_week", { ascending: true })
    .order("start_time", { ascending: true })

  if (error) {
    throwQueryError(
      "load availability rules",
      error.message,
      { settings_id: settingsId, supabase_code: error.code ?? null },
      error,
    )
  }

  return (data ?? []).map(mapRuleRow)
}

export async function loadAvailabilityOverrides(
  client: SupabaseAdminClient,
  settingsId: string,
  startDate: ISODateString,
  endDate: ISODateString,
): Promise<AvailabilityOverride[]> {
  const { data, error } = await client
    .from("availability_overrides")
    .select("*")
    .eq("settings_id", settingsId)
    .gte("service_date", startDate)
    .lte("service_date", endDate)
    .order("service_date", { ascending: true })

  if (error) {
    throwQueryError(
      "load availability overrides",
      error.message,
      {
        settings_id: settingsId,
        start_date: startDate,
        end_date: endDate,
        supabase_code: error.code ?? null,
      },
      error,
    )
  }

  return (data ?? []).map(mapOverrideRow)
}

export async function loadRestaurantTables(
  client: SupabaseAdminClient,
  settingsId: string,
): Promise<RestaurantTable[]> {
  const { data, error } = await client
    .from("restaurant_tables")
    .select("*")
    .eq("settings_id", settingsId)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true })

  if (error) {
    throwQueryError(
      "load restaurant tables",
      error.message,
      { settings_id: settingsId, supabase_code: error.code ?? null },
      error,
    )
  }

  return (data ?? []).map(mapTableRow)
}

export async function loadRestaurantFloors(
  client: SupabaseAdminClient,
  settingsId: string,
): Promise<RestaurantFloor[]> {
  const { data, error } = await client
    .from("restaurant_floors")
    .select("*")
    .eq("settings_id", settingsId)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true })

  if (error) {
    throwQueryError(
      "load restaurant floors",
      error.message,
      { settings_id: settingsId, supabase_code: error.code ?? null },
      error,
    )
  }

  return (data ?? []).map(mapFloorRow)
}

export async function loadFloorPlanItems(
  client: SupabaseAdminClient,
  settingsId: string,
): Promise<FloorPlanItem[]> {
  const { data, error } = await client
    .from("floor_plan_items")
    .select("*")
    .eq("settings_id", settingsId)
    .order("z_index", { ascending: true })
    .order("created_at", { ascending: true })

  if (error) {
    throwQueryError(
      "load floor plan items",
      error.message,
      { settings_id: settingsId, supabase_code: error.code ?? null },
      error,
    )
  }

  return (data ?? []).map(mapFloorPlanItemRow)
}

export async function loadTableAvailabilityOverrides(
  client: SupabaseAdminClient,
  settingsId: string,
  startDate: ISODateString,
  endDate: ISODateString,
): Promise<TableAvailabilityOverride[]> {
  const { data, error } = await client
    .from("table_availability_overrides")
    .select("*")
    .eq("settings_id", settingsId)
    .gte("service_date", startDate)
    .lte("service_date", endDate)
    .order("service_date", { ascending: true })
    .order("start_time", { ascending: true })

  if (error) {
    throwQueryError(
      "load table availability overrides",
      error.message,
      {
        settings_id: settingsId,
        start_date: startDate,
        end_date: endDate,
        supabase_code: error.code ?? null,
      },
      error,
    )
  }

  return (data ?? []).map(mapTableAvailabilityOverrideRow)
}

export async function loadReservations(
  client: SupabaseAdminClient,
  settingsId: string,
  startDate: ISODateString,
  endDate: ISODateString,
): Promise<Reservation[]> {
  const { data, error } = await client
    .from("reservations")
    .select("*")
    .eq("settings_id", settingsId)
    .gte("service_date", startDate)
    .lte("service_date", endDate)
    .order("service_date", { ascending: true })
    .order("service_time", { ascending: true })

  if (error) {
    throwQueryError(
      "load reservations",
      error.message,
      {
        settings_id: settingsId,
        start_date: startDate,
        end_date: endDate,
        supabase_code: error.code ?? null,
      },
      error,
    )
  }

  return (data ?? []).map(mapReservationRow)
}

export async function loadPendingReservationsThroughDate(
  client: SupabaseAdminClient,
  settingsId: string,
  endDate: ISODateString,
): Promise<Reservation[]> {
  const { data, error } = await client
    .from("reservations")
    .select("*")
    .eq("settings_id", settingsId)
    .eq("status", "pending")
    .lte("service_date", endDate)
    .order("service_date", { ascending: true })
    .order("service_time", { ascending: true })

  if (error) {
    throwQueryError(
      "load pending reservations",
      error.message,
      {
        settings_id: settingsId,
        end_date: endDate,
        supabase_code: error.code ?? null,
      },
      error,
    )
  }

  return (data ?? []).map(mapReservationRow)
}

export async function loadReservationById(
  client: SupabaseAdminClient,
  settingsId: string,
  reservationId: string,
): Promise<Reservation> {
  const { data, error } = await client
    .from("reservations")
    .select("*")
    .eq("settings_id", settingsId)
    .eq("id", reservationId)
    .single()

  if (error) {
    throwQueryError(
      "load reservation",
      error.message,
      {
        settings_id: settingsId,
        reservation_id: reservationId,
        supabase_code: error.code ?? null,
      },
      error,
    )
  }

  return mapReservationRow(data)
}

export async function loadReservationAssignments(
  client: SupabaseAdminClient,
  settingsId: string,
  reservationIds: string[],
): Promise<ReservationTableAssignment[]> {
  if (reservationIds.length === 0) {
    return []
  }

  const { data, error } = await client
    .from("reservation_table_assignments")
    .select("*")
    .eq("settings_id", settingsId)
    .in("reservation_id", reservationIds)

  if (error) {
    throwQueryError(
      "load reservation assignments",
      error.message,
      {
        settings_id: settingsId,
        reservation_ids: reservationIds,
        supabase_code: error.code ?? null,
      },
      error,
    )
  }

  return (data ?? []).map(mapAssignmentRow)
}

export async function insertReservation(
  client: SupabaseAdminClient,
  payload: ReservationInsert,
): Promise<Reservation> {
  const { data, error } = await client
    .from("reservations")
    .insert(payload)
    .select("*")
    .single()

  if (error) {
    throwQueryError(
      "create reservation",
      error.message,
      {
        settings_id: payload.settings_id,
        service_date: payload.service_date,
        service_time: payload.service_time,
        supabase_code: error.code ?? null,
      },
      error,
    )
  }

  return mapReservationRow(data)
}

export async function insertRestaurantFloor(
  client: SupabaseAdminClient,
  payload: RestaurantFloorInsert,
): Promise<RestaurantFloor> {
  const { data, error } = await client
    .from("restaurant_floors")
    .insert(payload)
    .select("*")
    .single()

  if (error) {
    throwQueryError(
      "create restaurant floor",
      error.message,
      { settings_id: payload.settings_id, name: payload.name, supabase_code: error.code ?? null },
      error,
    )
  }

  return mapFloorRow(data)
}

export async function upsertRestaurantFloors(
  client: SupabaseAdminClient,
  payload: Array<RestaurantFloorInsert & { id?: string }>,
): Promise<RestaurantFloor[]> {
  if (payload.length === 0) {
    return []
  }

  const sanitizedPayload = payload.map(stripUndefinedId)
  const { data, error } = await client
    .from("restaurant_floors")
    .upsert(sanitizedPayload)
    .select("*")

  if (error) {
    throwQueryError(
      "upsert restaurant floors",
      error.message,
      { settings_id: sanitizedPayload[0]?.settings_id ?? null, supabase_code: error.code ?? null },
      error,
    )
  }

  return (data ?? []).map(mapFloorRow)
}

export async function upsertFloorPlanItems(
  client: SupabaseAdminClient,
  payload: Array<FloorPlanItemInsert & { id?: string }>,
): Promise<FloorPlanItem[]> {
  if (payload.length === 0) {
    return []
  }

  const sanitizedPayload = payload.map(stripUndefinedId)
  const { data, error } = await client
    .from("floor_plan_items")
    .upsert(sanitizedPayload)
    .select("*")

  if (error) {
    throwQueryError(
      "upsert floor plan items",
      error.message,
      { settings_id: sanitizedPayload[0]?.settings_id ?? null, supabase_code: error.code ?? null },
      error,
    )
  }

  return (data ?? []).map(mapFloorPlanItemRow)
}

export async function insertReservationAssignments(
  client: SupabaseAdminClient,
  payload: ReservationTableAssignmentInsert[],
): Promise<ReservationTableAssignment[]> {
  if (payload.length === 0) {
    return []
  }

  const { data, error } = await client
    .from("reservation_table_assignments")
    .insert(payload)
    .select("*")

  if (error) {
    throwQueryError(
      "create reservation assignments",
      error.message,
      {
        reservation_id: payload[0]?.reservation_id ?? null,
        settings_id: payload[0]?.settings_id ?? null,
        table_ids: payload.map((assignment) => assignment.table_id),
        supabase_code: error.code ?? null,
      },
      error,
    )
  }

  return (data ?? []).map(mapAssignmentRow)
}

export async function deleteFloorPlanItem(
  client: SupabaseAdminClient,
  params: {
    itemId: string
    settingsId: string
  },
): Promise<void> {
  const { error } = await client
    .from("floor_plan_items")
    .delete()
    .eq("id", params.itemId)
    .eq("settings_id", params.settingsId)

  if (error) {
    throwQueryError(
      "delete floor plan item",
      error.message,
      { item_id: params.itemId, settings_id: params.settingsId, supabase_code: error.code ?? null },
      error,
    )
  }
}

export async function deleteRestaurantFloor(
  client: SupabaseAdminClient,
  params: {
    floorId: string
    settingsId: string
  },
): Promise<void> {
  const { error } = await client
    .from("restaurant_floors")
    .delete()
    .eq("id", params.floorId)
    .eq("settings_id", params.settingsId)

  if (error) {
    throwQueryError(
      "delete restaurant floor",
      error.message,
      { floor_id: params.floorId, settings_id: params.settingsId, supabase_code: error.code ?? null },
      error,
    )
  }
}

export async function cancelReservation(
  client: SupabaseAdminClient,
  params: {
    reservationId: string
    settingsId: string
    cancelledAt?: string
    internalNotes?: string | null
  },
): Promise<Reservation> {
  const { reservationId, settingsId, cancelledAt, internalNotes } = params
  const { data, error } = await client
    .from("reservations")
    .update({
      status: "cancelled",
      cancelled_at: cancelledAt ?? new Date().toISOString(),
      internal_notes: internalNotes ?? null,
    })
    .eq("id", reservationId)
    .eq("settings_id", settingsId)
    .select("*")
    .single()

  if (error) {
    throwQueryError(
      "cancel reservation",
      error.message,
      {
        reservation_id: reservationId,
        settings_id: settingsId,
        supabase_code: error.code ?? null,
      },
      error,
    )
  }

  return mapReservationRow(data)
}

export async function updateReservationRecord(
  client: SupabaseAdminClient,
  params: {
    reservationId: string
    settingsId: string
    status?: Reservation["status"]
    internalNotes?: string | null
  },
): Promise<Reservation> {
  const updates: Record<string, unknown> = {}

  if (params.status !== undefined) {
    updates.status = params.status
    updates.cancelled_at =
      params.status === "cancelled" ? new Date().toISOString() : null
  }

  if (params.internalNotes !== undefined) {
    updates.internal_notes = params.internalNotes
  }

  const { data, error } = await client
    .from("reservations")
    .update(updates)
    .eq("id", params.reservationId)
    .eq("settings_id", params.settingsId)
    .select("*")
    .single()

  if (error) {
    throwQueryError(
      "update reservation",
      error.message,
      {
        reservation_id: params.reservationId,
        settings_id: params.settingsId,
        supabase_code: error.code ?? null,
      },
      error,
    )
  }

  return mapReservationRow(data)
}

export async function replaceReservationAssignments(
  client: SupabaseAdminClient,
  params: {
    settingsId: string
    reservationId: string
    assignments: ReservationTableAssignmentInsert[]
  },
): Promise<ReservationTableAssignment[]> {
  const { error: deleteError } = await client
    .from("reservation_table_assignments")
    .delete()
    .eq("settings_id", params.settingsId)
    .eq("reservation_id", params.reservationId)

  if (deleteError) {
    throwQueryError(
      "replace reservation assignments",
      deleteError.message,
      {
        reservation_id: params.reservationId,
        settings_id: params.settingsId,
        supabase_code: deleteError.code ?? null,
      },
      deleteError,
    )
  }

  if (params.assignments.length === 0) {
    return []
  }

  return insertReservationAssignments(client, params.assignments)
}

export async function createTableAvailabilityOverride(
  client: SupabaseAdminClient,
  payload: TableAvailabilityOverrideInsert,
): Promise<TableAvailabilityOverride> {
  const { data, error } = await client
    .from("table_availability_overrides")
    .insert(payload)
    .select("*")
    .single()

  if (error) {
    throwQueryError(
      "create table availability override",
      error.message,
      {
        settings_id: payload.settings_id,
        table_id: payload.table_id,
        service_date: payload.service_date,
        supabase_code: error.code ?? null,
      },
      error,
    )
  }

  return mapTableAvailabilityOverrideRow(data)
}

export async function deleteTableAvailabilityOverride(
  client: SupabaseAdminClient,
  params: {
    overrideId: string
    settingsId: string
  },
): Promise<void> {
  const { error } = await client
    .from("table_availability_overrides")
    .delete()
    .eq("id", params.overrideId)
    .eq("settings_id", params.settingsId)

  if (error) {
    throwQueryError(
      "delete table availability override",
      error.message,
      {
        override_id: params.overrideId,
        settings_id: params.settingsId,
        supabase_code: error.code ?? null,
      },
      error,
    )
  }
}

export async function detachAssignmentsForDeletedTable(
  client: SupabaseAdminClient,
  params: {
    settingsId: string
    tableId: string
    tableName: string
  },
): Promise<void> {
  const { error } = await client
    .from("reservation_table_assignments")
    .update({
      table_id: null,
      table_name_snapshot: params.tableName,
    })
    .eq("settings_id", params.settingsId)
    .eq("table_id", params.tableId)

  if (error) {
    throwQueryError(
      "detach table assignments",
      error.message,
      {
        settings_id: params.settingsId,
        table_id: params.tableId,
        supabase_code: error.code ?? null,
      },
      error,
    )
  }
}
