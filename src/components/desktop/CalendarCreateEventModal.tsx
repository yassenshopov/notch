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
import { normalizedEventRangeFromDay } from "../../lib/calendar-views"
import { usePeopleOptional } from "../../context/PeopleContext"
import { notchUi } from "../../lib/island-motion"
import { formatClock } from "../../lib/utils"
import { CalendarActiveCalendarPicker } from "./CalendarActiveCalendarPicker"
import { CalendarGuestAvatar } from "./CalendarGuestAvatar"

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
  const [peopleQuery, setPeopleQuery] = useState("")
  const [selectedPersonIds, setSelectedPersonIds] = useState<string[]>([])
  const peopleCtx = usePeopleOptional()
  const peopleConfigured = peopleCtx?.configured ?? false
  const people = peopleCtx?.people ?? []

  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, [])

  const range = useMemo(() => {
    if (!draft) return null
    return normalizedEventRangeFromDay(draft.dayKey, draft.startMin, draft.endMin)
  }, [draft])

  const previewEvent = useMemo((): CalendarEvent | null => {
    if (!draft || !range) return null
    const { start, end } = range
    return {
      id: "draft",
      summary: title.trim() || "(No title)",
      start,
      end,
      allDay: false,
      location: null,
      joinUrl: null,
    }
  }, [draft, range, title])

  const peopleChoices = useMemo(() => {
    const picked = new Set(selectedPersonIds)
    const q = peopleQuery.trim().toLowerCase()
    return people.filter((p) => {
      if (picked.has(p.id)) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        p.email?.toLowerCase().includes(q) ||
        (p.nicknames ?? []).some((n) => n.toLowerCase().includes(q))
      )
    })
  }, [people, peopleQuery, selectedPersonIds])

  const selectedPeople = useMemo(
    () =>
      selectedPersonIds
        .map((id) => people.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => p != null),
    [people, selectedPersonIds],
  )

  useEffect(() => {
    if (!open) return
    setTitle("")
    setError(null)
    setPeopleQuery("")
    setSelectedPersonIds([])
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
    if (!draft || !range) return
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
      start: range.start,
      end: range.end,
      timeZone,
      personIds: selectedPersonIds.length > 0 ? [...selectedPersonIds] : undefined,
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
            className="flex max-h-[min(36rem,90vh)] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-black/10 bg-[#f7f7f5] dark:border-white/10 dark:bg-[#161616]"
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

            <motion.div className="notch-scroll min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5" layout>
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

              {peopleConfigured ? (
                <motion.div layout="position" className="block">
                  <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-black/40 dark:text-white/40">
                    People in Notch
                  </span>
                  {selectedPeople.length > 0 ? (
                    <ul className="mb-2 flex flex-wrap gap-1.5">
                      {selectedPeople.map((person) => (
                        <li key={person.id}>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedPersonIds((ids) => ids.filter((id) => id !== person.id))
                            }
                            className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-black/10 bg-white/70 py-0.5 pl-0.5 pr-2 text-left text-[12px] font-medium dark:border-white/12 dark:bg-white/10"
                          >
                            <CalendarGuestAvatar
                              email={`notch-person:${person.id}`}
                              name={person.name}
                              imageUrl={person.imageUrl}
                              className="size-6 text-[9px]"
                            />
                            <span className="truncate">{person.name}</span>
                            <X className="size-3 shrink-0 text-black/40 dark:text-white/40" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <input
                    value={peopleQuery}
                    onChange={(e) => setPeopleQuery(e.target.value)}
                    placeholder="Search to link people…"
                    className="w-full rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-[13px] dark:border-white/12 dark:bg-black/20"
                  />
                  {peopleQuery.trim() ? (
                    <ul className="mt-1.5 max-h-32 space-y-0.5 overflow-y-auto">
                      {peopleChoices.length === 0 ? (
                        <li className="px-1 py-1.5 text-[12px] text-black/45 dark:text-white/45">
                          No matches.
                        </li>
                      ) : (
                        peopleChoices.slice(0, 8).map((person) => (
                          <li key={person.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPersonIds((ids) => [...ids, person.id])
                                setPeopleQuery("")
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-black/5 dark:hover:bg-white/8"
                            >
                              <CalendarGuestAvatar
                                email={`notch-person:${person.id}`}
                                name={person.name}
                                imageUrl={person.imageUrl}
                                className="size-7 text-[10px]"
                              />
                              <span className="truncate font-medium">{person.name}</span>
                            </button>
                          </li>
                        ))
                      )}
                    </ul>
                  ) : (
                    <p className="mt-1.5 text-[11px] text-black/40 dark:text-white/40">
                      Links are saved when the event is created.
                    </p>
                  )}
                </motion.div>
              ) : null}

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