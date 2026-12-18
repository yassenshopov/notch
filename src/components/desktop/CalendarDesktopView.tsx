import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ChevronLeft, ChevronRight, Download, RefreshCw, Settings } from "lucide-react"
import { useSettings } from "../../config/settings-store"
import type { ClockFormat } from "../../config/settings"
import type { CalendarEvent, CalendarSnapshot, CreateCalendarEventInput } from "../../lib/calendar"
import {
  canDeleteCalendarEvent,
  createGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
  moveGoogleCalendarEvent,
  filterEventsByHiddenCalendars,
  googleCalendarEventRef,
  isOptimisticCalendarEventId,
  mergeCalendarSources,
  mergeOptimisticCalendarEvents,
  pruneReconciledOptimisticEvents,
} from "../../lib/calendar"
import { useCalendarColorContext } from "../../context/CalendarColorContext"
import { withCalendarColorOverrides } from "../../lib/calendar-colors"
import {
  buildCalendarMonth,
  defaultSelectedForMonth,
  startOfMonth,
} from "../../lib/calendar-month"
import {
  allDayEventsForDay,
  buildCalendarYearTable,
  CALENDAR_HOUR_HEIGHT_PX,
  dateKeyFromDate,
  eventsForDay,
  gridHours,
  layoutTimedBlocksColumns,
  nowLineTopPx,
  shiftAnchor,
  startOfWeek,
  startOfYear,
  weekDays,
  type CalendarViewMode,
} from "../../lib/calendar-views"
import { CalendarYearTable } from "./CalendarYearTable"
import { cn, formatClock } from "../../lib/utils"
import { CalendarEventRow } from "../CalendarEventRow"
import { SegmentedControl } from "../SegmentedControl"
import { CalendarNowLine } from "./CalendarNowLine"
import { CalendarDayDialog } from "./CalendarDayDialog"
import { CalendarCreateEventModal, type CalendarCreateDraft } from "./CalendarCreateEventModal"
import { CalendarDeleteEventDialog } from "./CalendarDeleteEventDialog"
import { CalendarExportEventsDialog } from "./CalendarExportEventsDialog"
import { CalendarEventContextMenu } from "./CalendarEventContextMenu"
import { CalendarEventDetailModal } from "./CalendarEventDetailModal"
import { CalendarPeriodPickerButton } from "./CalendarPeriodPicker"
import { CalendarSettingsDialog } from "./CalendarSettingsDialog"
import { CalendarTimeGridInteraction } from "./CalendarTimeGridInteraction"
import { TimedEventBlock } from "./TimedEventBlock"

function scrollTimeGridToNow(container: HTMLDivElement | null) {
  if (!container) return
  const top = nowLineTopPx(new Date())
  if (top == null) return
  container.scrollTo({
    top: Math.max(0, top - container.clientHeight * 0.3),
    behavior: "smooth",
  })
}

const WEEKDAY_HEADERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

const iconCircleBtn =
  "flex size-9 shrink-0 items-center justify-center rounded-full bg-black/[0.06] text-black/55 transition-colors hover:bg-black/10 disabled:pointer-events-none disabled:opacity-50 dark:bg-white/[0.08] dark:text-white/60 dark:hover:bg-white/[0.12]"

type Props = {
  snapshot: CalendarSnapshot
  clockFormat: ClockFormat
  refreshing?: boolean
  onRefresh?: () => void
  onDisconnect?: () => void
}

export function CalendarDesktopView({
  snapshot,
  clockFormat,
  refreshing,
  onRefresh,
  onDisconnect,
}: Props) {
  const settings = useSettings()
  const hiddenIds = settings.calendar.hiddenCalendarIds
  const { overrides: calendarColorOverrides, calendarColorsById } = useCalendarColorContext()
  const [mode, setMode] = useState<CalendarViewMode>("month")
  const [anchor, setAnchor] = useState(() => startOfMonth(new Date()))
  const [selected, setSelected] = useState(() => dateKeyFromDate(new Date()))
  const [detailEventId, setDetailEventId] = useState<string | null>(null)
  const [createDraft, setCreateDraft] = useState<CalendarCreateDraft | null>(null)
  const [optimisticEvents, setOptimisticEvents] = useState<CalendarEvent[]>([])
  const [actionError, setActionError] = useState<string | null>(null)
  const [pendingDeleteIds, setPendingDeleteIds] = useState<Set<string>>(() => new Set())
  const [contextMenu, setContextMenu] = useState<{
    event: CalendarEvent
    x: number
    y: number
  } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<CalendarEvent | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [yearDayDialogKey, setYearDayDialogKey] = useState<string | null>(null)
  const [calendarSettingsOpen, setCalendarSettingsOpen] = useState(false)
  const [movingCalendar, setMovingCalendar] = useState(false)

  const calendars = useMemo(
    () => withCalendarColorOverrides(mergeCalendarSources(snapshot), calendarColorOverrides),
    [snapshot, calendarColorOverrides],
  )
  const activeWritableCalendars = useMemo(() => {
    const hidden = new Set(hiddenIds ?? [])
    return calendars.filter((c) => c.writable === true && !hidden.has(c.id))
  }, [calendars, hiddenIds])
  const events = useMemo(() => {
    const visible = filterEventsByHiddenCalendars(snapshot.events, hiddenIds ?? [])
    const merged = mergeOptimisticCalendarEvents(visible, optimisticEvents)
    if (pendingDeleteIds.size === 0) return merged
    return merged.filter((e) => !pendingDeleteIds.has(e.id))
  }, [snapshot.events, hiddenIds, optimisticEvents, pendingDeleteIds])

  useEffect(() => {
    setOptimisticEvents((prev) => {
      const next = pruneReconciledOptimisticEvents(snapshot.events, prev)
      return next.length === prev.length ? prev : next
    })
  }, [snapshot.events])

  useEffect(() => {
    setPendingDeleteIds((prev) => {
      if (prev.size === 0) return prev
      let changed = false
      const next = new Set(prev)
      for (const id of prev) {
        if (!snapshot.events.some((e) => e.id === id)) {
          next.delete(id)
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [snapshot.events])

  const saveCreatedEvent = useCallback(
    (input: CreateCalendarEventInput) => {
      const cal = activeWritableCalendars.find((c) => c.id === input.calendarId)
      const tempId = `optimistic:${crypto.randomUUID()}`
      const optimistic: CalendarEvent = {
        id: tempId,
        summary: input.summary,
        start: input.start,
        end: input.end,
        allDay: false,
        location: input.location ?? null,
        joinUrl: null,
        calendarId: input.calendarId,
        calendarName: cal?.summary ?? null,
        color: cal?.color ?? null,
      }
      setActionError(null)
      setOptimisticEvents((prev) => [...prev, optimistic])

      void (async () => {
        const result = await createGoogleCalendarEvent(input)
        if (!result.ok) {
          setOptimisticEvents((prev) => prev.filter((e) => e.id !== tempId))
          setActionError(
            result.error === "calendar_write_denied"
              ? "Could not create event. Reconnect Google Calendar to allow creating events."
              : "Could not create event. Try again.",
          )
          return
        }
        setOptimisticEvents((prev) =>
          prev.map((e) => (e.id === tempId ? result.event : e)),
        )
        void onRefresh?.()
      })()
    },
    [activeWritableCalendars, onRefresh],
  )

  const openEventContextMenu = useCallback(
    (event: CalendarEvent, clientX: number, clientY: number) => {
      if (!canDeleteCalendarEvent(event, calendars)) return
      setContextMenu({ event, x: clientX, y: clientY })
    },
    [calendars],
  )

  const confirmDeleteEvent = useCallback(() => {
    const event = deleteTarget
    if (!event || deleting) return

    const id = event.id
    setActionError(null)

    if (isOptimisticCalendarEventId(id)) {
      setOptimisticEvents((prev) => prev.filter((e) => e.id !== id))
      if (detailEventId === id) setDetailEventId(null)
      setDeleteTarget(null)
      return
    }

    const ref = googleCalendarEventRef(event)
    if (!ref) {
      setDeleteTarget(null)
      return
    }

    setDeleting(true)
    setPendingDeleteIds((prev) => new Set(prev).add(id))
    if (detailEventId === id) setDetailEventId(null)
    setDeleteTarget(null)

    void (async () => {
      const result = await deleteGoogleCalendarEvent(ref)
      setDeleting(false)
      if (!result.ok) {
        setPendingDeleteIds((prev) => {
          const next = new Set(prev)
          next.delete(id)
          return next
        })
        setActionError(
          result.error === "calendar_write_denied"
            ? "Could not delete event. Reconnect Google Calendar to allow changes."
            : "Could not delete event. Try again.",
        )
        return
      }
      void onRefresh?.()
    })()
  }, [deleteTarget, deleting, detailEventId, onRefresh])

  const moveEventToCalendar = useCallback(
    (event: CalendarEvent, destinationCalendarId: string) => {
      const ref = googleCalendarEventRef(event)
      if (!ref || ref.calendarId === destinationCalendarId) return
      if (!canDeleteCalendarEvent(event, calendars)) return

      const dest = activeWritableCalendars.find((c) => c.id === destinationCalendarId)
      const prevId = event.id
      const newId = `${destinationCalendarId}:${ref.eventId}`
      const optimistic: CalendarEvent = {
        ...event,
        id: newId,
        calendarId: destinationCalendarId,
        calendarName: dest?.summary ?? event.calendarName ?? null,
        color: dest?.color ?? event.color ?? null,
      }

      setActionError(null)
      setMovingCalendar(true)
      setPendingDeleteIds((prev) => new Set(prev).add(prevId))
      setOptimisticEvents((prev) => [...prev, optimistic])
      setDetailEventId((id) => (id === prevId ? newId : id))

      void (async () => {
        const result = await moveGoogleCalendarEvent({
          calendarId: ref.calendarId,
          eventId: ref.eventId,
          destinationCalendarId,
        })
        setMovingCalendar(false)
        if (!result.ok) {
          setPendingDeleteIds((prev) => {
            const next = new Set(prev)
            next.delete(prevId)
            return next
          })
          setOptimisticEvents((prev) => prev.filter((e) => e.id !== newId))
          setDetailEventId((id) => (id === newId ? prevId : id))
          setActionError(
            result.error === "calendar_write_denied"
              ? "Could not move event. Reconnect Google Calendar to allow changes."
              : "Could not move event. Try again.",
          )
          return
        }
        setOptimisticEvents((prev) => prev.map((e) => (e.id === newId ? result.event : e)))
        setDetailEventId((id) => (id === newId ? result.event.id : id))
        void onRefresh?.()
      })()
    },
    [activeWritableCalendars, calendars, onRefresh],
  )

  const detailEvent = useMemo(
    () => events.find((e) => e.id === detailEventId) ?? null,
    [events, detailEventId],
  )

  const month = useMemo(
    () =>
      mode === "month"
        ? buildCalendarMonth(events, anchor, calendarColorOverrides, calendarColorsById)
        : null,
    [events, anchor, mode, calendarColorOverrides, calendarColorsById],
  )

  const week = useMemo(() => (mode === "week" ? weekDays(anchor) : null), [anchor, mode])

  const yearTable = useMemo(
    () => (mode === "year" ? buildCalendarYearTable(events, anchor) : null),
    [events, anchor, mode],
  )

  const exportRangeDefaults = useMemo(() => {
    if (mode === "year") {
      const y = anchor.getFullYear()
      return {
        start: dateKeyFromDate(new Date(y, 0, 1)),
        end: dateKeyFromDate(new Date(y, 11, 31)),
      }
    }
    if (mode === "week" && week) {
      return { start: week[0].date, end: week[6].date }
    }
    if (mode === "day") {
      const key = dateKeyFromDate(anchor)
      return { start: key, end: key }
    }
    const monthStart = startOfMonth(anchor)
    const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0)
    return { start: dateKeyFromDate(monthStart), end: dateKeyFromDate(monthEnd) }
  }, [mode, anchor, week])

  const goToday = () => {
    const now = new Date()
    setAnchor(
      mode === "year"
        ? startOfYear(now)
        : mode === "month"
          ? startOfMonth(now)
          : mode === "week"
            ? startOfWeek(now)
            : now,
    )
    setSelected(dateKeyFromDate(now))
  }

  const openYearDayDialog = (dayKey: string) => {
    setSelected(dayKey)
    setYearDayDialogKey(dayKey)
  }

  const applyPeriodPicker = (picked: Date) => {
    const key = dateKeyFromDate(picked)
    setSelected(key)
    if (mode === "year") {
      setAnchor(startOfYear(picked))
    } else if (mode === "month") {
      setAnchor(startOfMonth(picked))
    } else if (mode === "week") {
      setAnchor(startOfWeek(picked))
    } else {
      setAnchor(picked)
    }
  }

  const shift = (delta: number) => {
    setAnchor((a) => {
      const next = shiftAnchor(mode, a, delta)
      if (mode === "month") {
        setSelected((prev) => defaultSelectedForMonth(next, prev))
      } else if (mode === "day") {
        setSelected(dateKeyFromDate(next))
      }
      return next
    })
  }

  const hours = gridHours()
  const gridHeight = hours.length * CALENDAR_HOUR_HEIGHT_PX

  return (
    <div
      className={cn(
        "flex flex-col gap-4",
        mode === "year" ? "min-h-0" : "min-h-[calc(100vh-8rem)]",
      )}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={goToday}
            className="rounded-full border border-black/10 px-3 py-1.5 text-[12px] font-semibold hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10"
          >
            Today
          </button>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              aria-label="Previous"
              onClick={() => shift(-1)}
              className="rounded-full p-1.5 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <ChevronLeft className="size-4" />
            </button>
            <CalendarPeriodPickerButton mode={mode} anchor={anchor} onApply={applyPeriodPicker} />
            <button
              type="button"
              aria-label="Next"
              onClick={() => shift(1)}
              className="rounded-full p-1.5 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            variant="bordered"
            value={mode}
            capitalize
            options={[
              { value: "year", label: "year" },
              { value: "month", label: "month" },
              { value: "week", label: "week" },
              { value: "day", label: "day" },
            ]}
            onChange={(v) => {
              setMode(v)
              const fromSelected = new Date(selected + "T12:00:00")
              if (v === "year") setAnchor(startOfYear(fromSelected))
              if (v === "month") setAnchor(startOfMonth(fromSelected))
              if (v === "week") setAnchor(startOfWeek(fromSelected))
              if (v === "day") setAnchor(fromSelected)
            }}
          />
          <button
            type="button"
            aria-label="Calendar settings"
            title="Calendar settings"
            onClick={() => setCalendarSettingsOpen(true)}
            className={iconCircleBtn}
          >
            <Settings className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Export events"
            title="Export events"
            onClick={() => setExportOpen(true)}
            className={iconCircleBtn}
          >
            <Download className="size-4" aria-hidden />
          </button>
          {onRefresh ? (
            <button
              type="button"
              aria-label="Refresh calendar"
              title="Refresh calendar"
              disabled={refreshing}
              onClick={() => onRefresh()}
              className={iconCircleBtn}
            >
              <RefreshCw
                className={cn("size-4", refreshing && "animate-spin")}
                aria-hidden
              />
            </button>
          ) : null}
        </div>
      </div>

      {snapshot.error ? <p className="text-[12px] text-red-400">{snapshot.error}</p> : null}
      {actionError ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-[12px] text-red-600 dark:text-red-400">
          <p>{actionError}</p>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="shrink-0 font-semibold underline decoration-red-500/40 underline-offset-2"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <div className={cn("min-h-0 min-w-0 w-full", mode === "year" ? "" : "flex-1")}>
        <div
          className={cn(
            "w-full overflow-hidden rounded-2xl border border-black/8 bg-white/50 dark:border-white/10 dark:bg-white/[0.03]",
            mode === "year" ? "min-h-0" : "min-h-[480px]",
          )}
        >
          {mode === "month" && month ? (
            <MonthGrid
              month={month}
              events={events}
              selected={selected}
              clockFormat={clockFormat}
              onSelectDay={setSelected}
              onSelectEvent={(id, day) => {
                setSelected(day)
                setDetailEventId(id)
              }}
              onEventContextMenu={openEventContextMenu}
            />
          ) : null}
          {mode === "week" && week ? (
            <WeekGrid
              week={week}
              events={events}
              selected={selected}
              clockFormat={clockFormat}
              hours={hours}
              gridHeight={gridHeight}
              onSelectDay={setSelected}
              onSelectEvent={setDetailEventId}
              onCommitTime={setCreateDraft}
              onEventContextMenu={openEventContextMenu}
            />
          ) : null}
          {mode === "day" ? (
            <DayGrid
              dayKey={dateKeyFromDate(anchor)}
              events={events}
              clockFormat={clockFormat}
              hours={hours}
              gridHeight={gridHeight}
              onSelectEvent={setDetailEventId}
              selectedEventId={detailEventId}
              onCommitTime={setCreateDraft}
              onEventContextMenu={openEventContextMenu}
            />
          ) : null}
          {mode === "year" && yearTable ? (
            <CalendarYearTable
              months={yearTable.months}
              events={events}
              selected={selected}
              onSelectDay={openYearDayDialog}
            />
          ) : null}
        </div>
      </div>

      <CalendarSettingsDialog
        open={calendarSettingsOpen}
        snapshot={snapshot}
        onClose={() => setCalendarSettingsOpen(false)}
        onDisconnect={onDisconnect}
      />
      <CalendarDayDialog
        dayKey={yearDayDialogKey}
        open={yearDayDialogKey != null}
        events={events}
        clockFormat={clockFormat}
        onClose={() => setYearDayDialogKey(null)}
        onSelectEvent={(id) => {
          setYearDayDialogKey(null)
          setDetailEventId(id)
        }}
        onEventContextMenu={openEventContextMenu}
      />
      <CalendarEventDetailModal
        event={detailEvent}
        open={detailEventId != null}
        onClose={() => setDetailEventId(null)}
        clockFormat={clockFormat}
        writableCalendars={activeWritableCalendars}
        movingCalendar={movingCalendar}
        onMoveToCalendar={
          detailEvent && canDeleteCalendarEvent(detailEvent, calendars)
            ? (destinationId) => moveEventToCalendar(detailEvent, destinationId)
            : undefined
        }
      />
      <CalendarCreateEventModal
        open={createDraft != null}
        draft={createDraft}
        calendars={activeWritableCalendars}
        defaultCalendarId={activeWritableCalendars[0]?.id ?? null}
        clockFormat={clockFormat}
        onClose={() => setCreateDraft(null)}
        onSave={saveCreatedEvent}
      />
      <CalendarEventContextMenu
        event={contextMenu?.event ?? null}
        position={contextMenu ? { x: contextMenu.x, y: contextMenu.y } : null}
        onClose={() => setContextMenu(null)}
        onDelete={setDeleteTarget}
      />
      <CalendarDeleteEventDialog
        event={deleteTarget}
        open={deleteTarget != null}
        deleting={deleting}
        clockFormat={clockFormat}
        onClose={() => {
          if (!deleting) setDeleteTarget(null)
        }}
        onConfirm={confirmDeleteEvent}
      />
      <CalendarExportEventsDialog
        open={exportOpen}
        events={events}
        defaultStart={exportRangeDefaults.start}
        defaultEnd={exportRangeDefaults.end}
        onClose={() => setExportOpen(false)}
      />
    </div>
  )
}

type EventContextHandler = (event: CalendarEvent, clientX: number, clientY: number) => void

function MonthGrid({
  month,
  events,
  selected,
  clockFormat,
  onSelectDay,
  onSelectEvent,
  onEventContextMenu,
}: {
  month: ReturnType<typeof buildCalendarMonth>
  events: CalendarEvent[]
  selected: string
  clockFormat: ClockFormat
  onSelectDay: (key: string) => void
  onSelectEvent: (id: string, day: string) => void
  onEventContextMenu: EventContextHandler
}) {
  return (
    <div className="grid grid-cols-7">
      {WEEKDAY_HEADERS.map((d) => (
        <div
          key={d}
          className="border-b border-black/8 py-2 text-center text-[11px] font-semibold text-black/45 dark:border-white/10 dark:text-white/45"
        >
          {d}
        </div>
      ))}
      {month.cells.map((cell, i) => {
        if (!cell.inMonth || !cell.date) {
          return (
            <div
              key={`pad-${i}`}
              className="min-h-[7.5rem] border-b border-r border-black/5 bg-black/[0.02] dark:border-white/5 dark:bg-white/[0.02]"
            />
          )
        }
        const dayEvents = eventsForDay(events, cell.date)
        const active = cell.date === selected
        return (
          <div
            key={cell.date}
            className={cn(
              "flex min-h-[7.5rem] flex-col border-b border-r border-black/8 p-1 dark:border-white/10",
              active && "bg-[#4285f4]/8",
              cell.isToday && "bg-black/[0.03] dark:bg-white/[0.04]",
            )}
          >
            <button
              type="button"
              onClick={() => onSelectDay(cell.date!)}
              className={cn(
                "mb-1 flex size-7 items-center justify-center self-start rounded-full text-[12px] font-semibold tabular-nums",
                cell.isToday && "bg-[#4285f4] text-white",
                active && !cell.isToday && "bg-black/10 dark:bg-white/15",
              )}
            >
              {cell.day}
            </button>
            <div className="min-h-0 flex-1 overflow-hidden">
              {dayEvents.slice(0, 4).map((event) => (
                <CalendarEventRow
                  key={event.id}
                  event={event}
                  clockFormat={clockFormat}
                  chip
                  onSelect={() => onSelectEvent(event.id, cell.date!)}
                  onContextMenu={(x, y) => onEventContextMenu(event, x, y)}
                />
              ))}
              {dayEvents.length > 4 ? (
                <p className="px-1 text-[10px] font-medium text-black/45 dark:text-white/45">
                  +{dayEvents.length - 4} more
                </p>
              ) : null}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function WeekGrid({
  week,
  events,
  selected,
  clockFormat,
  hours,
  gridHeight,
  onSelectDay,
  onSelectEvent,
  onCommitTime,
  onEventContextMenu,
}: {
  week: ReturnType<typeof weekDays>
  selected: string
  clockFormat: ClockFormat
  events: CalendarEvent[]
  hours: number[]
  gridHeight: number
  onSelectDay: (key: string) => void
  onSelectEvent: (id: string) => void
  onCommitTime: (draft: CalendarCreateDraft) => void
  onEventContextMenu: EventContextHandler
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const weekKey = week.map((d) => d.date).join(",")
  const showsToday = week.some((d) => d.isToday)

  useEffect(() => {
    if (!showsToday) return
    const id = window.requestAnimationFrame(() => scrollTimeGridToNow(scrollRef.current))
    return () => window.cancelAnimationFrame(id)
  }, [weekKey, showsToday])

  return (
    <div className="flex min-h-0 flex-col">
      <div className="grid grid-cols-[3.5rem_repeat(7,1fr)] border-b border-black/8 dark:border-white/10">
        <div />
        {week.map((d) => {
          const allDay = allDayEventsForDay(events, d.date)
          return (
            <div
              key={d.date}
              className={cn(
                "flex min-w-0 flex-col border-l border-black/8 dark:border-white/10",
                d.date === selected && "bg-[#4285f4]/10",
              )}
            >
              <button
                type="button"
                onClick={() => onSelectDay(d.date)}
                className="py-2 text-center"
              >
                <p className="text-[10px] font-medium uppercase text-black/45 dark:text-white/45">
                  {d.label}
                </p>
                <p
                  className={cn(
                    "mx-auto mt-0.5 flex size-8 items-center justify-center rounded-full text-[13px] font-semibold",
                    d.isToday && "bg-[#4285f4] text-white",
                  )}
                >
                  {d.dom}
                </p>
              </button>
              {allDay.length > 0 ? (
                <div className="max-h-28 space-y-0.5 overflow-y-auto px-1 pb-1.5">
                  {allDay.map((event) => (
                    <CalendarEventRow
                      key={event.id}
                      event={event}
                      clockFormat={clockFormat}
                      chip
                      onSelect={() => onSelectEvent(event.id)}
                      onContextMenu={(x, y) => onEventContextMenu(event, x, y)}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          )
        })}
      </div>
      <div ref={scrollRef} className="notch-scroll max-h-[70vh] overflow-auto scroll-smooth">
        <div className="grid grid-cols-[3.5rem_repeat(7,1fr)]" style={{ minHeight: gridHeight }}>
          <div className="relative border-r border-black/8 dark:border-white/10">
            {hours.map((h) => (
              <div
                key={h}
                className="border-b border-black/5 pr-2 text-right text-[10px] tabular-nums text-black/35 dark:border-white/5 dark:text-white/35"
                style={{ height: CALENDAR_HOUR_HEIGHT_PX }}
              >
                {String(h).padStart(2, "0")}:00
              </div>
            ))}
          </div>
          {week.map((d) => (
            <div key={d.date} className="relative min-w-0 border-l border-black/8 dark:border-white/10">
              <div className="relative" style={{ height: gridHeight }}>
                {hours.map((h) => (
                  <div
                    key={h}
                    className="border-b border-black/5 dark:border-white/5"
                    style={{ height: CALENDAR_HOUR_HEIGHT_PX }}
                  />
                ))}
                <CalendarTimeGridInteraction
                  dayKey={d.date}
                  gridHeight={gridHeight}
                  onCommit={onCommitTime}
                />
                {layoutTimedBlocksColumns(events, d.date).map((layout) => (
                  <TimedEventBlock
                    key={layout.event.id}
                    layout={layout}
                    clockFormat={clockFormat}
                    onSelect={() => onSelectEvent(layout.event.id)}
                    onContextMenu={(x, y) => onEventContextMenu(layout.event, x, y)}
                  />
                ))}
                {d.isToday ? <CalendarNowLine /> : null}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function DayGrid({
  dayKey,
  events,
  clockFormat,
  hours,
  gridHeight,
  onSelectEvent,
  selectedEventId,
  onCommitTime,
  onEventContextMenu,
}: {
  dayKey: string
  events: CalendarEvent[]
  clockFormat: ClockFormat
  hours: number[]
  gridHeight: number
  onSelectEvent: (id: string) => void
  selectedEventId: string | null
  onCommitTime: (draft: CalendarCreateDraft) => void
  onEventContextMenu: EventContextHandler
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const allDay = allDayEventsForDay(events, dayKey)
  const isToday = dateKeyFromDate(new Date()) === dayKey

  useEffect(() => {
    if (!isToday) return
    const id = window.requestAnimationFrame(() => scrollTimeGridToNow(scrollRef.current))
    return () => window.cancelAnimationFrame(id)
  }, [dayKey, isToday])

  return (
    <div className="flex min-h-0 flex-col">
      {allDay.length > 0 ? (
        <div className="border-b border-black/8 px-2 py-2 dark:border-white/10">
          <div className="flex flex-wrap gap-1">
            {allDay.map((event) => (
              <CalendarEventRow
                key={event.id}
                event={event}
                clockFormat={clockFormat}
                chip
                onSelect={() => onSelectEvent(event.id)}
                onContextMenu={(x, y) => onEventContextMenu(event, x, y)}
              />
            ))}
          </div>
        </div>
      ) : null}
      <div ref={scrollRef} className="notch-scroll max-h-[70vh] min-h-0 flex-1 overflow-auto scroll-smooth">
        <div className="grid grid-cols-[3.5rem_1fr]" style={{ minHeight: gridHeight }}>
          <div>
            {hours.map((h) => (
              <div
                key={h}
                className="border-b border-black/5 pr-2 text-right text-[10px] tabular-nums text-black/35 dark:border-white/5"
                style={{ height: CALENDAR_HOUR_HEIGHT_PX }}
              >
                {formatClock(`${dayKey}T${String(h).padStart(2, "0")}:00:00`, "24h")}
              </div>
            ))}
          </div>
          <div className="relative border-l border-black/8 dark:border-white/10">
            <div className="relative" style={{ height: gridHeight }}>
              {hours.map((h) => (
                <div
                  key={h}
                  className="border-b border-black/5 dark:border-white/5"
                  style={{ height: CALENDAR_HOUR_HEIGHT_PX }}
                />
              ))}
              <CalendarTimeGridInteraction
                dayKey={dayKey}
                gridHeight={gridHeight}
                onCommit={onCommitTime}
              />
              {layoutTimedBlocksColumns(events, dayKey).map((layout) => (
                <TimedEventBlock
                  key={layout.event.id}
                  layout={layout}
                  clockFormat={clockFormat}
                  showTimeRange
                  selected={selectedEventId === layout.event.id}
                  onSelect={() => onSelectEvent(layout.event.id)}
                  onContextMenu={(x, y) => onEventContextMenu(layout.event, x, y)}
                />
              ))}
              {isToday ? <CalendarNowLine /> : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
