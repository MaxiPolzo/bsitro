export const CAPACITY_MODES = ["fixed_tables", "seat_pool"] as const

export type CapacityMode = (typeof CAPACITY_MODES)[number]

export const TABLE_ASSIGNMENT_MODES = [
  "exact_table",
  "adjacent_combination",
] as const

export type TableAssignmentMode = (typeof TABLE_ASSIGNMENT_MODES)[number]

export const RESERVATION_STATUSES = [
  "pending",
  "confirmed",
  "cancelled",
] as const

export type ReservationStatus = (typeof RESERVATION_STATUSES)[number]

export const DAYS_OF_WEEK = [0, 1, 2, 3, 4, 5, 6] as const

export type DayOfWeek = (typeof DAYS_OF_WEEK)[number]

export type ISODateString = `${number}-${number}-${number}`
export type ISODateTimeString = string
export type TimeString = `${number}:${number}` | `${number}:${number}:${number}`

export interface TimestampedRecord {
  id: string
  created_at: ISODateTimeString
  updated_at: ISODateTimeString
}

export interface RestaurantSettings extends TimestampedRecord {
  slug: string
  restaurant_name: string
  timezone: string
  capacity_mode: CapacityMode
  table_assignment_mode: TableAssignmentMode
  min_party_size: number
  max_party_size: number
  max_online_party_size: number
  max_covers_per_slot: number | null
  slot_interval_minutes: number
  default_reservation_duration_minutes: number
  reservation_grace_period_minutes: number
  booking_window_days: number
  same_day_cutoff_minutes: number
  cancellation_cutoff_hours: number
  confirmation_required: boolean
  notes: string | null
}

export interface AvailabilityRule extends TimestampedRecord {
  settings_id: string
  label: string | null
  day_of_week: DayOfWeek
  is_active: boolean
  start_time: TimeString
  end_time: TimeString
  last_seating_time: TimeString | null
  party_size_min: number | null
  party_size_max: number | null
  capacity_mode: CapacityMode | null
  max_covers_per_slot: number | null
  slot_interval_minutes: number | null
  reservation_duration_minutes: number | null
}

export interface AvailabilityOverride extends TimestampedRecord {
  settings_id: string
  label: string | null
  service_date: ISODateString
  is_closed: boolean
  start_time: TimeString | null
  end_time: TimeString | null
  last_seating_time: TimeString | null
  party_size_min: number | null
  party_size_max: number | null
  capacity_mode: CapacityMode | null
  max_covers_per_slot: number | null
  slot_interval_minutes: number | null
  reservation_duration_minutes: number | null
  notes: string | null
}

export interface RestaurantTable extends TimestampedRecord {
  settings_id: string
  name: string
  location: string | null
  seats_min: number
  seats_max: number
  sort_order: number
  is_active: boolean
  combinable_group: string | null
}

export interface RestaurantFloor extends TimestampedRecord {
  settings_id: string
  name: string
  sort_order: number
  width: number
  height: number
  is_active: boolean
}

export interface FloorPlanItem extends TimestampedRecord {
  settings_id: string
  floor_id: string
  table_id: string | null
  type: "table" | "wall"
  label: string | null
  x: number
  y: number
  width: number
  height: number
  rotation: number
  z_index: number
  metadata: Record<string, unknown>
}

export interface Reservation extends TimestampedRecord {
  settings_id: string
  confirmation_code: string
  status: ReservationStatus
  service_date: ISODateString
  service_time: TimeString
  party_size: number
  guest_name: string
  guest_email: string
  guest_phone: string | null
  special_requests: string | null
  internal_notes: string | null
  source: string
  quoted_duration_minutes: number | null
  hold_expires_at: ISODateTimeString | null
  cancelled_at: ISODateTimeString | null
}

export interface ReservationTableAssignment extends TimestampedRecord {
  settings_id: string
  reservation_id: string
  table_id: string | null
  table_name_snapshot: string | null
  assigned_guest_count: number | null
}

export interface TableAvailabilityOverride extends TimestampedRecord {
  settings_id: string
  table_id: string
  service_date: ISODateString
  start_time: TimeString
  end_time: TimeString
  notes: string | null
}

export interface AdminTableReservationSummary {
  reservation_id: string
  guest_name: string
  party_size: number
  service_date: ISODateString
  service_time: TimeString
  status: ReservationStatus
}

export interface AdminTableOccupancy {
  table_id: string
  occupied: boolean
  reservation_count: number
}

export interface AdminReservationListItem {
  reservation: Reservation
  table_names: string[]
}

export interface AdminReservationSection {
  id: "today" | "upcoming" | "past"
  label: string
  reservations: AdminReservationListItem[]
  read_only: boolean
}

export interface AvailabilityWindow {
  start_time: TimeString
  end_time: TimeString
  last_seating_time: TimeString
  party_size_min: number
  party_size_max: number
  slot_interval_minutes: number
  reservation_duration_minutes: number
  capacity_mode: CapacityMode
  max_covers_per_slot: number | null
}

export interface AvailabilitySlot {
  date: ISODateString
  time: TimeString
  available: boolean
  remaining_capacity: number | null
  remaining_tables: number | null
  reason: string | null
  window_start_time: TimeString | null
  window_end_time: TimeString | null
  reservation_duration_minutes: number | null
  capacity_mode: CapacityMode | null
  max_covers_per_slot: number | null
}

export interface DailyAvailability {
  date: ISODateString
  is_closed: boolean
  window: AvailabilityWindow | null
  windows: AvailabilityWindow[]
  slots: AvailabilitySlot[]
  applied_rule_id: string | null
  applied_override_id: string | null
}

type InsertShape<
  TRecord,
  TOptionalKeys extends keyof TRecord = never,
  TGeneratedKeys extends keyof TRecord = never,
> = Omit<TRecord, TGeneratedKeys | TOptionalKeys> &
  Partial<Pick<TRecord, TOptionalKeys>>

export type RestaurantSettingsInsert = InsertShape<
  RestaurantSettings,
  | "slug"
  | "capacity_mode"
  | "table_assignment_mode"
  | "min_party_size"
  | "max_party_size"
  | "max_online_party_size"
  | "max_covers_per_slot"
  | "slot_interval_minutes"
  | "default_reservation_duration_minutes"
  | "reservation_grace_period_minutes"
  | "booking_window_days"
  | "same_day_cutoff_minutes"
  | "cancellation_cutoff_hours"
  | "confirmation_required"
  | "notes",
  "id" | "created_at" | "updated_at"
>

export type AvailabilityRuleInsert = InsertShape<
  AvailabilityRule,
  | "label"
  | "is_active"
  | "last_seating_time"
  | "party_size_min"
  | "party_size_max"
  | "capacity_mode"
  | "max_covers_per_slot"
  | "slot_interval_minutes"
  | "reservation_duration_minutes",
  "id" | "created_at" | "updated_at"
>

type AvailabilityOverrideInsertBase = InsertShape<
  AvailabilityOverride,
  | "label"
  | "party_size_min"
  | "party_size_max"
  | "capacity_mode"
  | "max_covers_per_slot"
  | "slot_interval_minutes"
  | "reservation_duration_minutes"
  | "notes",
  "id" | "created_at" | "updated_at" | "is_closed" | "start_time" | "end_time" | "last_seating_time"
>

export type AvailabilityOverrideInsert =
  | (AvailabilityOverrideInsertBase & {
      is_closed: true
      start_time?: null
      end_time?: null
      last_seating_time?: null
    })
  | (AvailabilityOverrideInsertBase & {
      is_closed?: false
      start_time: TimeString
      end_time: TimeString
      last_seating_time?: TimeString | null
    })

export type RestaurantTableInsert = InsertShape<
  RestaurantTable,
  "location" | "sort_order" | "is_active" | "combinable_group",
  "id" | "created_at" | "updated_at"
>

export type RestaurantFloorInsert = InsertShape<
  RestaurantFloor,
  "sort_order" | "width" | "height" | "is_active",
  "id" | "created_at" | "updated_at"
>

export type FloorPlanItemInsert = InsertShape<
  FloorPlanItem,
  "table_id" | "label" | "rotation" | "z_index" | "metadata",
  "id" | "created_at" | "updated_at"
>

export type ReservationInsert = InsertShape<
  Reservation,
  | "confirmation_code"
  | "status"
  | "guest_phone"
  | "special_requests"
  | "internal_notes"
  | "source"
  | "quoted_duration_minutes"
  | "hold_expires_at"
  | "cancelled_at",
  "id" | "created_at" | "updated_at"
>

export type ReservationTableAssignmentInsert = InsertShape<
  ReservationTableAssignment,
  "assigned_guest_count" | "table_id" | "table_name_snapshot",
  "id" | "created_at" | "updated_at"
>

export type TableAvailabilityOverrideInsert = InsertShape<
  TableAvailabilityOverride,
  "notes",
  "id" | "created_at" | "updated_at"
>
