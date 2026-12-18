import { useEffect } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion } from "motion/react"
import { AlertTriangle, X } from "lucide-react"
import type { CalendarEvent } from "../../lib/calendar"
import { formatEventSchedule } from "../../lib/calendar"
import type { ClockFormat } from "../../config/settings"
import { notchUi } from "../../lib/island-motion"
import { cn } from "../../lib/utils"

type Props = {
  event: CalendarEvent | null
  open: boolean
  deleting?: boolean
  clockFormat: ClockFormat
  onClose: () => void
  onConfirm: () => void
}

export function CalendarDeleteEventDialog({
  event,
  open,
  deleting,
  clockFormat,
  onClose,
  onConfirm,
}: Props) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !deleting) {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, deleting, onClose])

  if (!open || !event) return null

  const schedule = formatEventSchedule(event, clockFormat)

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[235] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm dark:bg-black/55"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={notchUi}
          onClick={() => {
            if (!deleting) onClose()
          }}
          role="presentation"
        >
          <motion.div
            className="w-full max-w-sm overflow-hidden rounded-2xl border border-black/10 bg-[#f7f7f5] shadow-2xl dark:border-white/10 dark:bg-[#161616]"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={notchUi}
            onClick={(e) => e.stopPropagation()}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="calendar-delete-title"
            aria-describedby="calendar-delete-desc"
          >
            <div className="flex items-start gap-3 border-b border-black/8 px-4 py-3 dark:border-white/10">
              <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-red-500/10 text-red-600 dark:text-red-400">
                <AlertTriangle className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <h2
                  id="calendar-delete-title"
                  className="text-[16px] font-semibold tracking-tight text-black/90 dark:text-white/95"
                >
                  Delete event?
                </h2>
                <p
                  id="calendar-delete-desc"
                  className="mt-1 text-[13px] leading-snug text-black/55 dark:text-white/55"
                >
                  This removes the event from your Google Calendar. You can’t undo this from
                  Notch.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={deleting}
                aria-label="Close"
                className="shrink-0 rounded-full p-1.5 text-black/45 hover:bg-black/5 disabled:opacity-40 dark:text-white/45 dark:hover:bg-white/10"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-1 px-4 py-3 text-[13px] text-black/80 dark:text-white/85">
              <p className="font-semibold">{event.summary}</p>
              <p className="text-black/45 dark:text-white/45">{schedule}</p>
            </div>

            <div className="flex justify-end gap-2 border-t border-black/8 px-4 py-3 dark:border-white/10">
              <button
                type="button"
                disabled={deleting}
                onClick={onClose}
                className="rounded-full px-4 py-2 text-[13px] font-semibold text-black/55 hover:bg-black/5 disabled:opacity-50 dark:text-white/55 dark:hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={onConfirm}
                className={cn(
                  "rounded-full bg-red-600 px-4 py-2 text-[13px] font-semibold text-white hover:bg-red-700 disabled:opacity-50 dark:bg-red-500 dark:hover:bg-red-600",
                )}
              >
                {deleting ? "Deleting…" : "Delete"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}