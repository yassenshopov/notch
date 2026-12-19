import type { CalendarEvent } from "../../lib/calendar"
import { eventsOnDay } from "../../lib/calendar"
import { eventsForDay } from "../../lib/calendar-views"
import type { CalendarScheduleDragPreview } from "./useCalendarEventScheduleDrag"

export function layoutEventsForDay(
  events: readonly CalendarEvent[],
  dayKey: string,
  dragPreview: CalendarScheduleDragPreview | null,
): CalendarEvent[] {
  const onDay = eventsForDay([...events], dayKey)
  const withoutDragged = onDay.filter((e) => !dragPreview || e.id !== dragPreview.eventId)
  if (!dragPreview) return withoutDragged

  if (eventsOnDay([dragPreview.snapshot], dayKey).length > 0) {
    return [...withoutDragged, dragPreview.snapshot]
  }
  return withoutDragged
}