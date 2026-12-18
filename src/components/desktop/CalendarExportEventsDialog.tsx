import { useEffect, useMemo, useState } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion } from "motion/react"
import { Check, Copy, X } from "lucide-react"
import {
  buildCalendarEventsExport,
  type CalendarEvent,
} from "../../lib/calendar"
import { dateKeyFromDate } from "../../lib/calendar-views"
import { startOfMonth } from "../../lib/calendar-month"
import { notchUi } from "../../lib/island-motion"
import { cn } from "../../lib/utils"

type Props = {
  open: boolean
  events: CalendarEvent[]
  defaultStart?: string
  defaultEnd?: string
  onClose: () => void
}

export function CalendarExportEventsDialog({
  open,
  events,
  defaultStart,
  defaultEnd,
  onClose,
}: Props) {
  const [startKey, setStartKey] = useState("")
  const [endKey, setEndKey] = useState("")
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    const now = new Date()
    const monthStart = startOfMonth(now)
    const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0)
    setStartKey(defaultStart ?? dateKeyFromDate(monthStart))
    setEndKey(defaultEnd ?? dateKeyFromDate(monthEnd))
    setCopied(false)
    setCopyError(null)
  }, [open, defaultStart, defaultEnd])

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

  const rangeValid = startKey.length > 0 && endKey.length > 0 && startKey <= endKey

  const exportDoc = useMemo(() => {
    if (!rangeValid) return null
    return buildCalendarEventsExport(events, startKey, endKey)
  }, [events, startKey, endKey, rangeValid])

  const json = useMemo(
    () => (exportDoc ? JSON.stringify(exportDoc, null, 2) : ""),
    [exportDoc],
  )

  const copy = async () => {
    if (!json) return
    setCopyError(null)
    try {
      await navigator.clipboard.writeText(json)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopyError("Could not copy. Select the text below and copy manually.")
    }
  }

  if (!open) return null

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[225] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm dark:bg-black/55"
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
            aria-labelledby="calendar-export-title"
          >
            <div className="flex items-center justify-between border-b border-black/8 px-4 py-3 dark:border-white/10">
              <div>
                <h2
                  id="calendar-export-title"
                  className="text-[16px] font-semibold tracking-tight text-black/90 dark:text-white/95"
                >
                  Export events
                </h2>
                <p className="mt-0.5 text-[12px] text-black/45 dark:text-white/45">
                  JSON from events Notch already has loaded (visible calendars).
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="rounded-full p-1.5 text-black/45 hover:bg-black/5 dark:text-white/45 dark:hover:bg-white/10"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 border-b border-black/8 px-4 py-3 dark:border-white/10">
              <label className="block text-[12px] font-medium text-black/70 dark:text-white/75">
                Start date
                <input
                  type="date"
                  value={startKey}
                  onChange={(e) => setStartKey(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/10 bg-white/70 px-3 py-2 text-[13px] dark:border-white/15 dark:bg-white/5"
                />
              </label>
              <label className="block text-[12px] font-medium text-black/70 dark:text-white/75">
                End date
                <input
                  type="date"
                  value={endKey}
                  min={startKey || undefined}
                  onChange={(e) => setEndKey(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/10 bg-white/70 px-3 py-2 text-[13px] dark:border-white/15 dark:bg-white/5"
                />
              </label>
            </div>

            {!rangeValid ? (
              <p className="px-4 py-3 text-[12px] text-red-500">Pick a valid start and end date.</p>
            ) : (
              <p className="px-4 pt-3 text-[12px] text-black/45 dark:text-white/45">
                {exportDoc?.eventCount ?? 0} event{exportDoc?.eventCount === 1 ? "" : "s"} in range
              </p>
            )}

            <motion.div className="min-h-0 flex-1 px-4 pb-2" layout>
              <textarea
                readOnly
                value={json}
                aria-label="Exported calendar JSON"
                className="notch-scroll h-48 w-full resize-none rounded-xl border border-black/10 bg-black/[0.03] p-3 font-mono text-[11px] leading-relaxed text-black/80 dark:border-white/15 dark:bg-white/[0.04] dark:text-white/85"
              />
            </motion.div>

            {copyError ? <p className="px-4 pb-2 text-[12px] text-red-500">{copyError}</p> : null}

            <div className="flex justify-end gap-2 border-t border-black/8 px-4 py-3 dark:border-white/10">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full px-4 py-2 text-[13px] font-semibold text-black/55 hover:bg-black/5 dark:text-white/55 dark:hover:bg-white/10"
              >
                Close
              </button>
              <button
                type="button"
                disabled={!rangeValid || !json}
                onClick={() => void copy()}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full bg-[#1a73e8] px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-50",
                )}
              >
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                {copied ? "Copied" : "Copy JSON"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}