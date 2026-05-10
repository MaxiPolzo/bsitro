import type {
  FloorPlanItem,
  FloorPlanItemInsert,
  RestaurantFloorInsert,
  RestaurantTable,
} from "@/lib/types/reservations"

export interface LayoutBounds {
  left: number
  top: number
  right: number
  bottom: number
}

export function buildDefaultFloor(settingsId: string): RestaurantFloorInsert {
  return {
    settings_id: settingsId,
    name: "Salón principal",
    sort_order: 0,
    width: 1200,
    height: 820,
    is_active: true,
  }
}

export function buildSeedTableItems(params: {
  settingsId: string
  floorId: string
  tables: RestaurantTable[]
}): FloorPlanItemInsert[] {
  return params.tables.map((table, index) => ({
    settings_id: params.settingsId,
    floor_id: params.floorId,
    table_id: table.id,
    type: "table",
    label: table.name,
    x: 80 + (index % 4) * 220,
    y: 80 + Math.floor(index / 4) * 160,
    width: 120,
    height: 84,
    rotation: 0,
    z_index: index,
    metadata: {},
  }))
}

export function getItemBounds(
  item: Pick<FloorPlanItem, "x" | "y" | "width" | "height">,
): LayoutBounds {
  return {
    left: item.x,
    top: item.y,
    right: item.x + item.width,
    bottom: item.y + item.height,
  }
}

export function expandBounds(bounds: LayoutBounds, threshold: number): LayoutBounds {
  return {
    left: bounds.left - threshold,
    top: bounds.top - threshold,
    right: bounds.right + threshold,
    bottom: bounds.bottom + threshold,
  }
}

export function areItemsAdjacent(
  a: Pick<FloorPlanItem, "floor_id" | "x" | "y" | "width" | "height">,
  b: Pick<FloorPlanItem, "floor_id" | "x" | "y" | "width" | "height">,
  threshold = 32,
): boolean {
  if (a.floor_id !== b.floor_id) {
    return false
  }

  const aBox = expandBounds(getItemBounds(a), threshold)
  const bBox = expandBounds(getItemBounds(b), threshold)

  return !(
    aBox.right < bBox.left ||
    aBox.left > bBox.right ||
    aBox.bottom < bBox.top ||
    aBox.top > bBox.bottom
  )
}

export function isConnectedByAdjacency(
  items: Array<Pick<FloorPlanItem, "id" | "floor_id" | "x" | "y" | "width" | "height">>,
  threshold = 32,
): boolean {
  if (items.length <= 1) {
    return true
  }

  const visited = new Set<string>()
  const queue = [items[0]]

  while (queue.length > 0) {
    const current = queue.shift()

    if (!current || visited.has(current.id)) {
      continue
    }

    visited.add(current.id)

    for (const candidate of items) {
      if (!visited.has(candidate.id) && areItemsAdjacent(current, candidate, threshold)) {
        queue.push(candidate)
      }
    }
  }

  return visited.size === items.length
}

export function getAdjacentTableIds(
  sourceItem: FloorPlanItem,
  items: FloorPlanItem[],
  threshold = 32,
): string[] {
  return items
    .filter((candidate) => candidate.id !== sourceItem.id)
    .filter((candidate) => candidate.type === "table" && candidate.table_id)
    .filter((candidate) => areItemsAdjacent(sourceItem, candidate, threshold))
    .map((candidate) => candidate.table_id!)
}
