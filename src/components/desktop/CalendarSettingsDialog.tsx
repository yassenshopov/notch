import { useEffect, useMemo } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion } from "motion/react"
import { X } from "lucide-react"
import { updateSettings, useSettings } from "../../config/settings-store"
import { mergeCalendarSources, type CalendarSnapshot } from "../../lib/calendar"
import { isValidCalendarColor, withCalendarColorOverrides } from "../../lib/calendar-colors"
import { notchUi } from "../../lib/island-motion"
import { SegmentedControl } from "../SegmentedControl"
import { CalendarSourceList } from "./CalendarSourceList"

type Props = {
  open: boolean
  snapshot: CalendarSnapshot
  onClose: () => void
  onDisconnect?: () => void
  onConnect?: () => void
  connecting?: boolean
}

export function CalendarSettingsDialog({
  open,
  snapshot,
  onClose,
  onDisconnect,
  onConnect,
  connecting,
}: Props) {
  const settings = useSettings()
  const hiddenIds = settings.calendar.hiddenCalendarIds ?? []
  const colorOverrides = settings.calendar.calendarColors ?? {}
  const pollMs = settings.calendar.pollIntervalMs ?? 300_000
  const calendars = useMemo(
    () => withCalendarColorOverrides(mergeCalendarSources(snapshot), colorOverrides),
    [snapshot, colorOverrides],
  )

  const toggleCalendar = (calendarId: string) => {
    const hidden = new Set(hiddenIds)
    if (hidden.has(calendarId)) hidden.delete(calendarId)
    else hidden.add(calendarId)
    void updateSettings({
      calendar: { ...settings.calendar, hiddenCalendarIds: [...hidden] },
    })
  }

  const setCalendarColor = (calendarId: string, color: string | null) => {
    const next = { ...colorOverrides }
    if (!color || !isValidCalendarColor(color)) {
      delete next[calendarId]
    } else {
      next[calendarId] = color
    }
    void updateSettings({
      calendar: { ...settings.calendar, calendarColors: next },
    })
  }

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

  if (!open) return null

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
            className="flex max-h-[min(32rem,90vh)] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-black/10 bg-[#f7f7f5] shadow-2xl dark:border-white/10 dark:bg-[#161616]"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={notchUi}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="calendar-settings-title"
          >
            <div className="flex items-center justify-between border-b border-black/8 px-6 py-4 dark:border-white/10">
              <h2
                id="calendar-settings-title"
                className="text-[16px] font-semibold tracking-tight text-black/90 dark:text-white/95"
              >
                Calendar settings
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

            <div className="notch-scroll min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-black/40 dark:text-white/40">
                  Refresh
                </p>
                <SegmentedControl
                  variant="bordered"
                  value={String(pollMs)}
                  options={[
                    { value: "120000", label: "2m" },
                    { value: "300000", label: "5m" },
                    { value: "600000", label: "10m" },
                  ]}
                  onChange={(v) =>
                    void updateSettings({
                      calendar: {
                        ...settings.calendar,
                        pollIntervalMs: Number(v),
                        hiddenCalendarIds: settings.calendar.hiddenCalendarIds ?? [],
                        calendarColors: settings.calendar.calendarColors ?? {},
                      },
                    })
                  }
                />
              </div>

              {snapshot.connected ? (
                <div>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-black/40 dark:text-white/40">
                    My calendars
                  </p>
                  <p className="mb-3 text-[11px] leading-snug text-black/45 dark:text-white/45">
                    Toggle visibility and pick colors (saved in your Notch settings).
                  </p>
                  <CalendarSourceList
                    calendars={calendars}
                    hiddenIds={hiddenIds}
                    colorOverrides={colorOverrides}
                    onToggle={toggleCalendar}
                    onColorChange={setCalendarColor}
                  />
                </div>
              ) : onConnect ? (
                <div>
                  <p className="mb-3 text-[12px] leading-snug text-black/50 dark:text-white/50">
                    Connect your Google account to sync calendars and events.
                  </p>
                  <button
                    type="button"
                    disabled={connecting}
                    onClick={() => {
                      onConnect()
                      onClose()
                    }}
                    className="w-full rounded-full bg-[#4285f4] px-4 py-2.5 text-[13px] font-semibold text-white disabled:opacity-50"
                  >
                    {connecting ? "Waiting for browser…" : "Connect Google Calendar"}
                  </button>
                </div>
              ) : null}
            </div>

            {onDisconnect && snapshot.connected ? (
              <div className="border-t border-black/8 px-6 py-4 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    onDisconnect()
                    onClose()
                  }}
                  className="w-full rounded-full border border-red-500/25 px-4 py-2.5 text-[13px] font-semibold text-red-600 hover:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/15"
                >
                  Disconnect Google Calendar
                </button>
              </div>
            ) : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}