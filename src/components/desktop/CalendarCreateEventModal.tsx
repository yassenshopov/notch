import { useEffect, useMemo, useState } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion } from "motion/react"
import { Clock, X } from "lucide-react"
import type { ClockFormat } from "../../config/settings"
import {
  formatEventSchedule,
  type CalendarEvent,
  type CalendarSource,
  type CreateCalendarEventInput,
} from "../../lib/calendar"
import { localDateTimeFromDayAndMinutes } from "../../lib/calendar-views"
import { notchUi } from "../../lib/island-motion"
import { formatClock } from "../../lib/utils"
import { CalendarActiveCalendarPicker } from "./CalendarActiveCalendarPicker"

export type CalendarCreateDraft = {
  dayKey: string
  startMin: number
  endMin: number
}

type Props = {
  open: boolean
  draft: CalendarCreateDraft | null
  calendars: CalendarSource[]
  defaultCalendarId: string | null
  clockFormat: ClockFormat
  onClose: () => void
  onSave: (input: CreateCalendarEventInput) => void
}

export function CalendarCreateEventModal({
  open,
  draft,
  calendars,
  defaultCalendarId,
  clockFormat,
  onClose,
  onSave,
}: Props) {
  const [title, setTitle] = useState("")
  const [calendarId, setCalendarId] = useState("")
  const [error, setError] = useState<string | null>(null)

  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, [])

  const previewEvent = useMemo((): CalendarEvent | null => {
    if (!draft) return null
    const start = localDateTimeFromDayAndMinutes(draft.dayKey, draft.startMin)
    const end = localDateTimeFromDayAndMinutes(draft.dayKey, draft.endMin)
    return {
      id: "draft",
      summary: title.trim() || "(No title)",
      start,
      end,
      allDay: false,
      location: null,
      joinUrl: null,
    }
  }, [draft, title])

  useEffect(() => {
    if (!open) return
    setTitle("")
    setError(null)
    const preferred =
      defaultCalendarId && calendars.some((c) => c.id === defaultCalendarId)
        ? defaultCalendarId
        : calendars[0]?.id ?? ""
    setCalendarId(preferred)
  }, [open, draft, calendars, defaultCalendarId])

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

  const save = () => {
    if (!draft) return
    const summary = title.trim()
    if (!summary) {
      setError("Add a title")
      return
    }
    if (!calendarId) {
      setError("Pick a calendar")
      return
    }
    setError(null)
    onSave({
      calendarId,
      summary,
      start: localDateTimeFromDayAndMinutes(draft.dayKey, draft.startMin),
      end: localDateTimeFromDayAndMinutes(draft.dayKey, draft.endMin),
      timeZone,
    })
    onClose()
  }

  if (!open || !draft) return null

  const schedule = previewEvent ? formatEventSchedule(previewEvent, clockFormat) : ""
  const timeOnly = previewEvent
    ? `${formatClock(previewEvent.start, clockFormat)} – ${formatClock(previewEvent.end, clockFormat)}`
    : ""

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[225] flex items-center justify-center bg-black/40 p-5 backdrop-blur-sm dark:bg-black/55"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={notchUi}
          onClick={onClose}
          role="presentation"
        >
          <motion.div
            className="flex w-full max-w-md flex-col overflow-hidden rounded-2xl border border-black/10 bg-[#f7f7f5] shadow-2xl dark:border-white/10 dark:bg-[#161616]"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={notchUi}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="calendar-create-title"
          >
            <div className="flex items-center justify-between border-b border-black/8 px-6 py-4 dark:border-white/10">
              <h2
                id="calendar-create-title"
                className="text-[16px] font-semibold tracking-tight text-black/90 dark:text-white/95"
              >
                New event
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="rounded-full p-1.5 text-black/45 hover:bg-black/5 dark:text-white/45 dark:hover:bg-white/10"
              >
                <X className="size-4" />
              </button>
            </div>

            <motion.div className="space-y-5 px-6 py-5" layout>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Add title"
                autoFocus
                className="w-full border-0 bg-transparent text-[20px] font-semibold tracking-tight text-black/90 placeholder:text-black/30 focus:outline-none dark:text-white/95 dark:placeholder:text-white/30"
                onKeyDown={(e) => {
                  if (e.key === "Enter") save()
                }}
              />

              <div className="flex gap-4 text-[13px] text-black/80 dark:text-white/85">
                <Clock className="mt-0.5 size-4 shrink-0 text-black/40 dark:text-white/40" />
                <div>
                  <p>{schedule}</p>
                  <p className="mt-0.5 text-[12px] tabular-nums text-black/45 dark:text-white/45">
                    {timeOnly}
                  </p>
                </div>
              </div>

              {calendars.length > 0 ? (
                <div className="block">
                  <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-black/40 dark:text-white/40">
                    Calendar
                  </span>
                  <CalendarActiveCalendarPicker
                    calendars={calendars}
                    value={calendarId}
                    onChange={setCalendarId}
                  />
                </div>
              ) : (
                <p className="text-[12px] text-black/45 dark:text-white/45">
                  Turn on at least one calendar in the sidebar to create events.
                </p>
              )}

              {error ? <p className="text-[12px] text-red-500">{error}</p> : null}
            </motion.div>

            <div className="flex justify-end gap-2 border-t border-black/8 px-6 py-4 dark:border-white/10">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full px-4 py-2 text-[13px] font-semibold text-black/55 hover:bg-black/5 dark:text-white/55 dark:hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={save}
                className="rounded-full bg-[#1a73e8] px-4 py-2 text-[13px] font-semibold text-white"
              >
                Save
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}