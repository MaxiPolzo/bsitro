"use client"

import { useEffect, useMemo, useState } from "react"
import { CalendarDays, Clock3, MapPinned, MessageSquareMore, Plus, Search, Users } from "lucide-react"

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import type {
  AdminReservationListItem,
  AdminReservationSection,
  ReservationStatus,
  RestaurantTable,
} from "@/lib/types/reservations"

interface ManualReservationComposerResponse {
  slots: {
    time: string
    available: boolean
    reason: string | null
  }[]
  tables: Array<{
    id: string
    name: string
    seats_min: number
    seats_max: number
    combinable_group: string | null
  }>
  settings: {
    table_assignment_mode: "exact_table" | "adjacent_combination"
    slot_interval_minutes: number
    default_reservation_duration_minutes: number
  }
}

interface ReservationsPanelProps {
  sections: AdminReservationSection[]
  tables: RestaurantTable[]
  isSaving: boolean
  onSaveReservation: (payload: {
    reservationId: string
    status?: ReservationStatus
    internalNotes: string | null
    tableIds: string[]
  }) => Promise<void>
  onSearchReservations: (query: string) => Promise<void>
  onCreateReservation: (payload: {
    serviceDate: string
    serviceTime: string
    partySize: number
    guestName: string
    guestPhone: string | null
    guestEmail: string | null
    specialRequests: string | null
    internalNotes: string | null
    tableIds: string[]
  }) => Promise<void>
}

interface ManualReservationDraft {
  serviceDate: string
  serviceTime: string
  partySize: number
  guestName: string
  guestPhone: string
  guestEmail: string
  specialRequests: string
  internalNotes: string
  tableIds: string[]
}

function formatReservationDate(date: string) {
  const parsedDate = new Date(`${date}T00:00:00`)
  return parsedDate.toLocaleDateString("es-AR", {
    weekday: "short",
    day: "numeric",
    month: "short",
  })
}

function reservationStatusLabel(status: ReservationStatus) {
  switch (status) {
    case "confirmed":
      return "Confirmada"
    case "cancelled":
      return "Cancelada"
    default:
      return "Pendiente"
  }
}

function reservationStatusClassName(status: ReservationStatus) {
  switch (status) {
    case "confirmed":
      return "border-olive/20 bg-olive/10 text-olive"
    case "cancelled":
      return "border-red-200 bg-red-50 text-red-700"
    default:
      return "border-amber-200 bg-amber-50 text-amber-700"
  }
}

function buildEmptyDraft(): ManualReservationDraft {
  const today = new Date()
  const date = `${today.getFullYear().toString().padStart(4, "0")}-${(today.getMonth() + 1)
    .toString()
    .padStart(2, "0")}-${today.getDate().toString().padStart(2, "0")}`

  return {
    serviceDate: date,
    serviceTime: "",
    partySize: 2,
    guestName: "",
    guestPhone: "",
    guestEmail: "",
    specialRequests: "",
    internalNotes: "",
    tableIds: [],
  }
}

export function ReservationsPanel({
  sections,
  tables,
  isSaving,
  onSaveReservation,
  onSearchReservations,
  onCreateReservation,
}: ReservationsPanelProps) {
  const [openSections, setOpenSections] = useState<string[]>(["today"])
  const [selectedReservationId, setSelectedReservationId] = useState<string | null>(null)
  const [draftNotes, setDraftNotes] = useState("")
  const [draftTableIds, setDraftTableIds] = useState<string[]>([])
  const [searchQuery, setSearchQuery] = useState("")
  const [isComposerOpen, setIsComposerOpen] = useState(false)
  const [composerDraft, setComposerDraft] = useState<ManualReservationDraft>(buildEmptyDraft)
  const [composerData, setComposerData] = useState<ManualReservationComposerResponse | null>(null)
  const [isLoadingComposer, setIsLoadingComposer] = useState(false)
  const [composerError, setComposerError] = useState<string | null>(null)

  const reservations = useMemo(() => sections.flatMap((section) => section.reservations), [sections])
  const selectedReservation =
    reservations.find((item) => item.reservation.id === selectedReservationId) ?? reservations[0] ?? null
  const selectedSection =
    sections.find((section) =>
      section.reservations.some((item) => item.reservation.id === selectedReservation?.reservation.id),
    ) ?? null
  const isReadOnly = Boolean(selectedSection?.read_only)

  useEffect(() => {
    if (!selectedReservationId && reservations[0]) {
      setSelectedReservationId(reservations[0].reservation.id)
    }
  }, [reservations, selectedReservationId])

  useEffect(() => {
    if (!selectedReservation) {
      return
    }

    setDraftNotes(selectedReservation.reservation.internal_notes ?? "")
    setDraftTableIds(
      selectedReservation.table_names
        .map((tableName) => tables.find((table) => table.name === tableName)?.id)
        .filter((tableId): tableId is string => Boolean(tableId)),
    )
  }, [selectedReservation, tables])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void onSearchReservations(searchQuery)
    }, 220)

    return () => window.clearTimeout(timer)
  }, [onSearchReservations, searchQuery])

  useEffect(() => {
    if (!isComposerOpen) {
      return
    }

    const controller = new AbortController()

    async function loadComposer() {
      if (!composerDraft.serviceDate || composerDraft.partySize <= 0) {
        return
      }

      setIsLoadingComposer(true)
      setComposerError(null)

      try {
        const params = new URLSearchParams({
          date: composerDraft.serviceDate,
          partySize: String(composerDraft.partySize),
        })

        if (composerDraft.serviceTime) {
          params.set("time", composerDraft.serviceTime)
        }

        const response = await fetch(`/api/admin/reservations/availability?${params.toString()}`, {
          signal: controller.signal,
        })
        const payload = await response.json()

        if (!response.ok) {
          throw new Error(payload.error?.message ?? "No se pudo cargar la disponibilidad para la reserva manual.")
        }

        const nextData = payload.data as ManualReservationComposerResponse
        setComposerData(nextData)

        if (composerDraft.serviceTime && !nextData.slots.some((slot) => slot.time === composerDraft.serviceTime && slot.available)) {
          setComposerDraft((current) => ({
            ...current,
            serviceTime: "",
            tableIds: [],
          }))
        } else if (composerDraft.serviceTime) {
          setComposerDraft((current) => ({
            ...current,
            tableIds: current.tableIds.filter((tableId) => nextData.tables.some((table) => table.id === tableId)),
          }))
        }
      } catch (error) {
        if (controller.signal.aborted) {
          return
        }

        setComposerError(error instanceof Error ? error.message : "No se pudo cargar la disponibilidad.")
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingComposer(false)
        }
      }
    }

    void loadComposer()

    return () => controller.abort()
  }, [composerDraft.partySize, composerDraft.serviceDate, composerDraft.serviceTime, isComposerOpen])

  const selectableTables = useMemo(
    () => tables.filter((table) => table.is_active || draftTableIds.includes(table.id)),
    [draftTableIds, tables],
  )
  const composerMode = composerData?.settings.table_assignment_mode ?? "exact_table"

  function toggleTable(tableId: string) {
    if (isReadOnly) {
      return
    }

    setDraftTableIds((current) =>
      current.includes(tableId)
        ? current.filter((item) => item !== tableId)
        : [...current, tableId],
    )
  }

  function toggleComposerTable(tableId: string) {
    setComposerDraft((current) => {
      if (composerMode === "exact_table") {
        return {
          ...current,
          tableIds: current.tableIds.includes(tableId) ? [] : [tableId],
        }
      }

      return {
        ...current,
        tableIds: current.tableIds.includes(tableId)
          ? current.tableIds.filter((item) => item !== tableId)
          : [...current.tableIds, tableId],
      }
    })
  }

  async function handleSave(status?: ReservationStatus) {
    if (!selectedReservation) {
      return
    }

    await onSaveReservation({
      reservationId: selectedReservation.reservation.id,
      status,
      internalNotes: draftNotes.trim() || null,
      tableIds: draftTableIds,
    })
  }

  async function handleCreateReservation() {
    setComposerError(null)

    if (!composerDraft.serviceDate || !composerDraft.serviceTime || composerDraft.tableIds.length === 0) {
      setComposerError("Completa fecha, horario y al menos una mesa antes de crear la reserva.")
      return
    }

    if (!composerDraft.guestName.trim()) {
      setComposerError("Ingresa al menos el nombre de la reserva.")
      return
    }

    try {
      await onCreateReservation({
        serviceDate: composerDraft.serviceDate,
        serviceTime: composerDraft.serviceTime,
        partySize: composerDraft.partySize,
        guestName: composerDraft.guestName.trim(),
        guestPhone: composerDraft.guestPhone.trim() || null,
        guestEmail: composerDraft.guestEmail.trim() || null,
        specialRequests: composerDraft.specialRequests.trim() || null,
        internalNotes: composerDraft.internalNotes.trim() || null,
        tableIds: composerDraft.tableIds,
      })

      setIsComposerOpen(false)
      setComposerDraft(buildEmptyDraft())
      setComposerData(null)
    } catch (error) {
      setComposerError(error instanceof Error ? error.message : "No se pudo crear la reserva manual.")
    }
  }

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 rounded-[28px] border border-white/80 bg-white/92 p-4 shadow-xl shadow-espresso/10 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full max-w-xl">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Buscar por nombre, mesa, teléfono o código"
              className="h-12 rounded-2xl pl-11"
            />
          </div>
          <Button
            onClick={() => setIsComposerOpen(true)}
            className="h-12 rounded-2xl bg-terracotta px-5 text-ivory hover:bg-copper"
          >
            <Plus className="mr-2 h-4 w-4" />
            Agregar reserva
          </Button>
        </div>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_420px]">
          <div className="space-y-5">
            <Accordion
              type="multiple"
              value={openSections}
              onValueChange={setOpenSections}
              className="space-y-4"
            >
              {sections.map((section) => (
                <AccordionItem
                  key={section.id}
                  value={section.id}
                  className="rounded-[28px] border border-white/80 bg-white/92 px-4 shadow-xl shadow-espresso/10"
                >
                  <AccordionTrigger className="py-5 no-underline hover:no-underline">
                    <div className="flex flex-1 items-center justify-between gap-4 pr-4">
                      <div>
                        <h3 className="font-serif text-2xl text-espresso">{section.label}</h3>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {section.reservations.length} reserva{section.reservations.length === 1 ? "" : "s"}
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className={section.read_only ? "border-sand/80 text-muted-foreground" : "border-terracotta/30 text-terracotta"}
                      >
                        {section.read_only ? "Solo lectura" : "Operativo"}
                      </Badge>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="pb-5">
                    <div className="space-y-3">
                      {section.reservations.length === 0 ? (
                        <div className="rounded-[22px] border border-sand/70 bg-background px-4 py-5 text-sm text-muted-foreground">
                          No hay reservas en esta sección.
                        </div>
                      ) : null}
                      {section.reservations.map((item) => {
                        const isSelected = selectedReservation?.reservation.id === item.reservation.id

                        return (
                          <button
                            key={item.reservation.id}
                            type="button"
                            onClick={() => setSelectedReservationId(item.reservation.id)}
                            className={cn(
                              "w-full rounded-[24px] border px-4 py-4 text-left transition-colors",
                              isSelected
                                ? "border-terracotta/40 bg-terracotta/5"
                                : "border-sand/70 bg-background hover:bg-cream/40",
                            )}
                          >
                            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                              <div className="space-y-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="font-medium text-espresso">{item.reservation.guest_name}</p>
                                  <Badge className={reservationStatusClassName(item.reservation.status)}>
                                    {reservationStatusLabel(item.reservation.status)}
                                  </Badge>
                                </div>
                                <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                                  <span className="inline-flex items-center gap-2">
                                    <CalendarDays className="h-4 w-4 text-terracotta" />
                                    {formatReservationDate(item.reservation.service_date)}
                                  </span>
                                  <span className="inline-flex items-center gap-2">
                                    <Clock3 className="h-4 w-4 text-terracotta" />
                                    {item.reservation.service_time.slice(0, 5)}
                                  </span>
                                  <span className="inline-flex items-center gap-2">
                                    <Users className="h-4 w-4 text-terracotta" />
                                    {item.reservation.party_size} pax
                                  </span>
                                </div>
                              </div>

                              <div className="text-sm text-muted-foreground">
                                <span className="inline-flex items-center gap-2">
                                  <MapPinned className="h-4 w-4 text-terracotta" />
                                  {item.table_names.length > 0 ? item.table_names.join(", ") : "Sin asignar"}
                                </span>
                              </div>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>

          <div className="xl:sticky xl:top-6 xl:h-[calc(100vh-210px)]">
            <Card className="h-full border-white/80 bg-white/92 shadow-xl shadow-espresso/10">
              {selectedReservation ? (
                <>
                  <CardHeader className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <CardTitle className="font-serif text-3xl text-espresso">
                        {selectedReservation.reservation.guest_name}
                      </CardTitle>
                      <Badge className={reservationStatusClassName(selectedReservation.reservation.status)}>
                        {reservationStatusLabel(selectedReservation.reservation.status)}
                      </Badge>
                    </div>
                    <div className="grid gap-2 text-sm text-muted-foreground">
                      <span className="inline-flex items-center gap-2">
                        <CalendarDays className="h-4 w-4 text-terracotta" />
                        {formatReservationDate(selectedReservation.reservation.service_date)}
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <Clock3 className="h-4 w-4 text-terracotta" />
                        {selectedReservation.reservation.service_time.slice(0, 5)}
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <Users className="h-4 w-4 text-terracotta" />
                        {selectedReservation.reservation.party_size} personas
                      </span>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-5">
                    <div className="space-y-3">
                      <p className="text-sm font-medium text-espresso">Mesas asignadas</p>
                      <div className="flex flex-wrap gap-2">
                        {selectedReservation.table_names.length === 0 && selectableTables.length === 0 ? (
                          <p className="text-sm text-muted-foreground">Sin mesas asignadas.</p>
                        ) : null}
                        {selectableTables.map((table) => (
                          <Button
                            key={table.id}
                            type="button"
                            variant="outline"
                            disabled={isReadOnly}
                            onClick={() => toggleTable(table.id)}
                            className={cn(
                              draftTableIds.includes(table.id) &&
                                "border-terracotta bg-terracotta/10 text-terracotta",
                            )}
                          >
                            {table.name}
                            {!table.is_active ? " (inactiva)" : ""}
                          </Button>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Si necesitas mas de una mesa, puedes seleccionar varias.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <p className="text-sm font-medium text-espresso">Notas internas</p>
                      <Textarea
                        value={draftNotes}
                        readOnly={isReadOnly}
                        onChange={(event) => setDraftNotes(event.target.value)}
                        placeholder="Alergias, observaciones de servicio, cambios internos..."
                        className="min-h-[140px]"
                      />
                    </div>

                    <div className="rounded-[24px] border border-sand/70 bg-cream/60 p-4 text-sm text-muted-foreground">
                      <p className="font-medium text-espresso">Contacto</p>
                      <p className="mt-2">{selectedReservation.reservation.guest_email}</p>
                      <p>{selectedReservation.reservation.guest_phone ?? "Sin telefono cargado"}</p>
                      {selectedReservation.reservation.special_requests ? (
                        <div className="mt-3 inline-flex items-start gap-2">
                          <MessageSquareMore className="mt-0.5 h-4 w-4 text-terracotta" />
                          <span>{selectedReservation.reservation.special_requests}</span>
                        </div>
                      ) : null}
                    </div>

                    {!isReadOnly ? (
                      <div className="space-y-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Button
                            onClick={() => void handleSave("confirmed")}
                            disabled={isSaving || draftTableIds.length === 0}
                            className="bg-olive text-ivory hover:bg-olive/90"
                          >
                            Confirmar
                          </Button>
                          <Button
                            variant="outline"
                            onClick={() => void handleSave("cancelled")}
                            disabled={isSaving}
                            className="border-red-300 text-red-700 hover:bg-red-50"
                          >
                            Cancelar
                          </Button>
                        </div>
                        <Button
                          variant="outline"
                          onClick={() => void handleSave()}
                          disabled={isSaving}
                          className="w-full"
                        >
                          Guardar notas y mesas
                        </Button>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        Las reservas pasadas quedan disponibles solo para consulta.
                      </p>
                    )}
                  </CardContent>
                </>
              ) : (
                <CardContent className="space-y-3 p-6 text-sm text-muted-foreground">
                  <p className="font-medium text-espresso">No hay reservas para mostrar</p>
                  <p>Usa el buscador o crea una reserva manual desde el boton superior.</p>
                </CardContent>
              )}
            </Card>
          </div>
        </div>
      </div>

      <Dialog open={isComposerOpen} onOpenChange={setIsComposerOpen}>
        <DialogContent className="max-w-3xl rounded-[28px] border-white/80 bg-white/98 p-0 shadow-2xl shadow-espresso/15">
          <DialogHeader className="border-b border-sand/60 px-6 py-5">
            <DialogTitle className="font-serif text-3xl text-espresso">Agregar reserva manual</DialogTitle>
            <DialogDescription>
              Ideal para reservas tomadas por WhatsApp o telefono. Primero eliges fecha y horario disponibles, y despues asignas mesa.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 px-6 py-5">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <p className="text-sm font-medium text-espresso">Dia</p>
                <Input
                  type="date"
                  value={composerDraft.serviceDate}
                  onChange={(event) =>
                    setComposerDraft((current) => ({
                      ...current,
                      serviceDate: event.target.value,
                      serviceTime: "",
                      tableIds: [],
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium text-espresso">Personas</p>
                <Input
                  type="number"
                  min={1}
                  max={20}
                  value={composerDraft.partySize}
                  onChange={(event) =>
                    setComposerDraft((current) => ({
                      ...current,
                      partySize: Math.max(1, Number(event.target.value) || 1),
                      serviceTime: "",
                      tableIds: [],
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium text-espresso">Horario</p>
                <select
                  value={composerDraft.serviceTime}
                  onChange={(event) =>
                    setComposerDraft((current) => ({
                      ...current,
                      serviceTime: event.target.value,
                      tableIds: [],
                    }))
                  }
                  className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground"
                >
                  <option value="">Elegir horario</option>
                  {(composerData?.slots ?? [])
                    .filter((slot) => slot.available)
                    .map((slot) => (
                      <option key={slot.time} value={slot.time}>
                        {slot.time}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium text-espresso">Mesas disponibles</p>
                <span className="text-xs text-muted-foreground">
                  {composerMode === "adjacent_combination" ? "Puedes seleccionar varias." : "Solo una mesa por reserva."}
                </span>
              </div>
              <div className="flex min-h-14 flex-wrap gap-2 rounded-[22px] border border-sand/70 bg-cream/45 p-3">
                {isLoadingComposer ? (
                  <p className="text-sm text-muted-foreground">Cargando disponibilidad...</p>
                ) : composerDraft.serviceTime ? (
                  composerData?.tables.length ? (
                    composerData.tables.map((table) => (
                      <Button
                        key={table.id}
                        type="button"
                        variant="outline"
                        onClick={() => toggleComposerTable(table.id)}
                        className={cn(
                          composerDraft.tableIds.includes(table.id) &&
                            "border-terracotta bg-terracotta/10 text-terracotta",
                        )}
                      >
                        {table.name} · {table.seats_max} pax
                      </Button>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">No quedan mesas libres para ese horario.</p>
                  )
                ) : (
                  <p className="text-sm text-muted-foreground">Elige primero un horario para ver las mesas disponibles.</p>
                )}
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <p className="text-sm font-medium text-espresso">Nombre</p>
                <Input
                  value={composerDraft.guestName}
                  onChange={(event) =>
                    setComposerDraft((current) => ({ ...current, guestName: event.target.value }))
                  }
                  placeholder="Luciano"
                />
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium text-espresso">Telefono / WhatsApp</p>
                <Input
                  value={composerDraft.guestPhone}
                  onChange={(event) =>
                    setComposerDraft((current) => ({ ...current, guestPhone: event.target.value }))
                  }
                  placeholder="+54 11 ..."
                />
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium text-espresso">Email (opcional)</p>
                <Input
                  value={composerDraft.guestEmail}
                  onChange={(event) =>
                    setComposerDraft((current) => ({ ...current, guestEmail: event.target.value }))
                  }
                  placeholder="cliente@email.com"
                />
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium text-espresso">Notas de servicio</p>
                <Input
                  value={composerDraft.specialRequests}
                  onChange={(event) =>
                    setComposerDraft((current) => ({ ...current, specialRequests: event.target.value }))
                  }
                  placeholder="Cumpleaños, alergias, etc."
                />
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium text-espresso">Notas internas</p>
              <Textarea
                value={composerDraft.internalNotes}
                onChange={(event) =>
                  setComposerDraft((current) => ({ ...current, internalNotes: event.target.value }))
                }
                className="min-h-[110px]"
                placeholder="Origen WhatsApp, pedido especial, seguimiento interno..."
              />
            </div>

            {composerError ? (
              <div className="rounded-[18px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {composerError}
              </div>
            ) : null}
          </div>

          <DialogFooter className="border-t border-sand/60 px-6 py-5">
            <Button variant="outline" onClick={() => setIsComposerOpen(false)}>
              Cerrar
            </Button>
            <Button
              onClick={() => void handleCreateReservation()}
              disabled={isSaving || isLoadingComposer}
              className="bg-terracotta text-ivory hover:bg-copper"
            >
              Crear reserva
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
