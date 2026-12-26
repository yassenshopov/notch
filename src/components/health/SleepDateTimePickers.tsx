import { format } from "date-fns"
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { CalendarDays, Clock } from "lucide-react"
import { DayPicker } from "react-day-picker"
import type { ClockFormat } from "../../config/settings"
import { useSettings } from "../../config/settings-store"
import { localDateKeyFromDate, parseLocalDateTime } from "../../lib/sleep-log-draft"
import { cn, formatClock } from "../../lib/utils"
import "react-day-picker/style.css"

const triggerClass =
  "mt-1 flex w-full items-center gap-2 rounded-xl border border-black/10 bg-white/90 px-3 py-2.5 text-left text-[13px] tabular-nums text-black/90 dark:border-white/15 dark:bg-black/40 dark:text-white/92"

function parseTime24(time: string): { hour: number; minute: number } {
  const [hh, mm] = time.split(":").map(Number)
  return { hour: hh ?? 0, minute: mm ?? 0 }
}

function toTime24(hour: number, minute: number): string {
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${pad(hour)}:${pad(minute)}`
}

function useFloatingMenu(open: boolean, onClose: () => void, options?: { minWidth?: number }) {
  const minWidth = options?.minWidth ?? 280
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [menuStyle, setMenuStyle] = useState<{
    top: number
    left: number
    width: number
  } | null>(null)

  const placeMenu = useCallback(() => {
    const btn = triggerRef.current
    if (!btn) return
    const rect = btn.getBoundingClientRect()
    const gap = 6
    const margin = 12
    const width = Math.max(rect.width, minWidth)
    let left = rect.left
    if (left + width > window.innerWidth - margin) {
      left = window.innerWidth - margin - width
    }
    left = Math.max(margin, left)
    let top = rect.bottom + gap
    const estimatedHeight = 320
    if (top + estimatedHeight > window.innerHeight - margin) {
      top = Math.max(margin, rect.top - gap - estimatedHeight)
    }
    setMenuStyle({ top, left, width })
  }, [minWidth])

  useLayoutEffect(() => {
    if (!open) return
    placeMenu()
  }, [open, placeMenu])

  useEffect(() => {
    if (!open) return
    const onScroll = () => placeMenu()
    window.addEventListener("resize", placeMenu)
    window.addEventListener("scroll", onScroll, true)
    return () => {
      window.removeEventListener("resize", placeMenu)
      window.removeEventListener("scroll", onScroll, true)
    }
  }, [open, placeMenu])

  useEffect(() => {
    if (!open) return
    const onPointer = (e: MouseEvent) => {
      const t = e.target as Node
      if (triggerRef.current?.contains(t) || menuRef.current?.contains(t)) return
      onClose()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    document.addEventListener("mousedown", onPointer)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onPointer)
      document.removeEventListener("keydown", onKey)
    }
  }, [open, onClose])

  return { triggerRef, menuRef, menuStyle }
}

export function SleepDatePicker({
  value,
  onChange,
  className,
}: {
  value: string
  onChange: (dateKey: string) => void
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const { triggerRef, menuRef, menuStyle } = useFloatingMenu(open, close, { minWidth: 320 })

  const selected = useMemo(() => parseLocalDateTime(value, "12:00"), [value])
  const label = useMemo(
    () => format(selected, "EEE, MMM d, yyyy"),
    [selected],
  )

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(triggerClass, className)}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <CalendarDays className="size-4 shrink-0 text-black/40 dark:text-white/45" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-black/85 dark:text-white/90">{label}</span>
      </button>
      {open && menuStyle && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              role="dialog"
              aria-label="Choose date"
              className="sleep-rdp fixed z-[220] box-border max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-black/10 bg-[#f7f7f5] p-3 shadow-lg dark:border-white/12 dark:bg-[#161616]"
              style={{
                top: menuStyle.top,
                left: menuStyle.left,
                width: menuStyle.width,
                minWidth: 320,
              }}
            >
              <DayPicker
                mode="single"
                selected={selected}
                defaultMonth={selected}
                onSelect={(day) => {
                  if (!day) return
                  onChange(localDateKeyFromDate(day))
                  close()
                }}
                captionLayout="dropdown"
                startMonth={new Date(2015, 0)}
                endMonth={new Date(new Date().getFullYear() + 1, 11)}
              />
            </div>,
            document.body,
          )
        : null}
    </>
  )
}

function TimeColumn({
  label,
  values,
  selected,
  onSelect,
  formatValue,
}: {
  label: string
  values: number[]
  selected: number
  onSelect: (v: number) => void
  formatValue: (v: number) => string
}) {
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-value="${selected}"]`)
    el?.scrollIntoView({ block: "center" })
  }, [selected])

  return (
    <div className="min-w-0 flex-1">
      <p className="mb-1 text-center text-[9px] font-semibold uppercase tracking-wide text-black/40 dark:text-white/40">
        {label}
      </p>
      <div
        ref={listRef}
        className="notch-scroll max-h-40 overflow-y-auto rounded-xl bg-black/[0.03] dark:bg-white/[0.05]"
      >
        {values.map((v) => {
          const active = v === selected
          return (
            <button
              key={v}
              type="button"
              data-value={v}
              onClick={() => onSelect(v)}
              className={cn(
                "block w-full px-2 py-1.5 text-center text-[13px] tabular-nums",
                active
                  ? "bg-indigo-600 font-semibold text-white"
                  : "text-black/70 hover:bg-black/[0.05] dark:text-white/75 dark:hover:bg-white/10",
              )}
            >
              {formatValue(v)}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function SleepTimePicker({
  value,
  onChange,
  clockFormat: clockFormatProp,
  className,
}: {
  value: string
  onChange: (time: string) => void
  clockFormat?: ClockFormat
  className?: string
}) {
  const settingsFormat = useSettings().clock.format
  const clockFormat = clockFormatProp ?? settingsFormat
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const { triggerRef, menuRef, menuStyle } = useFloatingMenu(open, close)

  const { hour, minute } = parseTime24(value)
  const dateAnchor = useMemo(() => {
    const d = new Date()
    d.setHours(hour, minute, 0, 0)
    return d.toISOString()
  }, [hour, minute])

  const label = formatClock(dateAnchor, clockFormat)
  const minutes = useMemo(() => Array.from({ length: 60 }, (_, i) => i), [])

  const hour12 = clockFormat === "12h"
  const period = hour >= 12 ? "PM" : "AM"
  const hour12Value = hour % 12 === 0 ? 12 : hour % 12
  const hours12List = useMemo(() => Array.from({ length: 12 }, (_, i) => i + 1), [])
  const hours24List = useMemo(() => Array.from({ length: 24 }, (_, i) => i), [])

  const setHour12 = (h12: number, mer: "AM" | "PM") => {
    let h = h12 % 12
    if (mer === "PM") h += 12
    onChange(toTime24(h, minute))
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(triggerClass, className)}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Clock className="size-4 shrink-0 text-black/40 dark:text-white/45" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-black/85 dark:text-white/90">{label}</span>
      </button>
      {open && menuStyle && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              role="dialog"
              aria-label="Choose time"
              className="fixed z-[220] rounded-2xl border border-black/10 bg-[#f7f7f5] p-3 shadow-lg dark:border-white/12 dark:bg-[#161616]"
              style={{
                top: menuStyle.top,
                left: menuStyle.left,
                width: Math.max(menuStyle.width, hour12 ? 220 : 180),
              }}
            >
              <div className="flex gap-2">
                {hour12 ? (
                  <>
                    <TimeColumn
                      label="Hour"
                      values={hours12List}
                      selected={hour12Value}
                      onSelect={(h12) => setHour12(h12, period)}
                      formatValue={(v) => String(v)}
                    />
                    <TimeColumn
                      label="Min"
                      values={minutes}
                      selected={minute}
                      onSelect={(m) => onChange(toTime24(hour, m))}
                      formatValue={(v) => String(v).padStart(2, "0")}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="mb-1 text-center text-[9px] font-semibold uppercase tracking-wide text-black/40 dark:text-white/40">
                        Period
                      </p>
                      <div className="flex flex-col gap-1">
                        {(["AM", "PM"] as const).map((mer) => (
                          <button
                            key={mer}
                            type="button"
                            onClick={() => setHour12(hour12Value, mer)}
                            className={cn(
                              "rounded-lg px-2 py-2 text-[13px] font-semibold",
                              period === mer
                                ? "bg-indigo-600 text-white"
                                : "bg-black/[0.04] text-black/65 dark:bg-white/[0.06] dark:text-white/75",
                            )}
                          >
                            {mer}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <TimeColumn
                      label="Hour"
                      values={hours24List}
                      selected={hour}
                      onSelect={(h) => onChange(toTime24(h, minute))}
                      formatValue={(v) => String(v).padStart(2, "0")}
                    />
                    <TimeColumn
                      label="Min"
                      values={minutes}
                      selected={minute}
                      onSelect={(m) => onChange(toTime24(hour, m))}
                      formatValue={(v) => String(v).padStart(2, "0")}
                    />
                  </>
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}