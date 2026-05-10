"use client"

import { Ban, Clock3, MapPinHouse, Minus, MoveHorizontal, Plus, RotateCw, Trash2, Users } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import type {
  AdminTableReservationSummary,
  FloorPlanItem,
  RestaurantTable,
} from "@/lib/types/reservations"

interface TableDetailPanelProps {
  table: RestaurantTable | null
  wall: FloorPlanItem | null
  floorName: string | null
  adjacentTables: RestaurantTable[]
  reservations: AdminTableReservationSummary[]
  selectedDate: string
  selectedTime: string
  isBlockedInRange: boolean
  canToggleRangeBlock: boolean
  isSaving: boolean
  onChangeTable: (updates: Partial<RestaurantTable>) => void
  onSave: () => void
  onDelete: () => void
  onToggleRangeBlock: () => void
}

function reservationLabel(reservation: AdminTableReservationSummary) {
  return `${reservation.service_time.slice(0, 5)} - ${reservation.guest_name} - ${reservation.party_size} pax`
}

function getWallFootprint(wall: FloorPlanItem) {
  const radians = (wall.rotation * Math.PI) / 180
  const cos = Math.abs(Math.cos(radians))
  const sin = Math.abs(Math.sin(radians))

  return {
    width: wall.width * cos + wall.height * sin,
    height: wall.width * sin + wall.height * cos,
  }
}

export function TableDetailPanel({
  table,
  wall,
  floorName,
  adjacentTables,
  reservations,
  selectedDate,
  selectedTime,
  isBlockedInRange,
  canToggleRangeBlock,
  isSaving,
  onChangeTable,
  onSave,
  onDelete,
  onToggleRangeBlock,
}: TableDetailPanelProps) {
  if (!table && !wall) {
    return (
      <Card className="h-full border-white/80 bg-white/92 shadow-xl shadow-espresso/10">
        <CardContent className="space-y-3 p-6 text-sm text-muted-foreground">
          <p className="font-medium text-espresso">Selecciona una mesa o pared</p>
          <p>
            Toca un elemento del plano para ver sus detalles, reservas asociadas y controles de edicion.
          </p>
        </CardContent>
      </Card>
    )
  }

  if (wall) {
    const footprint = getWallFootprint(wall)

    return (
      <Card className="h-full border-white/80 bg-white/92 shadow-xl shadow-espresso/10">
        <CardHeader className="space-y-2">
          <CardTitle className="font-serif text-3xl text-espresso">{wall.label || "Pared"}</CardTitle>
          <p className="text-sm text-muted-foreground">
            Editala directo sobre el plano con handles visuales. Los cambios se guardan al soltar.
          </p>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-3 rounded-[24px] border border-sand/70 bg-cream/60 p-4 text-sm">
            <div className="flex items-center gap-2 text-espresso">
              <MapPinHouse className="h-4 w-4 text-terracotta" />
              <span>{floorName ?? "Sin zona asignada"}</span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <MoveHorizontal className="h-4 w-4" />
              <span>Longitud de pared: {Math.round(wall.width)} px</span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <MoveHorizontal className="h-4 w-4" />
              <span>
                Huella visible: {Math.round(footprint.width)} x {Math.round(footprint.height)} px
              </span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <RotateCw className="h-4 w-4" />
              <span>Rotacion: {Math.round(wall.rotation)} deg</span>
            </div>
          </div>

          <Button variant="outline" onClick={onDelete} className="w-full text-red-600">
            <Trash2 className="mr-2 h-4 w-4" />
            Eliminar pared
          </Button>
        </CardContent>
      </Card>
    )
  }

  const capacity = table?.seats_max ?? 1

  return (
    <Card className="h-full border-white/80 bg-white/92 shadow-xl shadow-espresso/10">
      <CardHeader>
        <CardTitle className="font-serif text-3xl text-espresso">{table?.name}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-3">
          <Input
            value={table?.name ?? ""}
            onChange={(event) => onChangeTable({ name: event.target.value })}
            placeholder="Mesa T10"
          />

          <div className="flex items-center justify-between rounded-[24px] border border-sand/70 bg-cream/70 px-4 py-3">
            <div className="flex items-center gap-3 text-sm text-espresso">
              <Users className="h-4 w-4 text-terracotta" />
              Capacidad
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="icon"
                variant="outline"
                onClick={() =>
                  onChangeTable({
                    seats_min: Math.min(table?.seats_min ?? 1, Math.max(capacity - 1, 1)),
                    seats_max: Math.max(capacity - 1, 1),
                  })
                }
              >
                <Minus className="h-4 w-4" />
              </Button>
              <span className="min-w-8 text-center font-medium">{capacity}</span>
              <Button
                size="icon"
                variant="outline"
                onClick={() =>
                  onChangeTable({
                    seats_max: capacity + 1,
                  })
                }
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <Input
            value={table?.combinable_group ?? ""}
            onChange={(event) =>
              onChangeTable({
                combinable_group: event.target.value || null,
              })
            }
            placeholder="Grupo combinable"
          />
        </div>

        <div className="space-y-2 rounded-[24px] border border-sand/70 bg-cream/60 p-4 text-sm">
          <div className="flex items-center gap-2 text-espresso">
            <MapPinHouse className="h-4 w-4 text-terracotta" />
            <span>{floorName ?? "Sin zona asignada"}</span>
          </div>
          <div className="flex flex-wrap gap-2 text-muted-foreground">
            {adjacentTables.length > 0 ? (
              adjacentTables.map((adjacentTable) => (
                <span key={adjacentTable.id} className="rounded-full bg-sand/70 px-2 py-1">
                  {adjacentTable.name}
                </span>
              ))
            ) : (
              <span>Sin adyacentes detectadas</span>
            )}
          </div>
        </div>

        <div className="space-y-3 rounded-[24px] border border-sand/70 bg-background p-4 text-sm">
          <div className="flex items-start gap-3">
            <Ban className="mt-0.5 h-4 w-4 text-terracotta" />
            <div>
              <p className="font-medium text-espresso">
                {isBlockedInRange ? "Mesa bloqueada en este rango" : "Mesa habilitada en este rango"}
              </p>
              <p className="mt-1 text-muted-foreground">
                {selectedDate} · {selectedTime || "Sin horario"}
              </p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            El bloqueo aplica solo a esta fecha y franja. Si hay reservas solapadas, primero hay que reasignarlas o cancelarlas.
          </p>
          <Button
            variant="outline"
            disabled={!canToggleRangeBlock || isSaving}
            onClick={onToggleRangeBlock}
            className={isBlockedInRange ? "text-olive" : "text-terracotta"}
          >
            {isBlockedInRange ? "Volver a habilitar en este rango" : "Bloquear en este rango"}
          </Button>
        </div>

        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium text-espresso">
            <Clock3 className="h-4 w-4 text-terracotta" />
            Reservas en este rango
          </div>
          {reservations.length > 0 ? (
            <div className="space-y-2">
              {reservations.map((reservation) => (
                <div
                  key={reservation.reservation_id}
                  className="rounded-[22px] border border-sand/70 bg-background px-4 py-3 text-sm"
                >
                  <div className="font-medium text-espresso">{reservationLabel(reservation)}</div>
                  <div className="mt-1 text-xs uppercase tracking-[0.16em] text-muted-foreground">
                    {reservation.status}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No hay reservas asignadas en el rango actual.</p>
          )}
        </div>

        <div className="flex gap-3">
          <Button
            onClick={onSave}
            disabled={isSaving}
            className="flex-1 bg-terracotta text-ivory hover:bg-copper"
          >
            Guardar cambios
          </Button>
          <Button variant="outline" onClick={onDelete} className="text-red-600">
            <Trash2 className="mr-2 h-4 w-4" />
            Eliminar
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
