"use client"

import { GripVertical, LayoutGrid, Pencil, Plus, Square, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

interface LayoutToolbarProps {
  isEditing: boolean
  canDeleteSelected: boolean
  onToggleEditing: () => void
  onAddTable: () => void
  onAddWall: () => void
  onDeleteSelected: () => void
}

export function LayoutToolbar({
  isEditing,
  canDeleteSelected,
  onToggleEditing,
  onAddTable,
  onAddWall,
  onDeleteSelected,
}: LayoutToolbarProps) {
  if (!isEditing) {
    return (
      <Card className="border-white/80 bg-white/92 shadow-lg shadow-espresso/10 backdrop-blur">
        <CardContent className="flex items-center justify-between gap-3 p-3">
          <Button variant="outline" onClick={onToggleEditing}>
            <Pencil className="mr-2 h-4 w-4" />
            Editar layout
          </Button>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <LayoutGrid className="h-4 w-4" />
            Vista operativa
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="border-white/80 bg-white/94 shadow-xl shadow-espresso/10 backdrop-blur">
      <CardContent className="flex flex-col gap-3 p-3">
        <div className="flex items-center justify-between gap-3">
          <Button
            variant="default"
            onClick={onToggleEditing}
            className="bg-terracotta text-ivory hover:bg-copper"
          >
            <Pencil className="mr-2 h-4 w-4" />
            Salir de edicion
          </Button>
          <GripVertical className="h-4 w-4 text-muted-foreground" />
        </div>
        <Button variant="outline" onClick={onAddTable} className="justify-start">
          <Plus className="mr-2 h-4 w-4" />
          Mesa
        </Button>
        <Button variant="outline" onClick={onAddWall} className="justify-start">
          <Square className="mr-2 h-4 w-4" />
          Pared
        </Button>
        <Button
          variant="outline"
          disabled={!canDeleteSelected}
          onClick={onDeleteSelected}
          className="justify-start text-red-600"
        >
          <Trash2 className="mr-2 h-4 w-4" />
          Eliminar
        </Button>
      </CardContent>
    </Card>
  )
}
