import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"

import { buildAdminErrorResponse, getAdminContext } from "@/app/api/admin/utils"
import {
  deleteRestaurantFloor,
  deleteFloorPlanItem,
  insertRestaurantFloor,
  loadFloorPlanItems,
  loadRestaurantFloors,
  loadRestaurantTables,
  ReservationError,
  upsertFloorPlanItems,
  upsertRestaurantFloors,
} from "@/lib/reservations/queries"
import { buildDefaultFloor, buildSeedTableItems } from "@/lib/reservations/layout"

const floorSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(120),
  sort_order: z.number().int().min(0),
  width: z.number().positive(),
  height: z.number().positive(),
  is_active: z.boolean(),
})

const itemSchema = z.object({
  id: z.string().uuid().optional(),
  floor_id: z.string().uuid(),
  table_id: z.string().uuid().nullable(),
  type: z.enum(["table", "wall"]),
  label: z.string().trim().max(120).nullable().optional(),
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  height: z.number().positive(),
  rotation: z.number(),
  z_index: z.number().int(),
  metadata: z.record(z.string(), z.unknown()).optional(),
})

const saveLayoutSchema = z.object({
  floors: z.array(floorSchema).min(1),
  items: z.array(itemSchema),
})

const deleteLayoutSchema = z
  .object({
    item_id: z.string().uuid().optional(),
    floor_id: z.string().uuid().optional(),
  })
  .refine((value) => Number(Boolean(value.item_id)) + Number(Boolean(value.floor_id)) === 1, {
    message: "Provide exactly one target to delete.",
  })

export async function GET() {
  try {
    const { client, settings } = await getAdminContext()
    const tables = await loadRestaurantTables(client, settings.id)
    let floors = await loadRestaurantFloors(client, settings.id)

    if (floors.length === 0) {
      const insertedFloor = await insertRestaurantFloor(client, buildDefaultFloor(settings.id))
      const seededItems = await upsertFloorPlanItems(
        client,
        buildSeedTableItems({
          settingsId: settings.id,
          floorId: insertedFloor.id,
          tables,
        }),
      )

      return NextResponse.json({
        data: {
          floors: [insertedFloor],
          items: seededItems,
        },
      })
    }

    let items = await loadFloorPlanItems(client, settings.id)
    const primaryFloorId = floors[0]?.id
    const tablesWithoutItems = tables.filter(
      (table) => !items.some((item) => item.table_id === table.id),
    )

    if (primaryFloorId && tablesWithoutItems.length > 0) {
      const seededItems = await upsertFloorPlanItems(
        client,
        buildSeedTableItems({
          settingsId: settings.id,
          floorId: primaryFloorId,
          tables: tablesWithoutItems,
        }),
      )

      items = [...items, ...seededItems].sort((a, b) => a.z_index - b.z_index)
    }

    return NextResponse.json({
      data: {
        floors,
        items,
      },
    })
  } catch (error) {
    return buildAdminErrorResponse(error)
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json()
    const payload = saveLayoutSchema.parse(body)
    const { client, settings } = await getAdminContext()
    const floorsPayload = payload.floors.map((floor) => ({
      id: floor.id ?? crypto.randomUUID(),
      settings_id: settings.id,
      name: floor.name,
      sort_order: floor.sort_order,
      width: floor.width,
      height: floor.height,
      is_active: floor.is_active,
    }))
    const itemsPayload = payload.items.map((item) => ({
      id: item.id ?? crypto.randomUUID(),
      settings_id: settings.id,
      floor_id: item.floor_id,
      table_id: item.table_id,
      type: item.type,
      label: item.label ?? null,
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
      rotation: item.rotation,
      z_index: item.z_index,
      metadata: item.metadata ?? {},
    }))

    const floors = await upsertRestaurantFloors(
      client,
      floorsPayload,
    )

    const items = await upsertFloorPlanItems(
      client,
      itemsPayload,
    )

    return NextResponse.json({
      data: {
        floors,
        items,
      },
    })
  } catch (error) {
    return buildAdminErrorResponse(error)
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json()
    const payload = deleteLayoutSchema.parse(body)
    const { client, settings } = await getAdminContext()

    if (payload.item_id) {
      await deleteFloorPlanItem(client, {
        itemId: payload.item_id,
        settingsId: settings.id,
      })

      return NextResponse.json({ success: true })
    }

    const floors = await loadRestaurantFloors(client, settings.id)
    if (floors.length <= 1) {
      throw new ReservationError(
        409,
        "floor_delete_not_allowed",
        "No podes eliminar la unica zona disponible.",
      )
    }

    const floorItems = await loadFloorPlanItems(client, settings.id)
    if (floorItems.some((item) => item.floor_id === payload.floor_id)) {
      throw new ReservationError(
        409,
        "floor_not_empty",
        "Vacia la zona antes de eliminarla.",
      )
    }

    await deleteRestaurantFloor(client, {
      floorId: payload.floor_id!,
      settingsId: settings.id,
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    return buildAdminErrorResponse(error)
  }
}
