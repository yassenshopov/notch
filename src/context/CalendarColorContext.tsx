import { createContext, useContext, useMemo, type ReactNode } from "react"
import { useSettings } from "../config/settings-store"
import { mergeCalendarSources, type CalendarSnapshot } from "../lib/calendar"
import { resolveCalendarColor } from "../lib/calendar-colors"

export type CalendarColorContextValue = {
  overrides: Record<string, string>
  /** Google-synced calendar color per calendar id (before Notch overrides). */
  calendarColorsById: Record<string, string>
  /** Effective list colors (Google + Notch overrides) for calendar-id fallback. */
  resolvedCalendarColorsById: Record<string, string>
}

const CalendarColorContext = createContext<CalendarColorContextValue>({
  overrides: {},
  calendarColorsById: {},
  resolvedCalendarColorsById: {},
})

export function CalendarColorProvider({
  snapshot,
  children,
}: {
  snapshot: CalendarSnapshot
  children: ReactNode
}) {
  const overrides = useSettings().calendar.calendarColors ?? {}
  const { calendarColorsById, resolvedCalendarColorsById } = useMemo(() => {
    const google: Record<string, string> = {}
    const resolved: Record<string, string> = {}
    mergeCalendarSources(snapshot).forEach((cal, index) => {
      google[cal.id] = cal.color
      resolved[cal.id] = resolveCalendarColor(cal.id, cal.color, overrides, index)
    })
    return { calendarColorsById: google, resolvedCalendarColorsById: resolved }
  }, [snapshot, overrides])

  const value = useMemo(
    () => ({ overrides, calendarColorsById, resolvedCalendarColorsById }),
    [overrides, calendarColorsById, resolvedCalendarColorsById],
  )

  return <CalendarColorContext.Provider value={value}>{children}</CalendarColorContext.Provider>
}

export function useCalendarColorContext() {
  return useContext(CalendarColorContext)
}

export function useCalendarColorOverrides() {
  return useCalendarColorContext().overrides
}