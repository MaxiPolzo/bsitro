"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { CalendarDays, Search } from "lucide-react"

import {
  getReservationIntervalMinutes,
} from "@/lib/reservations/assignment"
import { getAdjacentTableIds } from "@/lib/reservations/layout"
import { buildSlotTimes, deriveLastSeatingTime, formatMinutesToTime, parseTimeToMinutes } from "@/lib/reservations/time"
import { cn } from "@/lib/utils"
import type {
  AdminTableReservationSummary,
  FloorPlanItem,
  Reservation,
  ReservationTableAssignment,
  RestaurantFloor,
  RestaurantSettings,
  RestaurantTable,
  TableAvailabilityOverride,
  TimeString,
} from "@/lib/types/reservations"
import type { WeeklyHoursDayForm } from "@/components/restaurant/admin/weekly-hours-editor"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { LayoutToolbar } from "@/components/restaurant/admin/layout-toolbar"
import { TableDetailPanel } from "@/components/restaurant/admin/table-detail-panel"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

interface EditableFloor extends Omit<RestaurantFloor, "id" | "created_at" | "updated_at"> {
  id?: string
  client_id: string
}

interface EditableItem extends Omit<FloorPlanItem, "id" | "created_at" | "updated_at"> {
  id?: string
  client_id: string
}

interface LayoutSaveFloor {
  id?: string
  settings_id: string
  name: string
  sort_order: number
  width: number
  height: number
  is_active: boolean
}

interface LayoutSaveItem {
  id?: string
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

interface FloorPlannerProps {
  settings: RestaurantSettings
  rules: WeeklyHoursDayForm[]
  tables: RestaurantTable[]
  floors: RestaurantFloor[]
  items: FloorPlanItem[]
  tableAvailabilityOverrides: TableAvailabilityOverride[]
  reservations: Reservation[]
  assignments: ReservationTableAssignment[]
  selectedDate: string
  isSaving: boolean
  onSelectedDateChange: (date: string) => void
  onSaveLayout: (
    payload: {
      floors: LayoutSaveFloor[]
      items: LayoutSaveItem[]
    },
    options?: { silent?: boolean },
  ) => Promise<{ floors: RestaurantFloor[]; items: FloorPlanItem[] }>
  onCreateTable: (payload: {
    name: string
    location: string | null
    seats_min: number
    seats_max: number
    sort_order: number
    is_active: boolean
    combinable_group: string | null
  }) => Promise<RestaurantTable>
  onSaveTable: (table: RestaurantTable) => Promise<void>
  onDeleteTable: (id: string) => Promise<void>
  onDeleteLayoutItem: (itemId: string) => Promise<void>
  onDeleteFloor: (floorId: string) => Promise<void>
  onSaveSettings: (nextSettings: RestaurantSettings) => Promise<void>
  onToggleTableAvailability: (payload: {
    tableId: string
    serviceDate: string
    startTime: string
    endTime: string
    blocked: boolean
  }) => Promise<void>
}

type InteractionMode = "move" | "resize-left" | "resize-right" | "rotate"
type LayoutSaveResponse = Awaited<ReturnType<FloorPlannerProps["onSaveLayout"]>>

interface InteractionState {
  itemId: string
  mode: InteractionMode
  pointerId: number
  target: HTMLElement | null
  originClientX: number
  originClientY: number
  latestClientX: number
  latestClientY: number
  originX: number
  originY: number
  originWidth: number
  originHeight: number
  originCenterX: number
  originCenterY: number
  centerX: number
  centerY: number
}

const MIN_WALL_WIDTH = 90
const MIN_FLOOR_WIDTH = 960
const MIN_FLOOR_HEIGHT = 720
const MAX_FLOOR_WIDTH = 4200
const MAX_FLOOR_HEIGHT = 3200
const FLOOR_STAGE_PADDING = 72
const FLOOR_WIDTH_STEP = 160
const FLOOR_HEIGHT_STEP = 120

function toEditableFloor(floor: RestaurantFloor): EditableFloor {
  return {
    id: floor.id,
    client_id: floor.id,
    settings_id: floor.settings_id,
    name: floor.name,
    sort_order: floor.sort_order,
    width: floor.width,
    height: floor.height,
    is_active: floor.is_active,
  }
}

function toEditableItem(item: FloorPlanItem): EditableItem {
  return {
    id: item.id,
    client_id: item.id,
    settings_id: item.settings_id,
    floor_id: item.floor_id,
    table_id: item.table_id,
    type: item.type,
    label: item.label,
    x: item.x,
    y: item.y,
    width: item.width,
    height: item.height,
    rotation: item.rotation,
    z_index: item.z_index,
    metadata: item.metadata,
  }
}

function createClientId(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}-${Date.now()}`
}

function toFloorPlanItemRecord(item: EditableItem): FloorPlanItem {
  return {
    id: item.id ?? item.client_id,
    settings_id: item.settings_id,
    floor_id: item.floor_id,
    table_id: item.table_id,
    type: item.type,
    label: item.label,
    x: item.x,
    y: item.y,
    width: item.width,
    height: item.height,
    rotation: item.rotation,
    z_index: item.z_index,
    metadata: item.metadata,
    created_at: "",
    updated_at: "",
  }
}

function toRestaurantFloorRecord(floor: EditableFloor): RestaurantFloor {
  return {
    id: floor.id ?? floor.client_id,
    settings_id: floor.settings_id,
    name: floor.name,
    sort_order: floor.sort_order,
    width: floor.width,
    height: floor.height,
    is_active: floor.is_active,
    created_at: "",
    updated_at: "",
  }
}

function clampNumber(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

function normalizeDisplayText(value: string | null | undefined) {
  if (!value) {
    return ""
  }

  return value
    .replace(/Sal(?:ï¿½|Ã¯Â¿Â½)n/g, "Sal\u00f3n")
    .replace(/Operaci(?:Ã³|ÃƒÂ³)n/g, "Operaci\u00f3n")
    .replace(/Duraci(?:Ã³|ÃƒÂ³)n/g, "Duraci\u00f3n")
    .replace(/d(?:Ã­a|ÃƒÂ­a)/g, "d\u00eda")
    .replace(/(?:Â·|Ã‚Â·)/g, "\u00b7")
}

function getCanvasScaleLabel(value: number, min: number, step: number) {
  const level = Math.max(0, Math.round((value - min) / step))

  if (level === 0) {
    return "Compacto"
  }

  if (level === 1) {
    return "Base"
  }

  if (level === 2) {
    return "Amplio"
  }

  if (level === 3) {
    return "Grande"
  }

  if (level === 4) {
    return "XL"
  }

  return `XL+${level - 4}`
}

function getItemTransform(item: Pick<EditableItem, "x" | "y" | "rotation">) {
  return `translate3d(${item.x}px, ${item.y}px, 0) rotate(${item.rotation}deg)`
}

function getRotatedFootprint(item: Pick<EditableItem, "width" | "height" | "rotation">) {
  const radians = (item.rotation * Math.PI) / 180
  const cos = Math.abs(Math.cos(radians))
  const sin = Math.abs(Math.sin(radians))

  return {
    width: item.width * cos + item.height * sin,
    height: item.width * sin + item.height * cos,
  }
}

function getPositionBounds(item: Pick<EditableItem, "width" | "height" | "rotation">, floor: Pick<EditableFloor, "width" | "height">) {
  const footprint = getRotatedFootprint(item)
  const minX = FLOOR_STAGE_PADDING + (footprint.width - item.width) / 2
  const maxX = floor.width - FLOOR_STAGE_PADDING - (footprint.width + item.width) / 2
  const minY = FLOOR_STAGE_PADDING + (footprint.height - item.height) / 2
  const maxY = floor.height - FLOOR_STAGE_PADDING - (footprint.height + item.height) / 2

  return {
    minX,
    maxX: Math.max(maxX, minX),
    minY,
    maxY: Math.max(maxY, minY),
  }
}

function getMaxWallWidthForFloor(
  height: number,
  rotation: number,
  floor: Pick<EditableFloor, "width" | "height">,
) {
  let low = MIN_WALL_WIDTH
  let high = Math.max(
    MIN_WALL_WIDTH,
    Math.max(floor.width - FLOOR_STAGE_PADDING * 2, floor.height - FLOOR_STAGE_PADDING * 2) * 2,
  )

  for (let index = 0; index < 24; index += 1) {
    const mid = (low + high) / 2
    const footprint = getRotatedFootprint({ width: mid, height, rotation })

    if (
      footprint.width <= floor.width - FLOOR_STAGE_PADDING * 2 &&
      footprint.height <= floor.height - FLOOR_STAGE_PADDING * 2
    ) {
      low = mid
    } else {
      high = mid
    }
  }

  return Math.max(MIN_WALL_WIDTH, Math.floor(low))
}

function fitItemToFloor(item: EditableItem, floor: Pick<EditableFloor, "width" | "height">) {
  const nextItem = { ...item }

  if (nextItem.type === "wall") {
    nextItem.width = clampNumber(
      nextItem.width,
      MIN_WALL_WIDTH,
      getMaxWallWidthForFloor(nextItem.height, nextItem.rotation, floor),
    )
  }

  const bounds = getPositionBounds(nextItem, floor)
  nextItem.x = clampNumber(nextItem.x, bounds.minX, bounds.maxX)
  nextItem.y = clampNumber(nextItem.y, bounds.minY, bounds.maxY)

  return nextItem
}

function releasePointerCapture(interaction: InteractionState | null) {
  if (!interaction?.target) {
    return
  }

  if (interaction.target.hasPointerCapture(interaction.pointerId)) {
    interaction.target.releasePointerCapture(interaction.pointerId)
  }
}

function getNextTableName(tables: RestaurantTable[]) {
  const usedNumbers = new Set(
    tables
      .map((table) => {
        const match = /^Mesa\s+(\d+)$/i.exec(table.name.trim())
        return match ? Number(match[1]) : null
      })
      .filter((value): value is number => value !== null),
  )

  let nextNumber = 1
  while (usedNumbers.has(nextNumber)) {
    nextNumber += 1
  }

  return `Mesa ${nextNumber}`
}

function buildTableReservationSummaries(params: {
  reservations: Reservation[]
  assignments: ReservationTableAssignment[]
  tableId: string
  selectedTime: string
  durationMinutes: number
}): AdminTableReservationSummary[] {
  const reservationIds = new Set(
    params.assignments
      .filter((assignment) => assignment.table_id === params.tableId)
      .map((assignment) => assignment.reservation_id),
  )

  return params.reservations
    .filter((reservation) => reservationIds.has(reservation.id))
    .filter((reservation) =>
      reservationOccupiesMoment({
        reservation,
        selectedTime: params.selectedTime as Reservation["service_time"],
        defaultDurationMinutes: params.durationMinutes,
      }),
    )
    .map((reservation) => ({
      reservation_id: reservation.id,
      guest_name: reservation.guest_name,
      party_size: reservation.party_size,
      service_date: reservation.service_date,
      service_time: reservation.service_time,
      status: reservation.status,
    }))
}

function getSlotsForSelectedDate(
  rules: WeeklyHoursDayForm[],
  selectedDate: string,
  slotIntervalMinutes: number,
) {
  const dayOfWeek = new Date(`${selectedDate}T00:00:00`).getDay()
  const day = rules.find((entry) => entry.day_of_week === dayOfWeek)

  if (!day?.is_open) {
    return []
  }

  return day.segments
    .flatMap((segment) => {
      return buildSlotTimes({
        startTime: segment.start_time as `${number}:${number}`,
        endTime: segment.end_time as `${number}:${number}`,
        lastSeatingTime: deriveLastSeatingTime({
          startTime: segment.start_time as `${number}:${number}`,
          endTime: segment.end_time as `${number}:${number}`,
          minutesBeforeEnd: 60,
          slotIntervalMinutes,
        }),
        slotIntervalMinutes,
      })
    })
    .filter((time, index, collection) => collection.indexOf(time) === index)
    .sort()
}

function getCurrentDatePartsInTimeZone(timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
  const parts = formatter.formatToParts(new Date())
  const record = Object.fromEntries(parts.map((part) => [part.type, part.value]))

  return {
    date: `${record.year}-${record.month}-${record.day}`,
    minutes: Number(record.hour) * 60 + Number(record.minute),
  }
}

function reservationOccupiesMoment(params: {
  reservation: Pick<Reservation, "service_time" | "quoted_duration_minutes">
  selectedTime: TimeString
  defaultDurationMinutes: number
}) {
  const selectedMinutes = parseTimeToMinutes(params.selectedTime)
  const interval = getReservationIntervalMinutes({
    reservation: params.reservation,
    defaultDurationMinutes: params.defaultDurationMinutes,
  })

  return interval.startMinutes <= selectedMinutes && interval.endMinutes > selectedMinutes
}

function tableOverrideCoversMoment(params: {
  override: TableAvailabilityOverride
  serviceDate: string
  selectedTime: TimeString
}) {
  if (params.override.service_date !== params.serviceDate) {
    return false
  }

  const selectedMinutes = parseTimeToMinutes(params.selectedTime)
  const blockStart = parseTimeToMinutes(params.override.start_time)
  const blockEnd = parseTimeToMinutes(params.override.end_time)

  return blockStart <= selectedMinutes && blockEnd > selectedMinutes
}

export function FloorPlanner({
  settings,
  rules,
  tables,
  floors,
  items,
  tableAvailabilityOverrides,
  reservations,
  assignments,
  selectedDate,
  isSaving,
  onSelectedDateChange,
  onSaveLayout,
  onCreateTable,
  onSaveTable,
  onDeleteTable,
  onDeleteLayoutItem,
  onDeleteFloor,
  onSaveSettings,
  onToggleTableAvailability,
}: FloorPlannerProps) {
  const [localFloors, setLocalFloors] = useState<EditableFloor[]>(() => floors.map(toEditableFloor))
  const [localItems, setLocalItems] = useState<EditableItem[]>(() => items.map(toEditableItem))
  const [localTables, setLocalTables] = useState<RestaurantTable[]>(tables)
  const [selectedFloorId, setSelectedFloorId] = useState(floors[0]?.id ?? "")
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null)
  const [selectedTime, setSelectedTime] = useState("")
  const [isEditing, setIsEditing] = useState(false)
  const [isZoneEditorOpen, setIsZoneEditorOpen] = useState(false)
  const [zoneDraft, setZoneDraft] = useState({ name: "", width: "", height: "" })
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 })

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const wallOutlineRef = useRef<HTMLDivElement | null>(null)
  const itemRefs = useRef(new Map<string, HTMLButtonElement>())
  const localFloorsRef = useRef(localFloors)
  const localItemsRef = useRef(localItems)
  const selectedFloorIdRef = useRef(selectedFloorId)
  const interactionRef = useRef<InteractionState | null>(null)
  const previewItemRef = useRef<EditableItem | null>(null)
  const frameRef = useRef<number | null>(null)
  const saveQueueRef = useRef<Promise<LayoutSaveResponse | undefined>>(Promise.resolve(undefined))

  useEffect(() => {
    const nextFloors = floors.map(toEditableFloor)
    const nextItems = items.map(toEditableItem)

    localFloorsRef.current = nextFloors
    localItemsRef.current = nextItems
    setLocalFloors(nextFloors)
    setLocalItems(nextItems)
    setLocalTables(tables)

    const nextSelectedFloorId =
      nextFloors.find((floor) => floor.id === selectedFloorIdRef.current)?.id ??
      nextFloors[0]?.id ??
      ""

    selectedFloorIdRef.current = nextSelectedFloorId
    setSelectedFloorId(nextSelectedFloorId)
  }, [floors, items, tables])

  useEffect(() => {
    selectedFloorIdRef.current = selectedFloorId
  }, [selectedFloorId])

  useEffect(() => {
    const floor =
      localFloors.find((entry) => entry.id === selectedFloorId) ??
      localFloors[0] ??
      null

    if (!floor) {
      return
    }

    setZoneDraft({
      name: normalizeDisplayText(floor.name),
      width: String(Math.round(floor.width)),
      height: String(Math.round(floor.height)),
    })
  }, [localFloors, selectedFloorId])

  useEffect(() => {
    const node = viewportRef.current

    if (!node) {
      return
    }

    const observer = new ResizeObserver(([entry]) => {
      setViewportSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      })
    })

    observer.observe(node)

    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
      }

      stopInteractionListeners()
    }
  }, [])

  const durationMinutes = settings.default_reservation_duration_minutes
  const nowParts = useMemo(
    () => getCurrentDatePartsInTimeZone(settings.timezone),
    [settings.timezone],
  )
  const slotOptions = useMemo(
    () =>
      getSlotsForSelectedDate(rules, selectedDate, settings.slot_interval_minutes).filter((slot) => {
        if (selectedDate !== nowParts.date) {
          return true
        }

        return parseTimeToMinutes(slot as `${number}:${number}`) >= nowParts.minutes
      }),
    [durationMinutes, nowParts.date, nowParts.minutes, rules, selectedDate, settings.slot_interval_minutes],
  )

  useEffect(() => {
    if (selectedDate < nowParts.date) {
      onSelectedDateChange(nowParts.date)
    }
  }, [nowParts.date, onSelectedDateChange, selectedDate])

  useEffect(() => {
    if (slotOptions.length === 0) {
      setSelectedTime("")
      return
    }

    setSelectedTime((current) =>
      slotOptions.includes(current as (typeof slotOptions)[number]) ? current : slotOptions[0],
    )
  }, [slotOptions])

  const selectedFloor =
    localFloors.find((floor) => floor.id === selectedFloorId) ?? localFloors[0] ?? null

  const viewportHeight = useMemo(() => {
    if (!selectedFloor) {
      return 720
    }

    const aspectRatioHeight =
      viewportSize.width > 0
        ? viewportSize.width * (selectedFloor.height / selectedFloor.width)
        : selectedFloor.height

    return clampNumber(Math.round(aspectRatioHeight), 560, 860)
  }, [selectedFloor, viewportSize.width])

  const scale = useMemo(() => {
    if (!selectedFloor || viewportSize.width === 0) {
      return 1
    }

    const safeMargin = 40
    return Math.min(
      Math.max((viewportSize.width - safeMargin * 2) / selectedFloor.width, 0.35),
      Math.max((viewportHeight - safeMargin * 2) / selectedFloor.height, 0.35),
    )
  }, [selectedFloor, viewportHeight, viewportSize.width])

  const visibleItems = useMemo(
    () =>
      localItems
        .filter((item) => item.floor_id === selectedFloor?.id)
        .sort((a, b) => a.z_index - b.z_index),
    [localItems, selectedFloor?.id],
  )

  const floorItemCount = useMemo(
    () => localItems.filter((item) => item.floor_id === selectedFloor?.id).length,
    [localItems, selectedFloor?.id],
  )

  const occupiedTableIds = useMemo(() => {
    if (!selectedTime) {
      return new Set<string>()
    }

    const activeReservationIds = new Set(
      reservations
        .filter((reservation) => reservation.status === "pending" || reservation.status === "confirmed")
        .filter((reservation) =>
          reservationOccupiesMoment({
            reservation,
            selectedTime: selectedTime as Reservation["service_time"],
            defaultDurationMinutes: durationMinutes,
          }),
        )
        .map((reservation) => reservation.id),
    )

    return new Set(
      assignments
        .filter((assignment) => activeReservationIds.has(assignment.reservation_id))
        .map((assignment) => assignment.table_id)
        .filter((tableId): tableId is string => Boolean(tableId)),
    )
  }, [assignments, durationMinutes, reservations, selectedTime])

  const blockedTableIds = useMemo(() => {
    if (!selectedTime) {
      return new Set<string>()
    }

    return new Set(
      tableAvailabilityOverrides
        .filter((override) =>
          tableOverrideCoversMoment({
            override,
            serviceDate: selectedDate,
            selectedTime: selectedTime as TimeString,
          }),
        )
        .map((override) => override.table_id),
    )
  }, [selectedDate, selectedTime, tableAvailabilityOverrides])

  const selectedItem = localItems.find((item) => item.client_id === selectedItemId) ?? null
  const selectedTable = selectedItem?.table_id
    ? localTables.find((table) => table.id === selectedItem.table_id) ?? null
    : null
  const selectedWall = selectedItem?.type === "wall" ? selectedItem : null

  const adjacentTables = useMemo(() => {
    if (!selectedItem || selectedItem.type !== "table" || !selectedItem.table_id) {
      return []
    }

    const adjacentIds = getAdjacentTableIds(
      toFloorPlanItemRecord(selectedItem),
      visibleItems.map(toFloorPlanItemRecord),
    )

    return localTables.filter((table) => adjacentIds.includes(table.id))
  }, [localTables, selectedItem, visibleItems])

  const selectedTableReservations = useMemo(() => {
    if (!selectedTable || !selectedTime) {
      return []
    }

    return buildTableReservationSummaries({
      reservations,
      assignments,
      tableId: selectedTable.id,
      selectedTime,
      durationMinutes,
    })
  }, [assignments, durationMinutes, reservations, selectedTable, selectedTime])

  const totalTables = localTables.length
  const occupiedTables = localTables.filter((table) => occupiedTableIds.has(table.id)).length
  const availableTables = localTables.filter(
    (table) => table.is_active && !occupiedTableIds.has(table.id) && !blockedTableIds.has(table.id),
  ).length
  const selectedTableBlockedInRange = Boolean(selectedTable && blockedTableIds.has(selectedTable.id))

  useEffect(() => {
    visibleItems.forEach((item) => {
      const element = itemRefs.current.get(item.client_id)
      if (!element) {
        return
      }

      element.style.width = `${item.width}px`
      element.style.height = `${item.height}px`
      element.style.transform = getItemTransform(item)
    })
  }, [visibleItems])

  useEffect(() => {
    if (!wallOutlineRef.current || !selectedWall) {
      return
    }

    wallOutlineRef.current.style.width = `${selectedWall.width}px`
    wallOutlineRef.current.style.height = `${selectedWall.height}px`
    wallOutlineRef.current.style.transform = getItemTransform(selectedWall)
  }, [selectedWall])

  function setFloorsState(nextFloors: EditableFloor[]) {
    localFloorsRef.current = nextFloors
    setLocalFloors(nextFloors)
  }

  function setItemsState(nextItems: EditableItem[]) {
    localItemsRef.current = nextItems
    setLocalItems(nextItems)
  }

  function setTablesState(nextTables: RestaurantTable[]) {
    setLocalTables(nextTables)
  }

  function syncItemElement(item: EditableItem) {
    const element = itemRefs.current.get(item.client_id)
    if (!element) {
      return
    }

    element.style.width = `${item.width}px`
    element.style.height = `${item.height}px`
    element.style.transform = getItemTransform(item)
  }

  function syncWallOutline(item: EditableItem | null) {
    if (!wallOutlineRef.current || item?.type !== "wall") {
      return
    }

    wallOutlineRef.current.style.width = `${item.width}px`
    wallOutlineRef.current.style.height = `${item.height}px`
    wallOutlineRef.current.style.transform = getItemTransform(item)
  }

  function applyPreviewItem(nextItem: EditableItem | null) {
    previewItemRef.current = nextItem

    if (!nextItem) {
      return
    }

    syncItemElement(nextItem)

    if (selectedItemId === nextItem.client_id && nextItem.type === "wall") {
      syncWallOutline(nextItem)
    }
  }

  function queueLayoutSave(nextFloors = localFloorsRef.current, nextItems = localItemsRef.current) {
    const payload = {
      floors: nextFloors.map(({ client_id, ...floor }) => floor),
      items: nextItems.map(({ client_id, ...item }) => item),
    }

    saveQueueRef.current = saveQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        const response = await onSaveLayout(payload, { silent: true })
        const refreshedFloors = response.floors.map(toEditableFloor)
        const refreshedItems = response.items.map(toEditableItem)
        setFloorsState(refreshedFloors)
        setItemsState(refreshedItems)
        previewItemRef.current = null

        const nextSelectedFloorId =
          refreshedFloors.find((floor) => floor.id === selectedFloorIdRef.current)?.id ??
          refreshedFloors[0]?.id ??
          ""

        selectedFloorIdRef.current = nextSelectedFloorId
        setSelectedFloorId(nextSelectedFloorId)

        return response
      })

    return saveQueueRef.current
  }

  function updateSelectedTable(patch: Partial<RestaurantTable>) {
    if (!selectedTable) {
      return
    }

    setTablesState(
      localTables.map((table) =>
        table.id === selectedTable.id ? { ...table, ...patch } : table,
      ),
    )
  }

  async function handleSaveSelectedTable() {
    if (!selectedTable) {
      return
    }

    const currentTable = localTables.find((table) => table.id === selectedTable.id)
    if (currentTable) {
      await onSaveTable(currentTable)
    }
  }

  async function handleAddFloor() {
    const nextName = `Zona ${localFloorsRef.current.length + 1}`
    const nextFloors = [
      ...localFloorsRef.current,
      {
        id: undefined,
        client_id: createClientId("floor"),
        settings_id: settings.id,
        name: nextName,
        sort_order: localFloorsRef.current.length,
        width: 1560,
        height: 980,
        is_active: true,
      },
    ]

    const response = await queueLayoutSave(nextFloors, localItemsRef.current)
    const createdFloor = response?.floors.find((floor) => floor.name === nextName)
    if (createdFloor) {
      selectedFloorIdRef.current = createdFloor.id
      setSelectedFloorId(createdFloor.id)
    }
  }

  async function handleAddTable() {
    if (!selectedFloor?.id) {
      return
    }

    const createdTable = await onCreateTable({
      name: getNextTableName(localTables),
      location: selectedFloor.name,
      seats_min: 2,
      seats_max: 4,
      sort_order: localTables.length * 10,
      is_active: true,
      combinable_group: null,
    })

    const nextItem: EditableItem = {
      id: undefined,
      client_id: createClientId("item"),
      settings_id: settings.id,
      floor_id: selectedFloor.id,
      table_id: createdTable.id,
      type: "table",
      label: createdTable.name,
      x: 140,
      y: 140,
      width: 132,
      height: 88,
      rotation: 0,
      z_index: localItemsRef.current.length,
      metadata: {},
    }

    const nextItems = [...localItemsRef.current, nextItem]
    setTablesState([...localTables, createdTable])
    setItemsState(nextItems)
    setSelectedItemId(nextItem.client_id)
    await queueLayoutSave(localFloorsRef.current, nextItems)
  }

  async function handleAddWall() {
    if (!selectedFloor?.id) {
      return
    }

    const nextItem: EditableItem = {
      id: undefined,
      client_id: createClientId("wall"),
      settings_id: settings.id,
      floor_id: selectedFloor.id,
      table_id: null,
      type: "wall",
      label: "Pared",
      x: 180,
      y: 120,
      width: 220,
      height: 16,
      rotation: 0,
      z_index: localItemsRef.current.length + 1,
      metadata: {},
    }

    const nextItems = [...localItemsRef.current, nextItem]
    setItemsState(nextItems)
    setSelectedItemId(nextItem.client_id)
    await queueLayoutSave(localFloorsRef.current, nextItems)
  }

  async function handleDeleteSelected() {
    if (selectedTable) {
      await onDeleteTable(selectedTable.id)
      setSelectedItemId(null)
      return
    }

    if (selectedWall) {
      if (selectedWall.id) {
        await onDeleteLayoutItem(selectedWall.id)
      }

      const nextItems = localItemsRef.current.filter(
        (item) => item.client_id !== selectedWall.client_id,
      )
      setItemsState(nextItems)
      setSelectedItemId(null)
      previewItemRef.current = null
    }
  }

  async function handleSaveZoneDetails() {
    if (!selectedFloor) {
      return
    }

    const nextFloor: EditableFloor = {
      ...selectedFloor,
      name: zoneDraft.name.trim() || selectedFloor.name,
      width: clampNumber(Number(zoneDraft.width) || selectedFloor.width, MIN_FLOOR_WIDTH, MAX_FLOOR_WIDTH),
      height: clampNumber(Number(zoneDraft.height) || selectedFloor.height, MIN_FLOOR_HEIGHT, MAX_FLOOR_HEIGHT),
    }

    const nextFloors = localFloorsRef.current.map((floor) =>
      floor.client_id === selectedFloor.client_id ? nextFloor : floor,
    )
    const nextItems = localItemsRef.current.map((item) =>
      item.floor_id === selectedFloor.id ? fitItemToFloor(item, nextFloor) : item,
    )

    setFloorsState(nextFloors)
    setItemsState(nextItems)
    setIsZoneEditorOpen(false)
    await queueLayoutSave(nextFloors, nextItems)
  }

  function nudgeZoneSize(axis: "width" | "height", direction: -1 | 1) {
    if (!selectedFloor) {
      return
    }

    const step = axis === "width" ? FLOOR_WIDTH_STEP : FLOOR_HEIGHT_STEP
    const min = axis === "width" ? MIN_FLOOR_WIDTH : MIN_FLOOR_HEIGHT
    const max = axis === "width" ? MAX_FLOOR_WIDTH : MAX_FLOOR_HEIGHT
    const currentValue = Number(zoneDraft[axis]) || selectedFloor[axis]
    const nextValue = clampNumber(currentValue + step * direction, min, max)

    setZoneDraft((current) => ({
      ...current,
      [axis]: String(nextValue),
    }))
  }

  async function handleDeleteFloor() {
    if (!selectedFloor?.id) {
      return
    }

    await onDeleteFloor(selectedFloor.id)
    setSelectedItemId(null)
    setIsZoneEditorOpen(false)
  }

  async function handleAssignmentModeChange(mode: RestaurantSettings["table_assignment_mode"]) {
    await onSaveSettings({ ...settings, table_assignment_mode: mode })
  }

  async function handleToggleTableAvailability() {
    if (!selectedTable || !selectedTime) {
      return
    }

    await onToggleTableAvailability({
      tableId: selectedTable.id,
      serviceDate: selectedDate,
      startTime: selectedTime,
      endTime: formatMinutesToTime(
        parseTimeToMinutes(selectedTime as `${number}:${number}`) + durationMinutes,
      ),
      blocked: !selectedTableBlockedInRange,
    })
  }

  function beginInteraction(
    item: EditableItem,
    mode: InteractionMode,
    event: React.PointerEvent<HTMLElement>,
  ) {
    if (!selectedFloor) {
      return
    }

    const viewportRect = viewportRef.current?.getBoundingClientRect()
    const centerX =
      (viewportRect?.left ?? 0) + viewportSize.width / 2 + (item.x + item.width / 2 - selectedFloor.width / 2) * scale
    const centerY =
      (viewportRect?.top ?? 0) + viewportSize.height / 2 + (item.y + item.height / 2 - selectedFloor.height / 2) * scale

    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)

    interactionRef.current = {
      itemId: item.client_id,
      mode,
      pointerId: event.pointerId,
      target: event.currentTarget,
      originClientX: event.clientX,
      originClientY: event.clientY,
      latestClientX: event.clientX,
      latestClientY: event.clientY,
      originX: item.x,
      originY: item.y,
      originWidth: item.width,
      originHeight: item.height,
      originCenterX: item.x + item.width / 2,
      originCenterY: item.y + item.height / 2,
      centerX,
      centerY,
    }

    window.addEventListener("pointermove", handleWindowPointerMove)
    window.addEventListener("pointerup", handleWindowPointerUp)
    window.addEventListener("pointercancel", handleWindowPointerCancel)
  }

  function buildInteractionPreview() {
    const interaction = interactionRef.current
    const floor = selectedFloor

    if (!interaction || !floor) {
      return null
    }

    const item = localItemsRef.current.find((entry) => entry.client_id === interaction.itemId)
    if (!item) {
      return null
    }

    const deltaX = (interaction.latestClientX - interaction.originClientX) / scale
    const deltaY = (interaction.latestClientY - interaction.originClientY) / scale
    let nextItem: EditableItem = { ...item }
    const radians = (item.rotation * Math.PI) / 180
    const axisX = Math.cos(radians)
    const axisY = Math.sin(radians)

    if (interaction.mode === "move") {
      nextItem = {
        ...nextItem,
        x: interaction.originX + deltaX,
        y: interaction.originY + deltaY,
      }
    }

    if (interaction.mode === "resize-right") {
      const projectedDelta = deltaX * axisX + deltaY * axisY
      const width = clampNumber(
        interaction.originWidth + projectedDelta,
        MIN_WALL_WIDTH,
        getMaxWallWidthForFloor(nextItem.height, nextItem.rotation, floor),
      )
      const appliedDelta = width - interaction.originWidth

      nextItem = {
        ...nextItem,
        x: interaction.originCenterX + axisX * (appliedDelta / 2) - width / 2,
        y: interaction.originCenterY + axisY * (appliedDelta / 2) - interaction.originHeight / 2,
        width,
      }
    }

    if (interaction.mode === "resize-left") {
      const projectedDelta = deltaX * axisX + deltaY * axisY
      const width = clampNumber(
        interaction.originWidth - projectedDelta,
        MIN_WALL_WIDTH,
        getMaxWallWidthForFloor(nextItem.height, nextItem.rotation, floor),
      )
      const appliedDelta = interaction.originWidth - width

      nextItem = {
        ...nextItem,
        x: interaction.originCenterX + axisX * (appliedDelta / 2) - width / 2,
        y: interaction.originCenterY + axisY * (appliedDelta / 2) - interaction.originHeight / 2,
        width,
      }
    }

    if (interaction.mode === "rotate") {
      const radians = Math.atan2(
        interaction.latestClientY - interaction.centerY,
        interaction.latestClientX - interaction.centerX,
      )

      nextItem = {
        ...nextItem,
        rotation: Math.round((radians * 180) / Math.PI),
      }
    }

    return fitItemToFloor(nextItem, floor)
  }

  function scheduleInteractionFrame() {
    if (frameRef.current !== null) {
      return
    }

    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null
      applyPreviewItem(buildInteractionPreview())
    })
  }

  function stopInteractionListeners() {
    window.removeEventListener("pointermove", handleWindowPointerMove)
    window.removeEventListener("pointerup", handleWindowPointerUp)
    window.removeEventListener("pointercancel", handleWindowPointerCancel)
  }

  function handleInteractivePointerMove(pointerId: number, clientX: number, clientY: number) {
    const interaction = interactionRef.current
    if (!interaction || interaction.pointerId !== pointerId) {
      return
    }

    interaction.latestClientX = clientX
    interaction.latestClientY = clientY
    scheduleInteractionFrame()
  }

  function finalizeInteraction(pointerId: number, clientX: number, clientY: number) {
    const interaction = interactionRef.current
    if (!interaction || interaction.pointerId !== pointerId) {
      return
    }

    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }

    interaction.latestClientX = clientX
    interaction.latestClientY = clientY
    const nextItem = previewItemRef.current ?? buildInteractionPreview()
    const movedEnough =
      Math.abs(interaction.latestClientX - interaction.originClientX) > 1 ||
      Math.abs(interaction.latestClientY - interaction.originClientY) > 1

    interactionRef.current = null
    stopInteractionListeners()
    releasePointerCapture(interaction)

    if (!nextItem || !movedEnough) {
      const originalItem = localItemsRef.current.find((entry) => entry.client_id === interaction.itemId) ?? null
      if (originalItem) {
        syncItemElement(originalItem)
        if (originalItem.type === "wall") {
          syncWallOutline(originalItem)
        }
      }
      previewItemRef.current = null
      return
    }

    const nextItems = localItemsRef.current.map((entry) =>
      entry.client_id === nextItem.client_id ? nextItem : entry,
    )
    setItemsState(nextItems)
    previewItemRef.current = null
    void queueLayoutSave(localFloorsRef.current, nextItems)
  }

  function revertInteraction(pointerId: number) {
    const interaction = interactionRef.current
    if (!interaction || interaction.pointerId !== pointerId) {
      return
    }

    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }

    interactionRef.current = null
    stopInteractionListeners()
    releasePointerCapture(interaction)
    const originalItem = localItemsRef.current.find((entry) => entry.client_id === interaction.itemId) ?? null
    if (originalItem) {
      syncItemElement(originalItem)
      if (originalItem.type === "wall") {
        syncWallOutline(originalItem)
      }
    }
    previewItemRef.current = null
  }

  function handleWindowPointerMove(event: PointerEvent) {
    handleInteractivePointerMove(event.pointerId, event.clientX, event.clientY)
  }

  function handleWindowPointerUp(event: PointerEvent) {
    finalizeInteraction(event.pointerId, event.clientX, event.clientY)
  }

  function handleWindowPointerCancel(event: PointerEvent) {
    revertInteraction(event.pointerId)
  }

  const selectedFloorLabel = normalizeDisplayText(selectedFloor?.name ?? "")

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-4">
        <Card className="border-white/80 bg-white/92 shadow-lg shadow-espresso/10">
          <CardContent className="p-5">
            <p className="text-sm uppercase tracking-[0.16em] text-muted-foreground">Mesas totales</p>
            <p className="mt-2 font-serif text-3xl text-espresso">{totalTables}</p>
          </CardContent>
        </Card>
        <Card className="border-white/80 bg-white/92 shadow-lg shadow-espresso/10">
          <CardContent className="p-5">
            <p className="text-sm uppercase tracking-[0.16em] text-muted-foreground">Disponibles</p>
            <p className="mt-2 font-serif text-3xl text-olive">{availableTables}</p>
          </CardContent>
        </Card>
        <Card className="border-white/80 bg-white/92 shadow-lg shadow-espresso/10">
          <CardContent className="p-5">
            <p className="text-sm uppercase tracking-[0.16em] text-muted-foreground">Ocupadas</p>
            <p className="mt-2 font-serif text-3xl text-terracotta">{occupiedTables}</p>
          </CardContent>
        </Card>
        <Card className="border-white/80 bg-white/92 shadow-lg shadow-espresso/10">
          <CardContent className="p-5">
            <p className="text-sm uppercase tracking-[0.16em] text-muted-foreground">Reservas del día</p>
            <p className="mt-2 font-serif text-3xl text-espresso">{reservations.length}</p>
          </CardContent>
        </Card>
      </div>

      <Card className="border-white/80 bg-white/92 shadow-xl shadow-espresso/10">
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="date"
                  value={selectedDate}
                  min={nowParts.date}
                  onChange={(event) => onSelectedDateChange(event.target.value)}
                  className="w-[170px] pl-10"
                />
              </div>

              <Select value={selectedTime} onValueChange={setSelectedTime} disabled={slotOptions.length === 0}>
                <SelectTrigger className="w-[190px]">
                  <SelectValue placeholder="Sin horario activo" />
                </SelectTrigger>
                <SelectContent>
                  {slotOptions.map((slot) => (
                    <SelectItem key={slot} value={slot}>
                      {slot}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button variant="outline" onClick={() => void handleAddFloor()}>
                Nueva zona
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex rounded-full border border-sand/80 bg-background p-1">
                <Button
                  size="sm"
                  variant={settings.table_assignment_mode === "exact_table" ? "default" : "ghost"}
                  onClick={() => void handleAssignmentModeChange("exact_table")}
                  className={settings.table_assignment_mode === "exact_table" ? "bg-terracotta text-ivory hover:bg-copper" : ""}
                >
                  Solo mesa exacta
                </Button>
                <Button
                  size="sm"
                  variant={settings.table_assignment_mode === "adjacent_combination" ? "default" : "ghost"}
                  onClick={() => void handleAssignmentModeChange("adjacent_combination")}
                  className={
                    settings.table_assignment_mode === "adjacent_combination"
                      ? "bg-terracotta text-ivory hover:bg-copper"
                      : ""
                  }
                >
                  Combinar adyacentes
                </Button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Search className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">Zona actual</span>
            <select
              value={selectedFloor?.id ?? ""}
              onChange={(event) => setSelectedFloorId(event.target.value)}
              className="rounded-xl border border-sand/70 bg-background px-3 py-2 text-sm text-espresso"
            >
              {localFloors.map((floor) => (
                <option key={floor.client_id} value={floor.id}>
                  {normalizeDisplayText(floor.name)}
                </option>
              ))}
            </select>
            <Button
              variant="outline"
              size="sm"
              disabled={!selectedFloor}
              onClick={() => setIsZoneEditorOpen((current) => !current)}
            >
              {isZoneEditorOpen ? "Cerrar editor" : "Editar zona"}
            </Button>
          </div>

          {selectedFloor && isZoneEditorOpen ? (
            <div className="grid gap-3 rounded-[26px] border border-sand/70 bg-cream/45 p-4 xl:grid-cols-[minmax(0,1.1fr)_repeat(2,minmax(0,220px))_auto]">
              <Input
                value={zoneDraft.name}
                onChange={(event) =>
                  setZoneDraft((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                placeholder="Nombre de la zona"
              />
              <div className="rounded-[22px] border border-sand/70 bg-background p-3">
                <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                  Ancho del lienzo
                </p>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => nudgeZoneSize("width", -1)}
                    disabled={(Number(zoneDraft.width) || selectedFloor.width) <= MIN_FLOOR_WIDTH}
                  >
                    -
                  </Button>
                  <span className="text-sm font-medium text-espresso">
                    {getCanvasScaleLabel(Number(zoneDraft.width) || selectedFloor.width, MIN_FLOOR_WIDTH, FLOOR_WIDTH_STEP)}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => nudgeZoneSize("width", 1)}
                    disabled={(Number(zoneDraft.width) || selectedFloor.width) >= MAX_FLOOR_WIDTH}
                  >
                    +
                  </Button>
                </div>
              </div>
              <div className="rounded-[22px] border border-sand/70 bg-background p-3">
                <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                  Alto del lienzo
                </p>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => nudgeZoneSize("height", -1)}
                    disabled={(Number(zoneDraft.height) || selectedFloor.height) <= MIN_FLOOR_HEIGHT}
                  >
                    -
                  </Button>
                  <span className="text-sm font-medium text-espresso">
                    {getCanvasScaleLabel(Number(zoneDraft.height) || selectedFloor.height, MIN_FLOOR_HEIGHT, FLOOR_HEIGHT_STEP)}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => nudgeZoneSize("height", 1)}
                    disabled={(Number(zoneDraft.height) || selectedFloor.height) >= MAX_FLOOR_HEIGHT}
                  >
                    +
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" onClick={() => void handleSaveZoneDetails()}>
                  Guardar zona
                </Button>
                <Button
                  variant="outline"
                  disabled={localFloors.length <= 1 || floorItemCount > 0 || !selectedFloor.id}
                  onClick={() => void handleDeleteFloor()}
                  className="text-red-600"
                >
                  Eliminar zona
                </Button>
              </div>
              <p className="text-xs text-muted-foreground xl:col-span-full">
                Ajusta el lienzo en pasos fijos para cambiar la perspectiva sin depender de pixeles exactos.
                Para eliminar una zona primero deja el espacio sin mesas ni paredes.
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
        <div className="relative self-start overflow-hidden rounded-[36px] border border-white/80 bg-white/92 shadow-2xl shadow-espresso/10">
          <div className="absolute left-5 top-5 z-20 w-[180px]">
            <LayoutToolbar
              isEditing={isEditing}
              canDeleteSelected={Boolean(selectedItem)}
              onToggleEditing={() => setIsEditing((current) => !current)}
              onAddTable={() => void handleAddTable()}
              onAddWall={() => void handleAddWall()}
              onDeleteSelected={() => void handleDeleteSelected()}
            />
          </div>

          <div className="absolute right-5 top-5 z-20 flex items-center gap-4 rounded-full border border-white/80 bg-white/92 px-4 py-2 text-sm shadow-sm">
            <span className="inline-flex items-center gap-2 text-slate-600">
              <span className="h-3 w-3 rounded-full bg-slate-500" />
              Libre
            </span>
            <span className="inline-flex items-center gap-2 text-terracotta">
              <span className="h-3 w-3 rounded-full bg-terracotta" />
              Ocupada / Reservada
            </span>
            <span className="inline-flex items-center gap-2 text-amber-700">
              <span className="h-3 w-3 rounded-full bg-amber-500" />
              Bloqueada
            </span>
          </div>

          <div className="p-6">
            <div
              ref={viewportRef}
              className="relative overflow-hidden rounded-[30px] border border-sand/60 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.92),rgba(246,237,224,0.97))] shadow-inner"
              style={{ height: `${viewportHeight}px` }}
            >
              {selectedFloor ? (
                <div
                  className="absolute left-1/2 top-1/2 origin-center"
                  style={{
                    width: `${selectedFloor.width}px`,
                    height: `${selectedFloor.height}px`,
                    transform: `translate(-50%, -50%) scale(${scale})`,
                  }}
                >
                  {visibleItems.map((item) => {
                      const table = item.table_id
                        ? localTables.find((candidate) => candidate.id === item.table_id) ?? null
                        : null
                      const isOccupied = Boolean(table && occupiedTableIds.has(table.id))
                      const isBlocked = Boolean(table && blockedTableIds.has(table.id))
                      const isInactive = Boolean(table && !table.is_active)
                      const isSelected = selectedItemId === item.client_id

                    return (
                      <button
                        key={item.client_id}
                        type="button"
                        ref={(node) => {
                          if (node) {
                            itemRefs.current.set(item.client_id, node)
                            return
                          }

                          itemRefs.current.delete(item.client_id)
                        }}
                        onClick={() => setSelectedItemId(item.client_id)}
                        onPointerDown={(event) => {
                          setSelectedItemId(item.client_id)
                          if (isEditing) {
                            beginInteraction(item, "move", event)
                          }
                        }}
                        className={cn(
                          "absolute flex items-center justify-center border text-sm font-medium shadow-lg transition-shadow",
                          item.type === "wall" && "rounded-full border-espresso/20 bg-espresso/70 text-ivory",
                          item.type === "table" && "rounded-[24px]",
                          item.type === "table" && !isOccupied && !isInactive && !isBlocked && "border-slate-500/40 bg-slate-500/85 text-ivory",
                          item.type === "table" && isOccupied && "border-terracotta/40 bg-terracotta text-ivory",
                          item.type === "table" && isBlocked && !isOccupied && "border-amber-500/30 bg-amber-500/70 text-ivory",
                          item.type === "table" && isInactive && "border-muted-foreground/20 bg-muted text-muted-foreground",
                          isSelected && "ring-2 ring-espresso/80 ring-offset-2 ring-offset-cream",
                          isEditing && "cursor-grab active:cursor-grabbing",
                        )}
                        style={{
                          width: `${item.width}px`,
                          height: `${item.height}px`,
                          transform: getItemTransform(item),
                          willChange: isEditing ? "transform" : "auto",
                          touchAction: "none",
                        }}
                      >
                        {item.type === "wall" ? item.label || "Pared" : table?.name || item.label || "Mesa"}
                      </button>
                    )
                  })}

                  {selectedWall && isEditing ? (
                    <div
                      ref={wallOutlineRef}
                      className="absolute z-20 rounded-full border border-dashed border-terracotta/70"
                      style={{
                        width: `${selectedWall.width}px`,
                        height: `${selectedWall.height}px`,
                        transform: getItemTransform(selectedWall),
                      }}
                    >
                      {(["resize-left", "resize-right"] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onPointerDown={(event) => beginInteraction(selectedWall, mode, event)}
                          className="absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border border-white bg-terracotta shadow"
                          style={mode === "resize-left" ? { left: "-10px" } : { right: "-10px" }}
                        />
                      ))}
                      <button
                        type="button"
                        onPointerDown={(event) => beginInteraction(selectedWall, "rotate", event)}
                        className="absolute left-1/2 top-[-20px] h-4 w-4 -translate-x-1/2 rounded-full border border-white bg-espresso shadow"
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        <div className="xl:sticky xl:top-6 xl:h-[calc(100vh-210px)]">
          <TableDetailPanel
            table={selectedTable}
            wall={selectedWall ? toFloorPlanItemRecord(selectedWall) : null}
            floorName={selectedFloorLabel || null}
            adjacentTables={adjacentTables}
            reservations={selectedTableReservations}
            selectedDate={selectedDate}
            selectedTime={selectedTime}
            isBlockedInRange={selectedTableBlockedInRange}
            canToggleRangeBlock={Boolean(selectedTable && selectedTime)}
            isSaving={isSaving}
            onChangeTable={updateSelectedTable}
            onSave={() => void handleSaveSelectedTable()}
            onDelete={() => void handleDeleteSelected()}
            onToggleRangeBlock={() => void handleToggleTableAvailability()}
          />
        </div>
      </div>
    </div>
  )
}
