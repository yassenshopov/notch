import { useEffect, useMemo } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion } from "motion/react"
import { X } from "lucide-react"
import type { ClockFormat } from "../../config/settings"
import type { CalendarEvent } from "../../lib/calendar"
import { allDayEventsForDay, eventsForDay } from "../../lib/calendar-views"
import { notchUi } from "../../lib/island-motion"
import { CalendarEventRow } from "../CalendarEventRow"

type Props = {
  dayKey: string | null
  open: boolean
  events: CalendarEvent[]
  clockFormat: ClockFormat
  onClose: () => void
  onSelectEvent: (eventId: string) => void
  onEventContextMenu?: (event: CalendarEvent, clientX: number, clientY: number) => void
}

function formatDayHeading(dayKey: string) {
  const d = new Date(`${dayKey}T12:00:00`)
  return d.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  })
}

export function CalendarDayDialog({
  dayKey,
  open,
  events,
  clockFormat,
  onClose,
  onSelectEvent,
  onEventContextMenu,
}: Props) {
  const heading = dayKey ? formatDayHeading(dayKey) : ""

  const allDay = useMemo(
    () => (dayKey ? allDayEventsForDay(events, dayKey) : []),
    [dayKey, events],
  )
  const timed = useMemo(() => {
    if (!dayKey) return []
    const all = eventsForDay(events, dayKey)
    return all.filter((e) => !e.allDay)
  }, [dayKey, events])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  if (!open || !dayKey) return null

  const empty = allDay.length === 0 && timed.length === 0

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[218] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm dark:bg-black/55"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={notchUi}
          onClick={onClose}
          role="presentation"
        >
          <motion.div
            className="flex max-h-[min(36rem,90vh)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-black/10 bg-[#f7f7f5] shadow-2xl dark:border-white/10 dark:bg-[#161616]"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={notchUi}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="calendar-day-dialog-title"
          >
            <div className="flex items-start gap-3 border-b border-black/8 px-5 py-4 dark:border-white/10">
              <h2
                id="calendar-day-dialog-title"
                className="min-w-0 flex-1 text-[17px] font-semibold leading-snug tracking-tight text-black/90 dark:text-white/95"
              >
                {heading}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="shrink-0 rounded-full p-1.5 text-black/45 hover:bg-black/5 dark:text-white/45 dark:hover:bg-white/10"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="notch-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4">
              {empty ? (
                <p className="text-[13px] text-black/45 dark:text-white/45">No events this day.</p>
              ) : (
                <ul className="space-y-2">
                  {allDay.map((event) => (
                    <CalendarEventRow
                      key={event.id}
                      event={event}
                      clockFormat={clockFormat}
                      onSelect={() => onSelectEvent(event.id)}
                      onContextMenu={
                        onEventContextMenu
                          ? (x, y) => onEventContextMenu(event, x, y)
                          : undefined
                      }
                    />
                  ))}
                  {timed.map((event) => (
                    <CalendarEventRow
                      key={event.id}
                      event={event}
                      clockFormat={clockFormat}
                      onSelect={() => onSelectEvent(event.id)}
                      onContextMenu={
                        onEventContextMenu
                          ? (x, y) => onEventContextMenu(event, x, y)
                          : undefined
                      }
                    />
                  ))}
                </ul>
              )}
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}