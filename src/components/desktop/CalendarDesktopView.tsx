import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ChevronLeft, ChevronRight, Download, RefreshCw, Settings } from "lucide-react"
import { useSettings } from "../../config/settings-store"
import { usePeopleOptional } from "../../context/PeopleContext"
import type { ClockFormat } from "../../config/settings"
import type { CalendarEvent, CalendarSnapshot, CreateCalendarEventInput } from "../../lib/calendar"
import {
  canDeleteCalendarEvent,
  createGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
  moveGoogleCalendarEvent,
  updateGoogleCalendarEvent,
  wallClockToGoogleDateTime,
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
  buildCalendarYearTable,
  CALENDAR_HOUR_HEIGHT_PX,
  dateKeyFromDate,
  defaultGridHeightPx,
  gridHourCount,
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
import { applySchedulePatch } from "../../lib/calendar-schedule"
import type { CalendarEventSchedulePatch } from "../../lib/calendar-schedule"
import { layoutEventsForDay } from "./calendar-layout-events"
import { useCalendarEventScheduleDrag } from "./useCalendarEventScheduleDrag"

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
  onRefresh?: (force?: boolean) => void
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
  const peopleCtx = usePeopleOptional()
  const hiddenIds = settings.calendar.hiddenCalendarIds
  const {
    overrides: calendarColorOverrides,
    calendarColorsById,
    resolvedCalendarColorsById,
  } = useCalendarColorContext()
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

  const requestSnapshotRefresh = useCallback(() => {
    setOptimisticEvents([])
    setActionError(null)
    onRefresh?.(true)
  }, [onRefresh])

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
      const { personIds, ...createInput } = input
      const cal = activeWritableCalendars.find((c) => c.id === createInput.calendarId)
      const tempId = `optimistic:${crypto.randomUUID()}`
      const optimistic: CalendarEvent = {
        id: tempId,
        summary: createInput.summary,
        start: createInput.start,
        end: createInput.end,
        allDay: false,
        location: createInput.location ?? null,
        joinUrl: null,
        calendarId: createInput.calendarId,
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
        if (personIds?.length && peopleCtx?.linkToEvent) {
          for (const personId of personIds) {
            await peopleCtx.linkToEvent(result.event, personId)
          }
        }
        requestSnapshotRefresh()
      })()
    },
    [activeWritableCalendars, peopleCtx, requestSnapshotRefresh],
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
      requestSnapshotRefresh()
    })()
  }, [deleteTarget, deleting, detailEventId, requestSnapshotRefresh])

  const rescheduleEvent = useCallback(
    (event: CalendarEvent, patch: CalendarEventSchedulePatch) => {
      if (!canDeleteCalendarEvent(event, calendars)) return

      const optimistic = applySchedulePatch(event, patch)
      setActionError(null)
      setOptimisticEvents((prev) => {
        const rest = prev.filter((e) => e.id !== event.id)
        return [...rest, optimistic]
      })

      if (isOptimisticCalendarEventId(event.id)) return

      const ref = googleCalendarEventRef(event)
      if (!ref) {
        setOptimisticEvents((prev) => prev.filter((e) => e.id !== event.id))
        setActionError("Could not update event. Try again.")
        return
      }

      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
      void (async () => {
        const result = await updateGoogleCalendarEvent({
          calendarId: ref.calendarId,
          eventId: ref.eventId,
          start: patch.allDay
            ? patch.start.slice(0, 10)
            : wallClockToGoogleDateTime(patch.start),
          end: patch.allDay ? patch.end.slice(0, 10) : wallClockToGoogleDateTime(patch.end),
          allDay: patch.allDay,
          priorAllDay: event.allDay,
          timeZone,
        })
        if (!result.ok) {
          setOptimisticEvents((prev) => prev.filter((e) => e.id !== event.id))
          setActionError(
            result.error === "calendar_write_denied"
              ? "Could not update event. Reconnect Google Calendar to allow changes."
              : result.error === "unavailable"
                ? "Could not update event. Restart Notch to load the latest app."
                : "Could not update event. Try again.",
          )
          requestSnapshotRefresh()
          return
        }
        setOptimisticEvents((prev) =>
          prev.map((e) => (e.id === event.id ? result.event : e)),
        )
        requestSnapshotRefresh()
      })()
    },
    [calendars, requestSnapshotRefresh],
  )

  const scheduleDrag = useCalendarEventScheduleDrag({
    enabled: activeWritableCalendars.length > 0,
    onCommit: rescheduleEvent,
  })

  const canDragEvent = useCallback(
    (event: CalendarEvent) => canDeleteCalendarEvent(event, calendars),
    [calendars],
  )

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
        requestSnapshotRefresh()
      })()
    },
    [activeWritableCalendars, calendars, requestSnapshotRefresh],
  )

  const detailEvent = useMemo(
    () => events.find((e) => e.id === detailEventId) ?? null,
    [events, detailEventId],
  )

  const month = useMemo(
    () =>
      mode === "month"
        ? buildCalendarMonth(
            events,
            anchor,
            calendarColorOverrides,
            calendarColorsById,
            resolvedCalendarColorsById,
          )
        : null,
    [
      events,
      anchor,
      mode,
      calendarColorOverrides,
      calendarColorsById,
      resolvedCalendarColorsById,
    ],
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
  const dayGridHeightPx = defaultGridHeightPx()

  return (
    <div
      className={cn(
        "flex min-h-0 flex-col gap-3",
        mode === "year"
          ? "min-h-0 h-full overflow-y-auto"
          : mode === "month"
            ? "h-full min-h-0 flex-1 overflow-hidden"
            : "h-full min-h-0 flex-1 overflow-hidden",
      )}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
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
              onClick={requestSnapshotRefresh}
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
            mode === "year"
              ? "min-h-0"
              : "flex h-full min-h-0 flex-1 flex-col",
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
              canDragEvent={canDragEvent}
              scheduleDrag={scheduleDrag}
            />
          ) : null}
          {mode === "week" && week ? (
            <WeekGrid
              week={week}
              events={events}
              selected={selected}
              clockFormat={clockFormat}
              hours={hours}
              onSelectDay={setSelected}
              onSelectEvent={setDetailEventId}
              onCommitTime={setCreateDraft}
              onEventContextMenu={openEventContextMenu}
              canDragEvent={canDragEvent}
              scheduleDrag={scheduleDrag}
            />
          ) : null}
          {mode === "day" ? (
            <DayGrid
              dayKey={dateKeyFromDate(anchor)}
              events={events}
              clockFormat={clockFormat}
              hours={hours}
              gridHeightPx={dayGridHeightPx}
              onSelectEvent={setDetailEventId}
              selectedEventId={detailEventId}
              onCommitTime={setCreateDraft}
              onEventContextMenu={openEventContextMenu}
              canDragEvent={canDragEvent}
              scheduleDrag={scheduleDrag}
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

type ScheduleDrag = ReturnType<typeof useCalendarEventScheduleDrag>

function MonthGrid({
  month,
  events,
  selected,
  clockFormat,
  onSelectDay,
  onSelectEvent,
  onEventContextMenu,
  canDragEvent,
  scheduleDrag,
}: {
  month: ReturnType<typeof buildCalendarMonth>
  events: CalendarEvent[]
  selected: string
  clockFormat: ClockFormat
  onSelectDay: (key: string) => void
  onSelectEvent: (id: string, day: string) => void
  onEventContextMenu: EventContextHandler
  canDragEvent: (event: CalendarEvent) => boolean
  scheduleDrag: ScheduleDrag
}) {
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="grid shrink-0 grid-cols-7">
        {WEEKDAY_HEADERS.map((d) => (
          <div
            key={d}
            className="border-b border-black/8 py-2 text-center text-[11px] font-semibold text-black/45 dark:border-white/10 dark:text-white/45"
          >
            {d}
          </div>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-7 grid-rows-6">
      {month.cells.map((cell, i) => {
        if (!cell.date) {
          return (
            <div
              key={`empty-${i}`}
              className="h-full min-h-0 border-b border-r border-black/5 dark:border-white/5"
            />
          )
        }
        const dayEvents = layoutEventsForDay(events, cell.date, scheduleDrag.preview).sort(
          (a, b) => {
            if (a.allDay !== b.allDay) return a.allDay ? -1 : 1
            return new Date(a.start).getTime() - new Date(b.start).getTime()
          },
        )
        const active = cell.date === selected
        return (
          <div
            key={cell.date}
            data-calendar-day={cell.date}
            data-calendar-drop="all-day"
            className={cn(
              "flex h-full min-h-0 flex-col border-b border-r p-1",
              cell.inMonth
                ? "border-black/8 dark:border-white/10"
                : "border-black/5 bg-black/[0.015] dark:border-white/5 dark:bg-white/[0.015]",
              cell.inMonth && active && "bg-[#4285f4]/8",
              cell.inMonth && cell.isToday && "bg-black/[0.03] dark:bg-white/[0.04]",
            )}
          >
            <button
              type="button"
              onClick={() => {
                if (cell.date) onSelectDay(cell.date)
              }}
              className={cn(
                "mb-1 flex size-7 items-center justify-center self-start rounded-full text-[12px] font-semibold tabular-nums",
                !cell.inMonth && "text-black/35 dark:text-white/35",
                cell.inMonth && cell.isToday && "bg-[#4285f4] text-white",
                cell.inMonth && active && !cell.isToday && "bg-black/10 dark:bg-white/15",
                !cell.inMonth && cell.isToday && "bg-[#4285f4]/75 text-white",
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
                  monthCell
                  dayKey={cell.date ?? undefined}
                  draggable={canDragEvent(event)}
                  onMovePointerDown={(e) => scheduleDrag.startMove(event, e, cell.date!)}
                  onConsumeDragClick={scheduleDrag.consumeClickIfDragged}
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
    </div>
  )
}

const weekTimeRowClass = `repeat(${gridHourCount()}, minmax(0, 1fr))`

function WeekGrid({
  week,
  events,
  selected,
  clockFormat,
  hours,
  onSelectDay,
  onSelectEvent,
  onCommitTime,
  onEventContextMenu,
  canDragEvent,
  scheduleDrag,
}: {
  week: ReturnType<typeof weekDays>
  selected: string
  clockFormat: ClockFormat
  events: CalendarEvent[]
  hours: number[]
  onSelectDay: (key: string) => void
  onSelectEvent: (id: string) => void
  onCommitTime: (draft: CalendarCreateDraft) => void
  onEventContextMenu: EventContextHandler
  canDragEvent: (event: CalendarEvent) => boolean
  scheduleDrag: ScheduleDrag
}) {
  const timeAreaRef = useRef<HTMLDivElement>(null)
  const [gridHeightPx, setGridHeightPx] = useState(0)
  const weekKey = week.map((d) => d.date).join(",")

  useEffect(() => {
    const el = timeAreaRef.current
    if (!el) return
    const sync = () => {
      const h = el.clientHeight
      if (h > 0) setGridHeightPx(h)
    }
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(el)
    return () => ro.disconnect()
  }, [weekKey])

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="grid shrink-0 grid-cols-[3.5rem_repeat(7,1fr)] border-b border-black/8 dark:border-white/10">
        <div />
        {week.map((d) => {
          const dayEvents = layoutEventsForDay(events, d.date, scheduleDrag.preview)
          const allDay = dayEvents.filter((e) => e.allDay)
          return (
            <div
              key={d.date}
              data-calendar-day={d.date}
              data-calendar-drop="all-day"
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
              <div
                className={cn(
                  "max-h-28 space-y-0.5 overflow-y-auto px-1 pb-1.5",
                  allDay.length === 0 && "min-h-5",
                )}
              >
                {allDay.map((event) => (
                  <CalendarEventRow
                    key={event.id}
                    event={event}
                    clockFormat={clockFormat}
                    chip
                    dayKey={d.date}
                    draggable={canDragEvent(event)}
                    onMovePointerDown={(e) => scheduleDrag.startMove(event, e, d.date)}
                    onConsumeDragClick={scheduleDrag.consumeClickIfDragged}
                    onSelect={() => onSelectEvent(event.id)}
                    onContextMenu={(x, y) => onEventContextMenu(event, x, y)}
                  />
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <div ref={timeAreaRef} className="min-h-0 flex-1 overflow-hidden">
        <div className="grid h-full min-h-0 grid-cols-[3.5rem_repeat(7,1fr)]">
          <div
            className="grid h-full min-h-0 border-r border-black/8 dark:border-white/10"
            style={{ gridTemplateRows: weekTimeRowClass }}
          >
            {hours.map((h) => (
              <div
                key={h}
                className="flex min-h-0 items-start justify-end border-b border-black/5 pr-2 pt-0.5 text-[10px] tabular-nums leading-none text-black/35 dark:border-white/5 dark:text-white/35"
              >
                {formatClock(`2000-01-01T${String(h).padStart(2, "0")}:00:00`, clockFormat)}
              </div>
            ))}
          </div>
          {week.map((d) => (
            <div
              key={d.date}
              data-calendar-day={d.date}
              data-calendar-drop="time"
              className="relative h-full min-h-0 border-l border-black/8 dark:border-white/10"
            >
              <div
                className="absolute inset-0 grid min-h-0"
                style={{ gridTemplateRows: weekTimeRowClass }}
                aria-hidden
              >
                {hours.map((h) => (
                  <div key={h} className="min-h-0 border-b border-black/5 dark:border-white/5" />
                ))}
              </div>
              <div className="relative h-full min-h-0">
                <CalendarTimeGridInteraction
                  dayKey={d.date}
                  gridHeightPx={gridHeightPx}
                  onCommit={onCommitTime}
                  disabled={scheduleDrag.isDragging}
                />
                {gridHeightPx > 0
                  ? layoutTimedBlocksColumns(
                      layoutEventsForDay(events, d.date, scheduleDrag.preview),
                      d.date,
                      gridHeightPx,
                    ).map((layout) => (
                      <TimedEventBlock
                        key={layout.event.id}
                        layout={layout}
                        clockFormat={clockFormat}
                        dayKey={d.date}
                        draggable={canDragEvent(layout.event)}
                        onMovePointerDown={(e) => scheduleDrag.startMove(layout.event, e, d.date)}
                        onResizePointerDown={(e) => scheduleDrag.startResize(layout.event, e)}
                        onConsumeDragClick={scheduleDrag.consumeClickIfDragged}
                        onSelect={() => onSelectEvent(layout.event.id)}
                        onContextMenu={(x, y) => onEventContextMenu(layout.event, x, y)}
                      />
                    ))
                  : null}
                {d.isToday && gridHeightPx > 0 ? (
                  <CalendarNowLine gridHeightPx={gridHeightPx} />
                ) : null}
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
  gridHeightPx,
  onSelectEvent,
  selectedEventId,
  onCommitTime,
  onEventContextMenu,
  canDragEvent,
  scheduleDrag,
}: {
  dayKey: string
  events: CalendarEvent[]
  clockFormat: ClockFormat
  hours: number[]
  gridHeightPx: number
  onSelectEvent: (id: string) => void
  selectedEventId: string | null
  onCommitTime: (draft: CalendarCreateDraft) => void
  onEventContextMenu: EventContextHandler
  canDragEvent: (event: CalendarEvent) => boolean
  scheduleDrag: ScheduleDrag
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const dayEvents = layoutEventsForDay(events, dayKey, scheduleDrag.preview)
  const allDay = dayEvents.filter((e) => e.allDay)
  const isToday = dateKeyFromDate(new Date()) === dayKey

  useEffect(() => {
    if (!isToday) return
    const id = window.requestAnimationFrame(() => scrollTimeGridToNow(scrollRef.current))
    return () => window.cancelAnimationFrame(id)
  }, [dayKey, isToday])

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div
        data-calendar-day={dayKey}
        data-calendar-drop="all-day"
        className={cn(
          "border-b border-black/8 px-2 py-2 dark:border-white/10",
          allDay.length === 0 && "min-h-9",
        )}
      >
        <div className="flex flex-wrap gap-1">
          {allDay.map((event) => (
            <CalendarEventRow
              key={event.id}
              event={event}
              clockFormat={clockFormat}
              chip
              dayKey={dayKey}
              draggable={canDragEvent(event)}
              onMovePointerDown={(e) => scheduleDrag.startMove(event, e, dayKey)}
              onConsumeDragClick={scheduleDrag.consumeClickIfDragged}
              onSelect={() => onSelectEvent(event.id)}
              onContextMenu={(x, y) => onEventContextMenu(event, x, y)}
            />
          ))}
        </div>
      </div>
      <div
        ref={scrollRef}
        data-calendar-time-scroll=""
        className="notch-scroll min-h-0 flex-1 basis-0 overflow-y-auto scroll-smooth"
      >
        <div className="grid grid-cols-[3.5rem_1fr]" style={{ minHeight: gridHeightPx }}>
          <div>
            {hours.map((h) => (
              <div
                key={h}
                className="border-b border-black/5 pr-2 text-right text-[10px] tabular-nums text-black/35 dark:border-white/5"
                style={{ height: CALENDAR_HOUR_HEIGHT_PX }}
              >
                {formatClock(`${dayKey}T${String(h).padStart(2, "0")}:00:00`, clockFormat)}
              </div>
            ))}
          </div>
          <div
            data-calendar-day={dayKey}
            data-calendar-drop="time"
            className="relative border-l border-black/8 dark:border-white/10"
          >
            <div className="relative" style={{ height: gridHeightPx }}>
              {hours.map((h) => (
                <div
                  key={h}
                  className="border-b border-black/5 dark:border-white/5"
                  style={{ height: CALENDAR_HOUR_HEIGHT_PX }}
                />
              ))}
              <CalendarTimeGridInteraction
                dayKey={dayKey}
                gridHeightPx={gridHeightPx}
                onCommit={onCommitTime}
                disabled={scheduleDrag.isDragging}
              />
              {layoutTimedBlocksColumns(
                layoutEventsForDay(events, dayKey, scheduleDrag.preview),
                dayKey,
                gridHeightPx,
              ).map((layout) => (
                <TimedEventBlock
                  key={layout.event.id}
                  layout={layout}
                  clockFormat={clockFormat}
                  showTimeRange
                  selected={selectedEventId === layout.event.id}
                  dayKey={dayKey}
                  draggable={canDragEvent(layout.event)}
                  onMovePointerDown={(e) => scheduleDrag.startMove(layout.event, e, dayKey)}
                  onResizePointerDown={(e) => scheduleDrag.startResize(layout.event, e)}
                  onConsumeDragClick={scheduleDrag.consumeClickIfDragged}
                  onSelect={() => onSelectEvent(layout.event.id)}
                  onContextMenu={(x, y) => onEventContextMenu(layout.event, x, y)}
                />
              ))}
              {isToday ? <CalendarNowLine gridHeightPx={gridHeightPx} /> : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
