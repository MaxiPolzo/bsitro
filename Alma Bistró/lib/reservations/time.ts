import type { TimeString } from "@/lib/types/reservations"

const MINUTES_PER_DAY = 24 * 60

function isInteger(value: number) {
  return Number.isInteger(value)
}

export function parseTimeToMinutes(time: TimeString | string): number {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(time)

  if (!match) {
    throw new Error(`Invalid time string: ${time}`)
  }

  const [, rawHours, rawMinutes, rawSeconds] = match
  const hours = Number(rawHours)
  const minutes = Number(rawMinutes)
  const seconds = rawSeconds ? Number(rawSeconds) : 0

  if (
    !isInteger(hours) ||
    !isInteger(minutes) ||
    !isInteger(seconds) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59 ||
    seconds < 0 ||
    seconds > 59
  ) {
    throw new Error(`Invalid time value: ${time}`)
  }

  if (seconds !== 0) {
    throw new Error(`Second-level precision is not supported: ${time}`)
  }

  return hours * 60 + minutes
}

export function formatMinutesToTime(totalMinutes: number): TimeString {
  if (!Number.isFinite(totalMinutes)) {
    throw new Error(`Invalid minute value: ${totalMinutes}`)
  }

  const normalized = ((Math.trunc(totalMinutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
  const hours = Math.floor(normalized / 60)
  const minutes = normalized % 60

  return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}` as TimeString
}

export function deriveLastSeatingTime(params: {
  startTime: TimeString
  endTime: TimeString
  minutesBeforeEnd?: number
  slotIntervalMinutes?: number
}): TimeString {
  const {
    startTime,
    endTime,
    minutesBeforeEnd = 60,
    slotIntervalMinutes = 30,
  } = params

  if (!Number.isInteger(minutesBeforeEnd) || minutesBeforeEnd < 0) {
    throw new Error(`Invalid last seating buffer: ${minutesBeforeEnd}`)
  }

  if (!Number.isInteger(slotIntervalMinutes) || slotIntervalMinutes <= 0) {
    throw new Error(`Invalid slot interval: ${slotIntervalMinutes}`)
  }

  const startMinutes = parseTimeToMinutes(startTime)
  const endMinutes = parseTimeToMinutes(endTime)
  const alignedEndMinutes =
    Math.ceil(endMinutes / slotIntervalMinutes) * slotIntervalMinutes
  const derivedMinutes = Math.max(startMinutes, alignedEndMinutes - minutesBeforeEnd)

  return formatMinutesToTime(derivedMinutes)
}

export interface BuildSlotTimesInput {
  startTime: TimeString
  endTime?: TimeString
  lastSeatingTime: TimeString
  slotIntervalMinutes: number
}

export function buildSlotTimes({
  startTime,
  endTime,
  lastSeatingTime,
  slotIntervalMinutes,
}: BuildSlotTimesInput): TimeString[] {
  if (!Number.isInteger(slotIntervalMinutes) || slotIntervalMinutes <= 0) {
    throw new Error(`Invalid slot interval: ${slotIntervalMinutes}`)
  }

  const startMinutes = parseTimeToMinutes(startTime)
  const lastSeatingMinutes = parseTimeToMinutes(lastSeatingTime)
  const endMinutes = endTime ? parseTimeToMinutes(endTime) : null

  if (lastSeatingMinutes < startMinutes) {
    return []
  }

  if (endMinutes !== null && endMinutes <= startMinutes) {
    return []
  }

  if (endMinutes !== null && lastSeatingMinutes >= endMinutes) {
    return []
  }

  const slots: TimeString[] = []

  for (let minutes = startMinutes; minutes <= lastSeatingMinutes; minutes += slotIntervalMinutes) {
    slots.push(formatMinutesToTime(minutes))
  }

  return slots
}
