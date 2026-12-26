import { useEffect } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion } from "motion/react"
import { X } from "lucide-react"
import { notchUi } from "../../lib/island-motion"
import { SleepStageColorsEditor } from "./SleepStageColorsEditor"

type Props = {
  open: boolean
  onClose: () => void
}

export function SleepStageColorsDialog({ open, onClose }: Props) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [open, onClose])

  if (typeof document === "undefined") return null

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[210] flex items-center justify-center bg-black/35 p-4 backdrop-blur-sm dark:bg-black/50"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={notchUi}
          onClick={onClose}
          role="presentation"
        >
          <motion.div
            className="flex w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-black/10 bg-[#f7f7f5] dark:border-white/10 dark:bg-[#161616]"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={notchUi}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="sleep-stage-colors-title"
          >
            <div className="border-b border-black/8 px-4 py-3.5 dark:border-white/10">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <h2
                    id="sleep-stage-colors-title"
                    className="text-[15px] font-semibold tracking-tight text-black/90 dark:text-white/92"
                  >
                    Sleep stage colors
                  </h2>
                  <p className="mt-0.5 text-[11px] leading-snug text-black/45 dark:text-white/45">
                    Bars and trend charts update live. Synced with Settings → Health.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={onClose}
                  className="shrink-0 rounded-full p-1.5 text-black/45 hover:bg-black/5 dark:text-white/45 dark:hover:bg-white/10"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>
            <div className="notch-scroll max-h-[min(70vh,24rem)] overflow-y-auto p-4">
              <SleepStageColorsEditor />
            </div>
            <div className="border-t border-black/8 px-4 py-3 dark:border-white/10">
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-xl bg-black py-2.5 text-[13px] font-semibold text-white dark:bg-white dark:text-black"
              >
                Done
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}