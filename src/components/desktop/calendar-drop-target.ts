import { clampGridMinutes, minutesFromGridOffsetY } from "../../lib/calendar-views"

export type CalendarDropZone = "all-day" | "time"

export type CalendarDropTarget = {
  dayKey: string
  zone: CalendarDropZone
  startMin?: number
}

function readDayKey(el: Element | null): string | null {
  const node = el?.closest("[data-calendar-day]")
  if (!node || !(node instanceof HTMLElement)) return null
  const dayKey = node.dataset.calendarDay?.trim()
  return dayKey || null
}

function readZone(el: Element | null): CalendarDropZone | null {
  const node = el?.closest("[data-calendar-drop]")
  if (!node || !(node instanceof HTMLElement)) return null
  const zone = node.dataset.calendarDrop
  if (zone === "all-day" || zone === "time") return zone
  return null
}

export function resolveCalendarDropTarget(
  clientX: number,
  clientY: number,
): CalendarDropTarget | null {
  const stack = document.elementsFromPoint(clientX, clientY)

  for (const el of stack) {
    const dayKey = readDayKey(el)
    const zone = readZone(el)
    if (!dayKey || !zone) continue

    if (zone === "all-day") {
      return { dayKey, zone }
    }

    const grid = el.closest('[data-calendar-drop="time"]')
    if (!grid || !(grid instanceof HTMLElement)) return { dayKey, zone }
    const rect = grid.getBoundingClientRect()
    const startMin = minutesFromGridOffsetY(clientY - rect.top, rect.height)
    return { dayKey, zone, startMin: clampGridMinutes(startMin) }
  }

  return null
}