import { useCallback, useMemo, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { useSettings } from "../config/settings-store"
import {
  buildCalendarMonth,
  defaultSelectedForMonth,
  startOfMonth,
} from "../lib/calendar-month"
import {
  canDeleteCalendarEvent,
  eventsOnDay,
  filterEventsByHiddenCalendars,
  googleCalendarEventRef,
  mergeCalendarSources,
  moveGoogleCalendarEvent,
  createGoogleCalendarEvent,
  upcomingEvents,
  type CalendarEvent,
  type CalendarSnapshot,
  type CreateCalendarEventInput,
} from "../lib/calendar"
import { CalendarCreateEventModal, type CalendarCreateDraft } from "./desktop/CalendarCreateEventModal"
import { usePeopleOptional } from "../context/PeopleContext"
import { withCalendarColorOverrides } from "../lib/calendar-colors"
import { usePanelLayout } from "../lib/panel-layout"
import { cn, formatShortDate } from "../lib/utils"
import { PanelPageHeader } from "./desktop/PanelPageHeader"
import { CalendarDesktopView } from "./desktop/CalendarDesktopView"
import { CalendarEventDetailModal } from "./desktop/CalendarEventDetailModal"
import { CalendarEventRow } from "./CalendarEventRow"
import { CalendarPanelDesktopSkeleton } from "./desktop/DesktopSkeleton"
import { hasElectronBridge } from "../lib/platform/electron-bridge"
import { isPocketNotchShell } from "../lib/platform/runtime"
import { MobileIntegrationNotice } from "./mobile/MobileIntegrationNotice"
import { MobileKvPendingNotice } from "./mobile/MobileKvPendingNotice"
import { MobileSupabaseSyncNote } from "./mobile/MobileSupabaseSyncNote"
import { CalendarColorProvider, useCalendarColorContext } from "../context/CalendarColorContext"
import {
  shouldShowIntegrationBootSkeleton,
  shouldShowIntegrationSetup,
} from "../lib/integration-panel-state"

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"]

type Props = {
  snapshot: CalendarSnapshot
  loading?: boolean
  refreshing?: boolean
  onRefresh?: (force?: boolean) => void
  connecting?: boolean
  onConnect?: () => void
  onDisconnect?: () => void
}

export function CalendarPanel(props: Props) {
  return (
    <CalendarColorProvider snapshot={props.snapshot}>
      <CalendarPanelBody {...props} />
    </CalendarColorProvider>
  )
}

function CalendarPanelBody({
  snapshot,
  loading,
  refreshing,
  onRefresh,
  connecting,
  onConnect,
  onDisconnect,
}: Props) {
  const settings = useSettings()
  const {
    overrides: calendarColorOverrides,
    calendarColorsById,
    resolvedCalendarColorsById,
  } = useCalendarColorContext()
  const desktop = usePanelLayout() === "desktop"
  const clockFormat = settings.clock.format
  const hiddenIds = settings.calendar.hiddenCalendarIds
  const visibleEvents = useMemo(
    () => filterEventsByHiddenCalendars(snapshot.events, hiddenIds ?? []),
    [snapshot.events, hiddenIds],
  )
  const [viewMonth, setViewMonth] = useState(() => startOfMonth(new Date()))
  const [selected, setSelected] = useState(() => new Date().toISOString().slice(0, 10))
  const [detailEventId, setDetailEventId] = useState<string | null>(null)
  const [movingCalendar, setMovingCalendar] = useState(false)
  const [createDraft, setCreateDraft] = useState<CalendarCreateDraft | null>(null)
  const peopleCtx = usePeopleOptional()

  const calendars = useMemo(
    () => withCalendarColorOverrides(mergeCalendarSources(snapshot), calendarColorOverrides),
    [snapshot, calendarColorOverrides],
  )
  const activeWritableCalendars = useMemo(() => {
    const hidden = new Set(hiddenIds ?? [])
    return calendars.filter((c) => c.writable === true && !hidden.has(c.id))
  }, [calendars, hiddenIds])

  const moveEventToCalendar = useCallback(
    (event: CalendarEvent, destinationCalendarId: string) => {
      const ref = googleCalendarEventRef(event)
      if (!ref || ref.calendarId === destinationCalendarId) return
      if (!canDeleteCalendarEvent(event, calendars)) return

      setMovingCalendar(true)
      void (async () => {
        const result = await moveGoogleCalendarEvent({
          calendarId: ref.calendarId,
          eventId: ref.eventId,
          destinationCalendarId,
        })
        setMovingCalendar(false)
        if (!result.ok) return
        setDetailEventId(result.event.id)
        void onRefresh?.()
      })()
    },
    [calendars, onRefresh],
  )

  const detailEvent = useMemo(
    () => visibleEvents.find((e) => e.id === detailEventId) ?? null,
    [visibleEvents, detailEventId],
  )

  const month = useMemo(
    () =>
      buildCalendarMonth(
        visibleEvents,
        viewMonth,
        calendarColorOverrides,
        calendarColorsById,
        resolvedCalendarColorsById,
      ),
    [
      visibleEvents,
      viewMonth,
      calendarColorOverrides,
      calendarColorsById,
      resolvedCalendarColorsById,
    ],
  )

  const next = useMemo(() => upcomingEvents(visibleEvents, 3), [visibleEvents])
  const dayEvents = useMemo(
    () =>
      eventsOnDay(visibleEvents, selected).sort(
        (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime(),
      ),
    [visibleEvents, selected],
  )

  const shiftMonth = (delta: number) => {
    setViewMonth((m) => {
      const nextMonth = startOfMonth(new Date(m.getFullYear(), m.getMonth() + delta, 1))
      setSelected((prev) => defaultSelectedForMonth(nextMonth, prev))
      return nextMonth
    })
  }

  const hasCalendarDisplayData = snapshot.configured || snapshot.connected

  if (shouldShowIntegrationBootSkeleton(desktop, loading, hasCalendarDisplayData)) {
    return (
      <CalendarPanelDesktopSkeleton
        refreshing={refreshing}
        onRefresh={onRefresh ? () => onRefresh(true) : undefined}
      />
    )
  }

  const mobileCalendar = isPocketNotchShell() && !hasElectronBridge()

  if (shouldShowIntegrationSetup(snapshot.configured, loading)) {
    return (
      <div
        className="notch-scroll flex h-full flex-col items-center justify-center px-4 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-[15px] font-semibold tracking-tight">Calendar</p>
        {mobileCalendar ? (
          <MobileIntegrationNotice integration="Google Calendar" className="mt-3 w-full text-left" />
        ) : (
          <p className="mt-2 text-[12px] text-black/45 dark:text-white/45">
            Add Google OAuth credentials to <span className="font-medium">.env</span> and restart
            Notch.
          </p>
        )}
      </div>
    )
  }

  const supabaseMeta =
    "fromSupabase" in snapshot && snapshot.fromSupabase
      ? {
          fromSupabase: true as const,
          syncedAt: "syncedAt" in snapshot ? (snapshot.syncedAt as number | null) : null,
          stale: "stale" in snapshot ? Boolean(snapshot.stale) : false,
        }
      : null

  if (!snapshot.connected) {
    return (
      <div
        className="notch-scroll flex h-full flex-col items-center justify-center gap-3 px-4 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-[15px] font-semibold tracking-tight">Calendar</p>
        {mobileCalendar && snapshot.error === "sync_pending" ? (
          <MobileKvPendingNotice integration="Calendar" className="w-full max-w-sm text-left" />
        ) : mobileCalendar ? (
          <MobileIntegrationNotice integration="Google Calendar" className="w-full text-left" />
        ) : (
          <p className="text-[12px] text-black/45 dark:text-white/45">
            {snapshot.error ?? "Connect your Google account to see upcoming events."}
          </p>
        )}
        {onConnect && !mobileCalendar ? (
          <button
            type="button"
            disabled={connecting}
            onClick={onConnect}
            className="rounded-full bg-[#4285f4] px-4 py-2 text-[12px] font-semibold text-white disabled:opacity-50"
          >
            {connecting ? "Waiting for browser…" : "Connect Google Calendar"}
          </button>
        ) : null}
      </div>
    )
  }

  if (desktop) {
    return (
      <div className="flex h-full min-h-0 flex-1 flex-col">
        <CalendarDesktopView
          snapshot={snapshot}
          clockFormat={clockFormat}
          refreshing={refreshing}
          onRefresh={onRefresh}
          onDisconnect={onDisconnect}
        />
      </div>
    )
  }

  const saveCreatedEvent = (input: CreateCalendarEventInput) => {
    void (async () => {
      const result = await createGoogleCalendarEvent(input)
      if (!result.ok) return
      setCreateDraft(null)
      setSelected(result.event.start.slice(0, 10))
      setDetailEventId(result.event.id)
      if (input.personIds?.length && peopleCtx?.linkToEvent) {
        for (const personId of input.personIds) {
          await peopleCtx.linkToEvent(result.event, personId)
        }
      }
      void onRefresh?.()
    })()
  }

  const monthNav = (
    <div className="flex items-center gap-1">
      <button
        type="button"
        aria-label="Previous month"
        onClick={() => shiftMonth(-1)}
        className="rounded-full p-1 text-black/45 hover:bg-black/5 dark:text-white/45 dark:hover:bg-white/10"
      >
        <ChevronLeft className="size-4" aria-hidden />
      </button>
      <p className="min-w-0 flex-1 truncate text-center text-[14px] font-semibold tracking-tight">
        {month.monthLabel}
      </p>
      <button
        type="button"
        aria-label="Next month"
        onClick={() => shiftMonth(1)}
        className="rounded-full p-1 text-black/45 hover:bg-black/5 dark:text-white/45 dark:hover:bg-white/10"
      >
        <ChevronRight className="size-4" aria-hidden />
      </button>
    </div>
  )

  const monthGrid = (
    <div className="min-w-0">
      <div className="mb-1.5 grid grid-cols-7 gap-0.5 text-center text-[10px] font-medium text-black/35 dark:text-white/35">
        {WEEKDAYS.map((d, i) => (
          <span key={`${d}-${i}`}>{d}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {month.cells.map((cell, i) => {
          if (!cell.date) {
            return <span key={`pad-${i}`} className="aspect-square min-h-7" />
          }
          const active = cell.date === selected
          const primaryColor = cell.eventColors[0]
          return (
            <button
              key={cell.date}
              type="button"
              onClick={() => {
                if (cell.date) setSelected(cell.date)
              }}
              className={cn(
                "flex aspect-square min-h-7 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-semibold tabular-nums transition-colors",
                active
                  ? "bg-black/10 ring-2 dark:bg-white/15"
                  : cell.isToday
                    ? "bg-black/6 ring-1 ring-black/15 dark:bg-white/10 dark:ring-white/20"
                    : "hover:bg-black/5 dark:hover:bg-white/8",
                !cell.inMonth && !active && "text-black/35 dark:text-white/40",
                cell.inMonth && !active && !cell.isToday && "text-black/70 dark:text-white/80",
              )}
              style={
                active && primaryColor
                  ? { boxShadow: `inset 0 0 0 2px ${primaryColor}` }
                  : undefined
              }
            >
              <span>{cell.day}</span>
              {cell.eventColors.length > 0 ? (
                <span className="flex max-w-full justify-center gap-px px-0.5">
                  {cell.eventColors.map((c) => (
                    <span
                      key={c}
                      className="size-1 shrink-0 rounded-full"
                      style={{ backgroundColor: c }}
                      aria-hidden
                    />
                  ))}
                </span>
              ) : (
                <span className="size-1" aria-hidden />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )

  return (
    <div
      className="notch-scroll flex h-full flex-col pr-1"
      onClick={(e) => e.stopPropagation()}
    >
      <PanelPageHeader className="mb-3 flex items-start justify-between gap-2 pr-10">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold tracking-tight">Calendar</p>
          <p className="mt-1 text-[12px] text-black/45 dark:text-white/45">Google Calendar</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {onRefresh ? (
            <button
              type="button"
              onClick={() => onRefresh(true)}
              className="rounded-full px-2.5 py-1 text-[11px] font-medium text-black/45 hover:bg-black/5 dark:text-white/45 dark:hover:bg-white/10"
            >
              {refreshing ? "…" : "Refresh"}
            </button>
          ) : null}
        </div>
      </PanelPageHeader>
      {supabaseMeta ? <MobileSupabaseSyncNote meta={supabaseMeta} className="mb-2 px-0.5" /> : null}
      {snapshot.error && snapshot.error !== "sync_pending" ? (
        <p className="mb-3 text-[12px] text-red-400">{snapshot.error}</p>
      ) : null}
      <div className="mb-4">{monthNav}</div>
      <div className="mb-5">{monthGrid}</div>
      <section className="mb-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-black/40 dark:text-white/40">
            {formatShortDate(selected + "T12:00:00")}
          </p>
          {hasElectronBridge() && activeWritableCalendars.length > 0 ? (
            <button
              type="button"
              onClick={() =>
                setCreateDraft({
                  dayKey: selected,
                  startMin: 9 * 60,
                  endMin: 10 * 60,
                })
              }
              className="rounded-full bg-[#4285f4] px-3 py-1 text-[11px] font-semibold text-white"
            >
              Add event
            </button>
          ) : null}
        </div>
        <ul className="mt-2 space-y-2">
          {dayEvents.length === 0 ? (
            <li className="list-none text-[13px] text-black/40 dark:text-white/40">
              Nothing scheduled
            </li>
          ) : (
            dayEvents.map((event) => (
              <CalendarEventRow
                key={event.id}
                event={event}
                clockFormat={clockFormat}
                onSelect={() => setDetailEventId(event.id)}
              />
            ))
          )}
        </ul>
      </section>
      <section>
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-black/40 dark:text-white/40">
          Coming up
        </p>
        <ul className="mt-2 space-y-2">
          {next.length === 0 ? (
            <li className="list-none text-[13px] text-black/40 dark:text-white/40">
              No upcoming events
            </li>
          ) : (
            next.map((event) => (
              <CalendarEventRow
                key={event.id}
                event={event}
                clockFormat={clockFormat}
                compact
                onSelect={() => setDetailEventId(event.id)}
              />
            ))
          )}
        </ul>
      </section>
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
    </div>
  )
}
