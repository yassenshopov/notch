import { createContext, useContext, useMemo, type ReactNode } from "react"
import { useSettings } from "../config/settings-store"
import { mergeCalendarSources, type CalendarSnapshot } from "../lib/calendar"

export type CalendarColorContextValue = {
  overrides: Record<string, string>
  /** Google-synced calendar color per calendar id (before Notch overrides). */
  calendarColorsById: Record<string, string>
}

const CalendarColorContext = createContext<CalendarColorContextValue>({
  overrides: {},
  calendarColorsById: {},
})

export function CalendarColorProvider({
  snapshot,
  children,
}: {
  snapshot: CalendarSnapshot
  children: ReactNode
}) {
  const overrides = useSettings().calendar.calendarColors ?? {}
  const calendarColorsById = useMemo(() => {
    const map: Record<string, string> = {}
    for (const cal of mergeCalendarSources(snapshot)) {
      map[cal.id] = cal.color
    }
    return map
  }, [snapshot])

  const value = useMemo(
    () => ({ overrides, calendarColorsById }),
    [overrides, calendarColorsById],
  )

  return <CalendarColorContext.Provider value={value}>{children}</CalendarColorContext.Provider>
}

export function useCalendarColorContext() {
  return useContext(CalendarColorContext)
}

export function useCalendarColorOverrides() {
  return useCalendarColorContext().overrides
}