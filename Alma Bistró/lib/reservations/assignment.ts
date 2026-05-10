import type {
  FloorPlanItem,
  RestaurantFloor,
  Reservation,
  ReservationStatus,
  ReservationTableAssignment,
  RestaurantTable,
  TimeString,
} from "@/lib/types/reservations"
import { isConnectedByAdjacency } from "@/lib/reservations/layout"
import { parseTimeToMinutes } from "@/lib/reservations/time"

const DEFAULT_ACTIVE_STATUSES: ReservationStatus[] = ["pending", "confirmed"]

export interface ReservationIntervalInput {
  reservation: Pick<
    Reservation,
    "service_time" | "quoted_duration_minutes"
  >
  defaultDurationMinutes: number
}

export interface ReservationOverlapInput extends ReservationIntervalInput {
  slotTime: TimeString
  slotDurationMinutes: number
}

export interface FindBestTableAssignmentInput {
  tables: RestaurantTable[]
  partySize: number
  maxTablesPerAssignment?: number
  isTableCombinationAllowed?: TableCombinationPredicate
}

export interface TableAssignmentResult {
  tableIds: string[]
  tables: RestaurantTable[]
  totalSeatsMin: number
  totalSeatsMax: number
  waste: number
  usesCombination: boolean
}

export type TableCombinationPredicate = (
  tables: RestaurantTable[],
) => boolean

function getTableSortValue(table: RestaurantTable) {
  return table.sort_order
}

function compareTables(a: RestaurantTable, b: RestaurantTable) {
  return (
    getTableSortValue(a) - getTableSortValue(b) ||
    a.seats_max - b.seats_max ||
    a.seats_min - b.seats_min ||
    a.name.localeCompare(b.name) ||
    a.id.localeCompare(b.id)
  )
}

function isReservationActive(
  status: ReservationStatus,
  activeStatuses: ReservationStatus[],
) {
  return activeStatuses.includes(status)
}

function getDurationMinutes(
  reservation: Pick<Reservation, "quoted_duration_minutes">,
  defaultDurationMinutes: number,
) {
  return reservation.quoted_duration_minutes ?? defaultDurationMinutes
}

export function getReservationIntervalMinutes({
  reservation,
  defaultDurationMinutes,
}: ReservationIntervalInput) {
  const startMinutes = parseTimeToMinutes(reservation.service_time)
  const durationMinutes = getDurationMinutes(reservation, defaultDurationMinutes)

  return {
    startMinutes,
    endMinutes: startMinutes + durationMinutes,
    durationMinutes,
  }
}

export function reservationOverlapsSlot({
  reservation,
  slotTime,
  slotDurationMinutes,
  defaultDurationMinutes,
}: ReservationOverlapInput) {
  const slotStartMinutes = parseTimeToMinutes(slotTime)
  const slotEndMinutes = slotStartMinutes + slotDurationMinutes
  const interval = getReservationIntervalMinutes({
    reservation,
    defaultDurationMinutes,
  })

  return interval.startMinutes < slotEndMinutes && interval.endMinutes > slotStartMinutes
}

export function isTableEligibleForParty(
  table: RestaurantTable,
  partySize: number,
) {
  return partySize >= table.seats_min && partySize <= table.seats_max
}

function buildAssignmentResult(tables: RestaurantTable[]): TableAssignmentResult {
  const sortedTables = [...tables].sort(compareTables)
  const totalSeatsMin = sortedTables.reduce((sum, table) => sum + table.seats_min, 0)
  const totalSeatsMax = sortedTables.reduce((sum, table) => sum + table.seats_max, 0)

  return {
    tableIds: sortedTables.map((table) => table.id),
    tables: sortedTables,
    totalSeatsMin,
    totalSeatsMax,
    waste: 0,
    usesCombination: sortedTables.length > 1,
  }
}

function finalizeAssignmentResult(
  tables: RestaurantTable[],
  partySize: number,
): TableAssignmentResult {
  const result = buildAssignmentResult(tables)

  return {
    ...result,
    waste: result.totalSeatsMax - partySize,
  }
}

function isCombinationCompatible(
  tables: RestaurantTable[],
  partySize: number,
) {
  const totalSeatsMin = tables.reduce((sum, table) => sum + table.seats_min, 0)
  const totalSeatsMax = tables.reduce((sum, table) => sum + table.seats_max, 0)

  return partySize >= totalSeatsMin && partySize <= totalSeatsMax
}

function compareAssignments(
  a: TableAssignmentResult,
  b: TableAssignmentResult,
) {
  return (
    a.tables.length - b.tables.length ||
    a.waste - b.waste ||
    a.tables.reduce((sum, table) => sum + table.sort_order, 0) -
      b.tables.reduce((sum, table) => sum + table.sort_order, 0) ||
    a.tableIds.join("|").localeCompare(b.tableIds.join("|"))
  )
}

export function isTableCombinationAllowedByCombinableGroup(
  tables: RestaurantTable[],
) {
  if (tables.length < 2) {
    return true
  }

  const combinableGroup = tables[0]?.combinable_group

  if (!combinableGroup) {
    return false
  }

  return tables.every((table) => table.combinable_group === combinableGroup)
}

export function buildAdjacentCombinationPredicate(params: {
  itemsByTableId: Map<string, FloorPlanItem>
  floorsById: Map<string, RestaurantFloor>
  threshold?: number
}): TableCombinationPredicate {
  const threshold = params.threshold ?? 32

  return (tables) => {
    if (tables.length < 2) {
      return true
    }

    const items: FloorPlanItem[] = []

    for (const table of tables) {
      const item = params.itemsByTableId.get(table.id)

      if (!item || !params.floorsById.has(item.floor_id)) {
        return false
      }

      items.push(item)
    }

    const floorId = items[0]?.floor_id

    if (!floorId || items.some((item) => item.floor_id !== floorId)) {
      return false
    }

    for (let index = 0; index < tables.length; index += 1) {
      const currentGroup = tables[index]?.combinable_group

      if (!currentGroup) {
        continue
      }

      for (let nextIndex = index + 1; nextIndex < tables.length; nextIndex += 1) {
        const nextGroup = tables[nextIndex]?.combinable_group

        if (nextGroup && nextGroup !== currentGroup) {
          return false
        }
      }
    }

    return isConnectedByAdjacency(items, threshold)
  }
}

export function findBestTableAssignment({
  tables,
  partySize,
  maxTablesPerAssignment,
  isTableCombinationAllowed,
}: FindBestTableAssignmentInput): TableAssignmentResult | null {
  if (!Number.isInteger(partySize) || partySize <= 0) {
    return null
  }

  const activeTables = tables.filter((table) => table.is_active).sort(compareTables)
  const effectiveMaxTablesPerAssignment = maxTablesPerAssignment ?? activeTables.length
  const singleTableMatch = activeTables
    .filter((table) => isTableEligibleForParty(table, partySize))
    .map((table) => finalizeAssignmentResult([table], partySize))
    .sort(compareAssignments)[0]

  if (singleTableMatch) {
    return singleTableMatch
  }

  if (effectiveMaxTablesPerAssignment < 2 || activeTables.length < 2) {
    return null
  }

  const suffixCapacity = new Array<number>(activeTables.length).fill(0)

  for (let index = activeTables.length - 1; index >= 0; index -= 1) {
    suffixCapacity[index] =
      activeTables[index].seats_max + (suffixCapacity[index + 1] ?? 0)
  }

  let bestMatch: TableAssignmentResult | null = null

  const search = (
    index: number,
    selected: RestaurantTable[],
    selectedSeatsMax: number,
  ) => {
    if (
      selected.length >= 2 &&
      isCombinationCompatible(selected, partySize) &&
      (!isTableCombinationAllowed || isTableCombinationAllowed(selected))
    ) {
      const candidate = finalizeAssignmentResult(selected, partySize)

      if (!bestMatch || compareAssignments(candidate, bestMatch) < 0) {
        bestMatch = candidate
      }
    }

    if (index >= activeTables.length || selected.length >= effectiveMaxTablesPerAssignment) {
      return
    }

    if (selectedSeatsMax + (suffixCapacity[index] ?? 0) < partySize) {
      return
    }

    if (bestMatch && selectedSeatsMax > partySize && selectedSeatsMax - partySize >= bestMatch.waste) {
      return
    }

    for (let currentIndex = index; currentIndex < activeTables.length; currentIndex += 1) {
      const nextTable = activeTables[currentIndex]
      const nextSelected = [...selected, nextTable]
      const nextSeatsMax = selectedSeatsMax + nextTable.seats_max

      if (bestMatch && nextSeatsMax >= partySize && nextSeatsMax - partySize > bestMatch.waste) {
        continue
      }

      search(currentIndex + 1, nextSelected, nextSeatsMax)
    }
  }

  search(0, [], 0)

  return bestMatch
}

export interface ResolveOccupiedTablesInput {
  tables: RestaurantTable[]
  reservations: Reservation[]
  assignments: ReservationTableAssignment[]
  slotTime: TimeString
  slotDurationMinutes: number
  defaultDurationMinutes: number
  activeStatuses?: ReservationStatus[]
  excludeReservationId?: string
  maxTablesPerAssignment?: number
  isTableCombinationAllowed?: TableCombinationPredicate
}

export interface OccupiedTablesResult {
  occupiedTableIds: Set<string>
  overlappingReservations: Reservation[]
  inferredAssignments: Map<string, TableAssignmentResult>
  unresolvedReservationIds: string[]
}

export function resolveOccupiedTables({
  tables,
  reservations,
  assignments,
  slotTime,
  slotDurationMinutes,
  defaultDurationMinutes,
  activeStatuses = DEFAULT_ACTIVE_STATUSES,
  excludeReservationId,
  maxTablesPerAssignment,
  isTableCombinationAllowed,
}: ResolveOccupiedTablesInput): OccupiedTablesResult {
  const activeTableIds = new Set(
    tables.filter((table) => table.is_active).map((table) => table.id),
  )
  const assignmentMap = new Map<string, ReservationTableAssignment[]>()

  for (const assignment of assignments) {
    const reservationAssignments = assignmentMap.get(assignment.reservation_id) ?? []
    reservationAssignments.push(assignment)
    assignmentMap.set(assignment.reservation_id, reservationAssignments)
  }

  const occupiedTableIds = new Set<string>()
  const inferredAssignments = new Map<string, TableAssignmentResult>()
  const unresolvedReservationIds: string[] = []

  const overlappingReservations = reservations
    .filter((reservation) => reservation.id !== excludeReservationId)
    .filter((reservation) => isReservationActive(reservation.status, activeStatuses))
    .filter((reservation) =>
      reservationOverlapsSlot({
        reservation,
        slotTime,
        slotDurationMinutes,
        defaultDurationMinutes,
      }),
    )
    .sort((a, b) => {
      const startDiff =
        parseTimeToMinutes(a.service_time) - parseTimeToMinutes(b.service_time)

      return startDiff || b.party_size - a.party_size || a.id.localeCompare(b.id)
    })

  for (const reservation of overlappingReservations) {
    const existingAssignments = assignmentMap.get(reservation.id) ?? []

    if (existingAssignments.length > 0) {
      const assignedTableIds = existingAssignments
        .map((assignment) => assignment.table_id)
        .filter((tableId): tableId is string => Boolean(tableId))
      const uniqueAssignedTableIds = new Set(assignedTableIds)
      const assignedTables = assignedTableIds.map((tableId) =>
        tables.find((table) => table.id === tableId),
      )
      const hasMissingOrInactiveTable = assignedTableIds.some(
        (tableId) => !activeTableIds.has(tableId),
      )
      const hasDuplicateAssignments = uniqueAssignedTableIds.size !== assignedTableIds.length
      const hasConflictingAssignments = assignedTableIds.some((tableId) =>
        occupiedTableIds.has(tableId),
      )
      const hasUnknownAssignments = assignedTables.some((table) => !table)
      const resolvedAssignedTables = assignedTables.filter(
        (table): table is RestaurantTable => Boolean(table),
      )
      const assignmentCanSeatParty = isCombinationCompatible(
        resolvedAssignedTables,
        reservation.party_size,
      )
      const assignmentViolatesCombinationRule =
        resolvedAssignedTables.length > 1 &&
        isTableCombinationAllowed !== undefined &&
        !isTableCombinationAllowed(resolvedAssignedTables)
      if (
        hasMissingOrInactiveTable ||
        hasDuplicateAssignments ||
        hasConflictingAssignments ||
        hasUnknownAssignments ||
        !assignmentCanSeatParty ||
        assignmentViolatesCombinationRule
      ) {
        unresolvedReservationIds.push(reservation.id)
        continue
      }

      for (const assignment of existingAssignments) {
        if (assignment.table_id) {
          occupiedTableIds.add(assignment.table_id)
        }
      }

      continue
    }

    const freeTables = tables.filter(
      (table) => table.is_active && !occupiedTableIds.has(table.id),
    )
    const inferredAssignment = findBestTableAssignment({
      tables: freeTables,
      partySize: reservation.party_size,
      maxTablesPerAssignment,
      isTableCombinationAllowed,
    })

    if (!inferredAssignment) {
      unresolvedReservationIds.push(reservation.id)
      continue
    }

    inferredAssignments.set(reservation.id, inferredAssignment)

    for (const tableId of inferredAssignment.tableIds) {
      occupiedTableIds.add(tableId)
    }
  }

  return {
    occupiedTableIds,
    overlappingReservations,
    inferredAssignments,
    unresolvedReservationIds,
  }
}
