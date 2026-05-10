"use client"

import { useEffect, useMemo, useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { format, isSameDay, startOfDay } from "date-fns"
import { es } from "date-fns/locale"
import {
  AlertCircle,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  MessageSquare,
  Phone,
  User,
  Users,
  Mail,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { buildWhatsAppUrl, RESTAURANT_INFO, MAX_GUESTS } from "@/lib/restaurant-data"

type ReservationStep = "date" | "time" | "guests" | "details" | "success"

interface ReservationData {
  date: Date | null
  time: string
  guests: number
  name: string
  phone: string
  email: string
  notes: string
}

interface AvailabilitySlot {
  date: string
  time: string
  available: boolean
  remaining_capacity: number | null
  remaining_tables: number | null
  reason: string | null
}

interface DailyAvailability {
  date: string
  is_closed: boolean
  slots: AvailabilitySlot[]
}

interface MonthDaySummary {
  date: string
  is_closed: boolean
  has_availability: boolean
  available_slot_count: number
  first_available_time: string | null
}

interface AvailabilityResponse {
  settings: {
    max_party_size: number
    max_online_party_size: number
    min_party_size: number
    capacity_mode: "fixed_tables" | "seat_pool"
  }
  requested_party_size: number | null
  day: DailyAvailability | null
  month: {
    month: string
    requested_party_size: number | null
    days: MonthDaySummary[]
  } | null
}

interface ReservationSuccessPayload {
  reservation: {
    confirmation_code: string
    guest_name: string
    party_size: number
    service_date: string
    service_time: string
  }
}

function toDateKey(date: Date) {
  return format(date, "yyyy-MM-dd")
}

function getMonthKey(date: Date) {
  return format(date, "yyyy-MM")
}

function translateReason(reason: string | null) {
  switch (reason) {
    case "same_day_cutoff":
      return "Ese horario ya pasó el cutoff del mismo día."
    case "insufficient_capacity":
      return "No queda disponibilidad suficiente para esa cantidad de personas."
    case "party_size_out_of_range":
      return "Ese horario no admite esa cantidad de personas."
    case "missing_capacity_config":
      return "Ese horario todavía no tiene capacidad configurada."
    case "unresolved_existing_assignments":
      return "Hay un conflicto de asignación que revisar en admin."
    case "invalid_slot":
      return "Ese horario ya no forma parte de la ventana activa."
    default:
      return "Ese horario no está disponible."
  }
}

export function ReservationSection() {
  const [mounted, setMounted] = useState(false)
  const [step, setStep] = useState<ReservationStep>("date")
  const [currentMonth, setCurrentMonth] = useState<Date | null>(null)
  const [reservation, setReservation] = useState<ReservationData>({
    date: null,
    time: "",
    guests: 2,
    name: "",
    phone: "",
    email: "",
    notes: "",
  })
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null)
  const [isLoadingAvailability, setIsLoadingAvailability] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successPayload, setSuccessPayload] = useState<ReservationSuccessPayload | null>(null)

  const today = useMemo(() => startOfDay(new Date()), [])
  const selectedDateKey = reservation.date ? toDateKey(reservation.date) : null
  const currentMonthKey = currentMonth ? getMonthKey(currentMonth) : null

  useEffect(() => {
    setCurrentMonth(new Date())
    setMounted(true)
  }, [])

  const maxGuests = availability?.settings.max_party_size ?? MAX_GUESTS
  const onlineMaxGuests = availability?.settings.max_online_party_size ?? 10
  const exceedsOnlineLimit = reservation.guests > onlineMaxGuests
  const monthSummaryMap = useMemo(
    () => new Map((availability?.month?.days ?? []).map((day) => [day.date, day])),
    [availability],
  )
  const selectedDayAvailability = availability?.day?.date === selectedDateKey ? availability.day : null

  async function fetchAvailability(targetDate?: string, partySize = reservation.guests) {
    if (!currentMonthKey) {
      return null
    }

    setIsLoadingAvailability(true)
    setError(null)

    try {
      const params = new URLSearchParams({
        month: currentMonthKey,
        partySize: String(partySize),
      })

      if (targetDate) {
        params.set("date", targetDate)
      }

      const response = await fetch(`/api/reservations/availability?${params.toString()}`)
      const payload = await response.json()

      if (!response.ok) {
        throw new Error(payload.error?.message ?? "No se pudo cargar la disponibilidad.")
      }

      setAvailability(payload.data)
      return payload.data as AvailabilityResponse
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "No se pudo cargar la disponibilidad.")
      return null
    } finally {
      setIsLoadingAvailability(false)
    }
  }

  useEffect(() => {
    if (!mounted || !currentMonthKey) {
      return
    }

    const targetDate =
      reservation.date && getMonthKey(reservation.date) === currentMonthKey ? selectedDateKey ?? undefined : undefined

    void fetchAvailability(targetDate, reservation.guests)
  }, [mounted, currentMonthKey, reservation.guests])

  const calendarDays = useMemo(() => {
    if (!currentMonth) return []
    const year = currentMonth.getFullYear()
    const month = currentMonth.getMonth()
    const firstDay = new Date(year, month, 1)
    const lastDay = new Date(year, month + 1, 0)
    const startPadding = (firstDay.getDay() + 6) % 7
    const days: (Date | null)[] = []

    for (let i = 0; i < startPadding; i += 1) {
      days.push(null)
    }

    for (let i = 1; i <= lastDay.getDate(); i += 1) {
      days.push(new Date(year, month, i))
    }

    return days
  }, [currentMonth])

  async function handleDateSelect(date: Date) {
    const dateKey = toDateKey(date)
    const summary = monthSummaryMap.get(dateKey)

    if (!summary?.has_availability) {
      return
    }

    setReservation((prev) => ({ ...prev, date, time: "" }))
    setStep("time")

    await fetchAvailability(dateKey, reservation.guests)
  }

  function handleTimeSelect(time: string) {
    setReservation((prev) => ({ ...prev, time }))
    setStep("guests")
  }

  async function handleGuestsSelect(guests: number) {
    setReservation((prev) => ({ ...prev, guests }))

    if (!selectedDateKey) {
      setStep("details")
      return
    }

    const nextAvailability = await fetchAvailability(selectedDateKey, guests)
    const slotStillAvailable = nextAvailability?.day?.slots.find(
      (slot) => slot.time === reservation.time && slot.available,
    )

    if (reservation.time && !slotStillAvailable) {
      setReservation((prev) => ({ ...prev, guests, time: "" }))
      setStep("time")
      setError("La cantidad de personas cambió la disponibilidad. Elegí nuevamente un horario.")
      return
    }

    if (guests > onlineMaxGuests) {
      setStep("details")
      return
    }

    setStep("details")
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()

    if (!selectedDateKey) {
      setError("Seleccioná una fecha antes de confirmar la reserva.")
      return
    }

    setIsSubmitting(true)
    setError(null)

    try {
      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDateKey,
          time: reservation.time,
          partySize: reservation.guests,
          guestName: reservation.name,
          guestEmail: reservation.email,
          guestPhone: reservation.phone,
          specialRequests: reservation.notes,
        }),
      })
      const payload = await response.json()

      if (!response.ok) {
        throw new Error(payload.error?.message ?? "No se pudo crear la reserva.")
      }

      setSuccessPayload(payload.data)
      setStep("success")
      await fetchAvailability(selectedDateKey, reservation.guests)
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "No se pudo crear la reserva.")
    } finally {
      setIsSubmitting(false)
    }
  }

  function resetReservation() {
    setReservation({
      date: null,
      time: "",
      guests: 2,
      name: "",
      phone: "",
      email: "",
      notes: "",
    })
    setSuccessPayload(null)
    setError(null)
    setStep("date")
    if (currentMonthKey) {
      void fetchAvailability(undefined, 2)
    }
  }

  return (
    <section id="reservar" className="py-24 lg:py-32 bg-gradient-to-b from-cream to-sand/30">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <Badge variant="outline" className="mb-4 border-terracotta/30 text-terracotta">
            Reservaciones
          </Badge>
          <h2 className="font-serif text-4xl md:text-5xl lg:text-6xl font-bold text-espresso text-balance">
            Reserva tu
            <br />
            <span className="text-terracotta">experiencia</span>
          </h2>
          <p className="mt-6 text-lg text-muted-foreground max-w-2xl mx-auto">
            Asegura tu mesa y prepárate para una velada inolvidable.
            La disponibilidad ahora responde a la capacidad real definida en el panel de admin.
          </p>
        </motion.div>

        {error ? (
          <div className="max-w-4xl mx-auto mb-6 rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="max-w-4xl mx-auto"
        >
          <Card className="border-0 shadow-2xl shadow-espresso/10 overflow-hidden">
            <CardContent className="p-0">
              <div className="bg-cream p-6 border-b border-sand">
                <div className="flex items-center justify-between max-w-md mx-auto">
                  {[
                    { key: "date", icon: CalendarDays, label: "Fecha" },
                    { key: "time", icon: Clock, label: "Hora" },
                    { key: "guests", icon: Users, label: "Personas" },
                    { key: "details", icon: User, label: "Datos" },
                  ].map((item, index) => {
                    const Icon = item.icon
                    const stepOrder = ["date", "time", "guests", "details", "success"]
                    const currentIndex = stepOrder.indexOf(step)
                    const stepIndex = stepOrder.indexOf(item.key)
                    const isCompleted = stepIndex < currentIndex
                    const isCurrent = item.key === step

                    return (
                      <div key={item.key} className="flex items-center">
                        <div className="flex flex-col items-center">
                          <div
                            className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${
                              isCompleted
                                ? "bg-terracotta text-ivory"
                                : isCurrent
                                  ? "bg-terracotta/20 text-terracotta border-2 border-terracotta"
                                  : "bg-sand/50 text-muted-foreground"
                            }`}
                          >
                            {isCompleted ? <Check className="w-5 h-5" /> : <Icon className="w-5 h-5" />}
                          </div>
                          <span className="mt-2 text-xs font-medium text-muted-foreground">
                            {item.label}
                          </span>
                        </div>
                        {index < 3 ? (
                          <div
                            className={`w-8 md:w-16 h-0.5 mx-2 mb-6 ${
                              isCompleted ? "bg-terracotta" : "bg-sand"
                            }`}
                          />
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="p-8">
                <AnimatePresence mode="wait">
                  {step === "date" ? (
                    <motion.div
                      key="date"
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      transition={{ duration: 0.3 }}
                    >
                      <h3 className="font-serif text-2xl font-bold text-espresso mb-3 text-center">
                        Seleccioná una fecha
                      </h3>
                      <p className="text-center text-sm text-muted-foreground mb-6">
                        Consultando disponibilidad real para {reservation.guests} persona{reservation.guests > 1 ? "s" : ""}.
                      </p>

                      {!mounted || !currentMonth ? (
                        <div className="h-[400px] flex items-center justify-center text-muted-foreground">
                          Cargando calendario...
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between mb-6">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                setCurrentMonth(
                                  new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1),
                                )
                              }
                              disabled={
                                currentMonth.getMonth() === today.getMonth() &&
                                currentMonth.getFullYear() === today.getFullYear()
                              }
                            >
                              <ChevronLeft className="w-5 h-5" />
                            </Button>
                            <span className="font-serif text-xl font-semibold text-espresso capitalize">
                              {format(currentMonth, "MMMM yyyy", { locale: es })}
                            </span>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                setCurrentMonth(
                                  new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1),
                                )
                              }
                            >
                              <ChevronRight className="w-5 h-5" />
                            </Button>
                          </div>

                          <div className="grid grid-cols-7 gap-2 mb-6">
                            {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((day) => (
                              <div
                                key={day}
                                className="text-center text-sm font-medium text-muted-foreground py-2"
                              >
                                {day}
                              </div>
                            ))}
                            {calendarDays.map((date, index) => {
                              if (!date) {
                                return <div key={`empty-${index}`} />
                              }

                              const dateKey = toDateKey(date)
                              const summary = monthSummaryMap.get(dateKey)
                              const selectable = Boolean(summary?.has_availability)
                              const closed = Boolean(summary?.is_closed)
                              const unavailable =
                                summary !== undefined && !summary.has_availability && !summary.is_closed
                              const selected = reservation.date && isSameDay(date, reservation.date)

                              return (
                                <button
                                  key={date.toISOString()}
                                  onClick={() => void handleDateSelect(date)}
                                  disabled={!selectable || isLoadingAvailability}
                                  className={`
                                    relative aspect-square rounded-lg flex items-center justify-center text-sm font-medium transition-all
                                    ${selected
                                      ? "bg-terracotta text-ivory"
                                      : selectable
                                        ? "hover:bg-terracotta/10 text-espresso"
                                        : "text-muted-foreground/40 cursor-not-allowed"}
                                    ${unavailable ? "bg-red-50" : ""}
                                    ${closed ? "bg-gray-100" : ""}
                                  `}
                                >
                                  {date.getDate()}
                                  {unavailable ? (
                                    <span className="absolute -top-1 -right-1 w-2 h-2 bg-destructive rounded-full" />
                                  ) : null}
                                </button>
                              )
                            })}
                          </div>

                          <div className="flex flex-wrap gap-4 justify-center text-xs text-muted-foreground">
                            <div className="flex items-center gap-2">
                              <div className="w-3 h-3 rounded-full bg-terracotta" />
                              <span>Seleccionado</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="w-3 h-3 rounded-full bg-destructive" />
                              <span>Completo o sin capacidad</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="w-3 h-3 rounded-full bg-gray-300" />
                              <span>Cerrado</span>
                            </div>
                          </div>
                        </>
                      )}
                    </motion.div>
                  ) : null}

                  {step === "time" ? (
                    <motion.div
                      key="time"
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      transition={{ duration: 0.3 }}
                    >
                      <Button variant="ghost" className="mb-4" onClick={() => setStep("date")}>
                        <ChevronLeft className="w-4 h-4 mr-2" />
                        Volver
                      </Button>

                      <h3 className="font-serif text-2xl font-bold text-espresso mb-2 text-center">
                        Elegí tu horario
                      </h3>
                      <p className="text-center text-muted-foreground mb-8">
                        {reservation.date
                          ? format(reservation.date, "EEEE d 'de' MMMM", { locale: es })
                          : "Elegí primero una fecha"}
                      </p>

                      {isLoadingAvailability ? (
                        <div className="text-center text-muted-foreground py-10">
                          Cargando horarios disponibles...
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {(selectedDayAvailability?.slots ?? []).map((slot) => (
                            <button
                              key={slot.time}
                              onClick={() => handleTimeSelect(slot.time)}
                              disabled={!slot.available}
                              title={slot.available ? "Disponible" : translateReason(slot.reason)}
                              className={`
                                py-4 px-6 rounded-xl font-medium transition-all
                                ${reservation.time === slot.time
                                  ? "bg-terracotta text-ivory"
                                  : slot.available
                                    ? "bg-sand/50 hover:bg-terracotta/10 text-espresso"
                                    : "bg-gray-100 text-muted-foreground/50 cursor-not-allowed"}
                              `}
                            >
                              {slot.time.slice(0, 5)}
                            </button>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  ) : null}

                  {step === "guests" ? (
                    <motion.div
                      key="guests"
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      transition={{ duration: 0.3 }}
                    >
                      <Button variant="ghost" className="mb-4" onClick={() => setStep("time")}>
                        <ChevronLeft className="w-4 h-4 mr-2" />
                        Volver
                      </Button>

                      <h3 className="font-serif text-2xl font-bold text-espresso mb-2 text-center">
                        ¿Cuántas personas?
                      </h3>
                      <p className="text-center text-muted-foreground mb-8">
                        Online hasta {onlineMaxGuests} personas. Si necesitan más lugares, los coordinamos por WhatsApp o teléfono.
                      </p>

                      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
                        {Array.from({ length: maxGuests }, (_, index) => index + 1).map((num) => (
                          <button
                            key={num}
                            onClick={() => void handleGuestsSelect(num)}
                            className={`
                              py-4 rounded-xl font-medium transition-all
                              ${reservation.guests === num
                                ? "bg-terracotta text-ivory"
                                : "bg-sand/50 hover:bg-terracotta/10 text-espresso"}
                            `}
                          >
                            {num}
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  ) : null}

                  {step === "details" ? (
                    <motion.div
                      key="details"
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      transition={{ duration: 0.3 }}
                    >
                      <Button variant="ghost" className="mb-4" onClick={() => setStep("guests")}>
                        <ChevronLeft className="w-4 h-4 mr-2" />
                        Volver
                      </Button>

                      <h3 className="font-serif text-2xl font-bold text-espresso mb-6 text-center">
                        Tus datos de contacto
                      </h3>

                      <div className="bg-cream rounded-xl p-4 mb-8 flex flex-wrap gap-4 justify-center">
                        <div className="flex items-center gap-2 text-sm">
                          <CalendarDays className="w-4 h-4 text-terracotta" />
                          <span className="capitalize">
                            {reservation.date && format(reservation.date, "EEE d MMM", { locale: es })}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-sm">
                          <Clock className="w-4 h-4 text-terracotta" />
                          <span>{reservation.time.slice(0, 5)}hs</span>
                        </div>
                        <div className="flex items-center gap-2 text-sm">
                          <Users className="w-4 h-4 text-terracotta" />
                          <span>{reservation.guests} personas</span>
                        </div>
                      </div>

                      {exceedsOnlineLimit ? (
                        <div className="rounded-3xl border border-terracotta/30 bg-cream p-6 text-left">
                          <h4 className="font-serif text-2xl text-espresso">
                            Grupo grande, coordinación directa
                          </h4>
                          <p className="mt-3 text-muted-foreground">
                            Para grupos de más de {onlineMaxGuests} personas, contactanos por WhatsApp o teléfono para coordinar la reserva.
                          </p>
                          <div className="mt-6 flex flex-wrap gap-3">
                            <Button asChild className="bg-terracotta text-ivory hover:bg-copper">
                              <a href={`tel:${RESTAURANT_INFO.phone}`}>
                                <Phone className="mr-2 h-4 w-4" />
                                Llamar
                              </a>
                            </Button>
                            <Button asChild variant="outline" className="border-terracotta text-terracotta">
                              <a href={buildWhatsAppUrl(RESTAURANT_INFO.phone)} target="_blank" rel="noreferrer">
                                <MessageSquare className="mr-2 h-4 w-4" />
                                WhatsApp
                              </a>
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <form onSubmit={handleSubmit} className="space-y-6">
                          <FieldGroup>
                            <Field>
                              <FieldLabel htmlFor="name">Nombre completo *</FieldLabel>
                              <div className="relative">
                                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                                <Input
                                  id="name"
                                  required
                                  value={reservation.name}
                                  onChange={(event) =>
                                    setReservation((prev) => ({ ...prev, name: event.target.value }))
                                  }
                                  className="pl-10"
                                  placeholder="Tu nombre"
                                />
                              </div>
                            </Field>

                            <div className="grid sm:grid-cols-2 gap-4">
                              <Field>
                                <FieldLabel htmlFor="phone">Teléfono / WhatsApp *</FieldLabel>
                                <div className="relative">
                                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                                  <Input
                                    id="phone"
                                    type="tel"
                                    required
                                    value={reservation.phone}
                                    onChange={(event) =>
                                      setReservation((prev) => ({ ...prev, phone: event.target.value }))
                                    }
                                    className="pl-10"
                                    placeholder="+54 11 1234-5678"
                                  />
                                </div>
                              </Field>

                              <Field>
                                <FieldLabel htmlFor="email">Email *</FieldLabel>
                                <div className="relative">
                                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                                  <Input
                                    id="email"
                                    type="email"
                                    required
                                    value={reservation.email}
                                    onChange={(event) =>
                                      setReservation((prev) => ({ ...prev, email: event.target.value }))
                                    }
                                    className="pl-10"
                                    placeholder="tu@email.com"
                                  />
                                </div>
                              </Field>
                            </div>

                            <Field>
                              <FieldLabel htmlFor="notes">Notas especiales (opcional)</FieldLabel>
                              <div className="relative">
                                <MessageSquare className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                                <Textarea
                                  id="notes"
                                  value={reservation.notes}
                                  onChange={(event) =>
                                    setReservation((prev) => ({ ...prev, notes: event.target.value }))
                                  }
                                  className="pl-10 min-h-[100px]"
                                  placeholder="Alergias, celebración especial, preferencia de mesa..."
                                />
                              </div>
                            </Field>
                          </FieldGroup>

                          <Button
                            type="submit"
                            disabled={isSubmitting}
                            className="w-full bg-terracotta hover:bg-copper text-ivory py-6 text-lg font-medium"
                          >
                            {isSubmitting ? "Confirmando..." : "Confirmar Reserva"}
                          </Button>
                        </form>
                      )}
                    </motion.div>
                  ) : null}

                  {step === "success" ? (
                    <motion.div
                      key="success"
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.4 }}
                      className="text-center py-8"
                    >
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ delay: 0.2, type: "spring" }}
                        className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6"
                      >
                        <Check className="w-10 h-10 text-green-600" />
                      </motion.div>

                      <h3 className="font-serif text-3xl font-bold text-espresso mb-4">
                        ¡Reserva recibida!
                      </h3>

                      <p className="text-muted-foreground mb-8 max-w-md mx-auto">
                        Tu solicitud fue creada con éxito. Código de confirmación:
                        <span className="font-semibold text-espresso"> {successPayload?.reservation.confirmation_code}</span>
                      </p>

                      <div className="bg-cream rounded-xl p-6 max-w-sm mx-auto mb-8">
                        <h4 className="font-semibold text-espresso mb-4">Resumen de tu reserva</h4>
                        <div className="space-y-2 text-sm">
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Fecha</span>
                            <span className="font-medium capitalize">
                              {reservation.date &&
                                format(reservation.date, "EEEE d 'de' MMMM", { locale: es })}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Hora</span>
                            <span className="font-medium">{reservation.time.slice(0, 5)}hs</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Personas</span>
                            <span className="font-medium">{reservation.guests}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Nombre</span>
                            <span className="font-medium">{successPayload?.reservation.guest_name}</span>
                          </div>
                        </div>
                      </div>

                      <Button
                        variant="outline"
                        onClick={resetReservation}
                        className="border-terracotta text-terracotta hover:bg-terracotta hover:text-ivory"
                      >
                        Hacer otra reserva
                      </Button>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="mt-12 text-center"
        >
          <p className="text-muted-foreground">
            ¿Preferís reservar por teléfono?{" "}
            <a href={`tel:${RESTAURANT_INFO.phone}`} className="text-terracotta hover:underline font-medium">
              {RESTAURANT_INFO.phone}
            </a>
          </p>
          <p className="text-sm text-muted-foreground mt-2 flex items-center justify-center gap-2">
            <AlertCircle className="w-4 h-4" />
            Para grupos de más de {onlineMaxGuests} personas, contactanos directamente.
          </p>
        </motion.div>
      </div>
    </section>
  )
}
