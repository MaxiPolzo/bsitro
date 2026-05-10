"use client"

import { ChevronRight, Clock3, Plus, Trash2 } from "lucide-react"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"

export interface WeeklyHoursSegmentForm {
  id?: string
  start_time: string
  end_time: string
}

export interface WeeklyHoursDayForm {
  day_of_week: number
  is_open: boolean
  segments: WeeklyHoursSegmentForm[]
}

export const WEEK_DAYS = [
  { value: 1, label: "Lunes" },
  { value: 2, label: "Martes" },
  { value: 3, label: "Miercoles" },
  { value: 4, label: "Jueves" },
  { value: 5, label: "Viernes" },
  { value: 6, label: "Sabado" },
  { value: 0, label: "Domingo" },
]

export const HALF_HOUR_OPTIONS = Array.from({ length: 48 }, (_, index) => {
  const hours = Math.floor(index / 2)
  const minutes = index % 2 === 0 ? "00" : "30"
  const value = `${hours.toString().padStart(2, "0")}:${minutes}`
  return {
    value,
    label: value,
  }
})

export function makeEmptyDay(dayOfWeek: number): WeeklyHoursDayForm {
  return {
    day_of_week: dayOfWeek,
    is_open: false,
    segments: [],
  }
}

function makeDefaultSegment(): WeeklyHoursSegmentForm {
  return {
    start_time: "19:30",
    end_time: "23:30",
  }
}

function updateDay(
  days: WeeklyHoursDayForm[],
  dayOfWeek: number,
  patch: Partial<WeeklyHoursDayForm>,
) {
  return days.map((day) =>
    day.day_of_week === dayOfWeek ? { ...day, ...patch } : day,
  )
}

function updateSegment(
  days: WeeklyHoursDayForm[],
  dayOfWeek: number,
  segmentIndex: number,
  patch: Partial<WeeklyHoursSegmentForm>,
) {
  return days.map((day) => {
    if (day.day_of_week !== dayOfWeek) {
      return day
    }

    return {
      ...day,
      segments: day.segments.map((segment, index) =>
        index === segmentIndex ? { ...segment, ...patch } : segment,
      ),
    }
  })
}

function formatSegmentsSummary(segments: WeeklyHoursSegmentForm[]) {
  if (segments.length === 0) {
    return "Sin franjas"
  }

  return segments.map((segment) => `${segment.start_time}-${segment.end_time}`).join(" · ")
}

interface WeeklyHoursEditorProps {
  days: WeeklyHoursDayForm[]
  globalDurationMinutes: number
  gracePeriodMinutes: number
  slotIntervalMinutes: number
  isSaving: boolean
  onChangeDays: (days: WeeklyHoursDayForm[]) => void
  onChangeDuration: (minutes: number) => void
  onChangeGracePeriod: (minutes: number) => void
  onChangeSlotInterval: (minutes: number) => void
  onSave: () => Promise<void>
}

export function WeeklyHoursEditor({
  days,
  globalDurationMinutes,
  gracePeriodMinutes,
  slotIntervalMinutes,
  isSaving,
  onChangeDays,
  onChangeDuration,
  onChangeGracePeriod,
  onChangeSlotInterval,
  onSave,
}: WeeklyHoursEditorProps) {
  return (
    <div className="space-y-6">
      <Card className="border-0 shadow-xl">
        <CardHeader className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle className="font-serif text-2xl text-espresso">Horarios semanales</CardTitle>
            <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
              Cada dia puede estar cerrado o tener hasta dos franjas visibles. La ultima reserva se habilita automaticamente hasta una hora antes del cierre.
            </p>
          </div>
          <Button
            onClick={() => void onSave()}
            disabled={isSaving}
            className="bg-terracotta text-ivory hover:bg-copper"
          >
            Guardar horarios
          </Button>
        </CardHeader>
      </Card>

      <Card className="border-0 shadow-lg">
        <CardContent className="grid gap-4 p-6 lg:grid-cols-3">
          <div className="rounded-[24px] border border-sand/70 bg-background p-5">
            <div className="flex items-start gap-4">
              <div className="mt-1 rounded-full bg-terracotta/10 p-2 text-terracotta">
                <Clock3 className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1 space-y-3">
                <div>
                  <p className="text-sm font-medium text-espresso">Duracion general de la reserva</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Se aplica a todas las franjas y define cuando se libera la mesa para el siguiente turno.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Input
                    type="number"
                    min={30}
                    max={480}
                    step={30}
                    value={globalDurationMinutes}
                    onChange={(event) => onChangeDuration(Number(event.target.value))}
                  />
                  <span className="text-sm text-muted-foreground">min</span>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-[24px] border border-sand/70 bg-background p-5">
            <div className="flex items-start gap-4">
              <div className="mt-1 rounded-full bg-terracotta/10 p-2 text-terracotta">
                <Clock3 className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1 space-y-3">
                <div>
                  <p className="text-sm font-medium text-espresso">Tolerancia de llegada</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Si una reserva sigue pendiente pasado este margen, se cancela automaticamente.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Input
                    type="number"
                    min={0}
                    max={240}
                    step={5}
                    value={gracePeriodMinutes}
                    onChange={(event) => onChangeGracePeriod(Number(event.target.value))}
                  />
                  <span className="text-sm text-muted-foreground">min</span>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-[24px] border border-sand/70 bg-background p-5">
            <div className="flex items-start gap-4">
              <div className="mt-1 rounded-full bg-terracotta/10 p-2 text-terracotta">
                <Clock3 className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1 space-y-3">
                <div>
                  <p className="text-sm font-medium text-espresso">Intervalo entre slots</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Define cada cuantos minutos aparece un horario nuevo para reservar.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Input
                    type="number"
                    min={5}
                    max={240}
                    step={5}
                    value={slotIntervalMinutes}
                    onChange={(event) => onChangeSlotInterval(Number(event.target.value))}
                  />
                  <span className="text-sm text-muted-foreground">min</span>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-0 shadow-lg">
        <CardContent className="p-3 md:p-4">
          <Accordion type="single" collapsible className="space-y-3">
            {days.map((day) => {
              const label = WEEK_DAYS.find((item) => item.value === day.day_of_week)?.label ?? "Dia"
              const isOpen = day.is_open && day.segments.length > 0

              return (
                <AccordionItem
                  key={day.day_of_week}
                  value={String(day.day_of_week)}
                  className="rounded-[28px] border border-sand/70 bg-white px-3 md:px-4"
                >
                  <AccordionTrigger className="py-5 no-underline hover:no-underline">
                    <div className="flex flex-1 flex-col gap-3 md:flex-row md:items-center md:justify-between">
                      <div>
                        <h3 className="font-serif text-2xl text-espresso">{label}</h3>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {isOpen ? formatSegmentsSummary(day.segments) : "Cerrado"}
                        </p>
                      </div>
                      <div className="mr-3 flex items-center gap-3">
                        <div
                          className={`rounded-full px-3 py-1 text-xs font-medium uppercase tracking-[0.16em] ${
                            isOpen
                              ? "bg-olive/10 text-olive"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {isOpen ? `${day.segments.length} franja${day.segments.length > 1 ? "s" : ""}` : "Cerrado"}
                        </div>
                        <ChevronRight className="hidden h-4 w-4 text-muted-foreground md:block" />
                      </div>
                    </div>
                  </AccordionTrigger>

                  <AccordionContent className="pb-5">
                    <div className="space-y-5">
                      <div className="flex items-center justify-between rounded-[22px] border border-sand/70 bg-cream/60 px-4 py-3">
                        <div>
                          <p className="text-sm font-medium text-espresso">Abierto este dia</p>
                          <p className="text-xs text-muted-foreground">
                            Si lo activas sin franjas, se crea una franja inicial.
                          </p>
                        </div>
                        <Switch
                          checked={day.is_open}
                          onCheckedChange={(checked) => {
                            onChangeDays(
                              updateDay(days, day.day_of_week, {
                                is_open: checked,
                                segments: checked
                                  ? day.segments.length > 0
                                    ? day.segments
                                    : [makeDefaultSegment()]
                                  : [],
                              }),
                            )
                          }}
                        />
                      </div>

                      {day.is_open ? (
                        <div className="space-y-4">
                          {day.segments.map((segment, index) => (
                            <div
                              key={segment.id ?? `${day.day_of_week}-${index}`}
                              className="rounded-[24px] border border-sand/70 bg-background p-4"
                            >
                              <div className="mb-3 flex items-center justify-between">
                                <div>
                                  <p className="text-sm font-medium text-espresso">
                                    {index === 0 ? "Primera franja" : "Segunda franja"}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    Slots cada {slotIntervalMinutes} minutos.
                                  </p>
                                </div>
                                {index > 0 ? (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-red-600"
                                    onClick={() =>
                                      onChangeDays(
                                        updateDay(days, day.day_of_week, {
                                          segments: day.segments.filter((_, segmentIndex) => segmentIndex !== index),
                                        }),
                                      )
                                    }
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    Quitar
                                  </Button>
                                ) : null}
                              </div>

                              <div className="grid gap-3 md:grid-cols-2">
                                <div>
                                  <p className="mb-2 text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                                    Apertura
                                  </p>
                                  <Select
                                    value={segment.start_time}
                                    onValueChange={(value) =>
                                      onChangeDays(updateSegment(days, day.day_of_week, index, { start_time: value }))
                                    }
                                  >
                                    <SelectTrigger className="w-full">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {HALF_HOUR_OPTIONS.map((option) => (
                                        <SelectItem key={option.value} value={option.value}>
                                          {option.label}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>

                                <div>
                                  <p className="mb-2 text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                                    Cierre
                                  </p>
                                  <Select
                                    value={segment.end_time}
                                    onValueChange={(value) =>
                                      onChangeDays(updateSegment(days, day.day_of_week, index, { end_time: value }))
                                    }
                                  >
                                    <SelectTrigger className="w-full">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {HALF_HOUR_OPTIONS.map((option) => (
                                        <SelectItem key={option.value} value={option.value}>
                                          {option.label}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                              </div>
                            </div>
                          ))}

                          {day.segments.length < 2 ? (
                            <Button
                              variant="outline"
                              onClick={() =>
                                onChangeDays(
                                  updateDay(days, day.day_of_week, {
                                    segments: [...day.segments, makeDefaultSegment()],
                                  }),
                                )
                              }
                            >
                              <Plus className="mr-2 h-4 w-4" />
                              Agregar segunda franja
                            </Button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              )
            })}
          </Accordion>
        </CardContent>
      </Card>
    </div>
  )
}
