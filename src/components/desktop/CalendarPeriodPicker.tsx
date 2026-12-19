import { useEffect, useMemo, useRef, useState } from "react"
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react"
import { buildCalendarMonth, startOfMonth } from "../../lib/calendar-month"
import {
  anchorLabel,
  dateKeyFromDate,
  startOfWeek,
  startOfYear,
  type CalendarViewMode,
} from "../../lib/calendar-views"
import { cn } from "../../lib/utils"

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

const WEEK_HEADERS = ["M", "T", "W", "T", "F", "S", "S"]

type Props = {
  mode: CalendarViewMode
  anchor: Date
  onApply: (next: Date) => void
}

export function CalendarPeriodPickerButton({ mode, anchor, onApply }: Props) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointer = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    window.addEventListener("mousedown", onPointer)
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("mousedown", onPointer)
      window.removeEventListener("keydown", onKey)
    }
  }, [open])

  const pick = (next: Date) => {
    onApply(next)
    setOpen(false)
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
        className="flex max-w-[min(20rem,48vw)] items-center gap-0.5 rounded-lg px-2 py-1 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
      >
        <span className="truncate text-[18px] font-semibold tracking-tight whitespace-nowrap tabular-nums">
          {anchorLabel(mode, anchor)}
        </span>
        <ChevronDown
          className={cn("size-4 shrink-0 text-black/40 transition-transform dark:text-white/40", open && "rotate-180")}
          aria-hidden
        />
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label="Choose date"
          className="absolute top-full left-1/2 z-50 mt-1.5 -translate-x-1/2 rounded-xl border border-black/10 bg-[#f7f7f7] p-3 dark:border-white/12 dark:bg-[#1a1a1a]"
          onClick={(e) => e.stopPropagation()}
        >
          {mode === "year" ? (
            <YearPicker anchor={anchor} onPick={pick} />
          ) : mode === "month" ? (
            <MonthYearPicker anchor={anchor} onPick={pick} />
          ) : (
            <DayPicker mode={mode} anchor={anchor} onPick={pick} />
          )}
        </div>
      ) : null}
    </div>
  )
}

function YearPicker({ anchor, onPick }: { anchor: Date; onPick: (d: Date) => void }) {
  const center = anchor.getFullYear()
  const years = useMemo(() => {
    const out: number[] = []
    for (let y = center - 12; y <= center + 12; y++) out.push(y)
    return out
  }, [center])

  return (
    <ul className="notch-scroll max-h-[16rem] w-[6.5rem] overflow-y-auto py-0.5">
      {years.map((year) => {
        const active = year === anchor.getFullYear()
        return (
          <li key={year}>
            <button
              type="button"
              onClick={() => onPick(startOfYear(new Date(year, 0, 1)))}
              className={cn(
                "w-full rounded-lg px-3 py-1.5 text-center text-[13px] font-medium tabular-nums",
                active
                  ? "bg-[#4285f4] text-white"
                  : "text-black/75 hover:bg-black/[0.06] dark:text-white/80 dark:hover:bg-white/[0.08]",
              )}
            >
              {year}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function MonthYearPicker({ anchor, onPick }: { anchor: Date; onPick: (d: Date) => void }) {
  const [year, setYear] = useState(anchor.getFullYear())

  useEffect(() => {
    setYear(anchor.getFullYear())
  }, [anchor])

  const monthIndex = anchor.getMonth()

  return (
    <div className="w-[14.5rem]">
      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="Previous year"
          onClick={() => setYear((y) => y - 1)}
          className="rounded-full p-1 hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="text-[14px] font-semibold tabular-nums">{year}</span>
        <button
          type="button"
          aria-label="Next year"
          onClick={() => setYear((y) => y + 1)}
          className="rounded-full p-1 hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {MONTHS.map((label, index) => {
          const active = year === anchor.getFullYear() && index === monthIndex
          return (
            <button
              key={label}
              type="button"
              onClick={() => onPick(startOfMonth(new Date(year, index, 1, 12, 0, 0, 0)))}
              className={cn(
                "rounded-lg px-2 py-2 text-[12px] font-semibold",
                active
                  ? "bg-[#4285f4] text-white"
                  : "text-black/75 hover:bg-black/[0.06] dark:text-white/80 dark:hover:bg-white/[0.08]",
              )}
            >
              {label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function DayPicker({
  mode,
  anchor,
  onPick,
}: {
  mode: "week" | "day"
  anchor: Date
  onPick: (d: Date) => void
}) {
  const [viewMonth, setViewMonth] = useState(() => startOfMonth(anchor))

  useEffect(() => {
    setViewMonth(startOfMonth(anchor))
  }, [anchor])

  const grid = useMemo(() => buildCalendarMonth([], viewMonth), [viewMonth])
  const selectedKey = dateKeyFromDate(anchor)
  const weekKeys = useMemo(() => {
    if (mode !== "week") return null
    const days = []
    const start = startOfWeek(anchor)
    for (let i = 0; i < 7; i++) {
      const d = new Date(start)
      d.setDate(start.getDate() + i)
      days.push(dateKeyFromDate(d))
    }
    return new Set(days)
  }, [mode, anchor])

  return (
    <div className="w-[16.5rem]">
      <div className="mb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => setViewMonth((m) => startOfMonth(new Date(m.getFullYear(), m.getMonth() - 1, 1)))}
          className="rounded-full p-1 hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="text-[13px] font-semibold">{grid.monthLabel}</span>
        <button
          type="button"
          aria-label="Next month"
          onClick={() => setViewMonth((m) => startOfMonth(new Date(m.getFullYear(), m.getMonth() + 1, 1)))}
          className="rounded-full p-1 hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {WEEK_HEADERS.map((d, i) => (
          <div
            key={`${d}-${i}`}
            className="py-1 text-center text-[10px] font-semibold text-black/40 dark:text-white/40"
          >
            {d}
          </div>
        ))}
        {grid.cells.map((cell, i) => {
          if (!cell.date) {
            return <div key={`pad-${i}`} className="size-8" aria-hidden />
          }
          const inWeek = weekKeys?.has(cell.date)
          const selected = cell.date === selectedKey
          return (
            <button
              key={cell.date}
              type="button"
              onClick={() => onPick(new Date(`${cell.date}T12:00:00`))}
              className={cn(
                "flex size-8 items-center justify-center rounded-full text-[12px] font-semibold tabular-nums",
                selected && "bg-[#4285f4] text-white",
                !selected && inWeek && "bg-[#4285f4]/15 text-[#1a73e8] dark:text-[#8ab4f8]",
                !selected && !inWeek && cell.isToday && "bg-black/10 dark:bg-white/12",
                !selected &&
                  !inWeek &&
                  !cell.isToday &&
                  !cell.inMonth &&
                  "text-black/35 hover:bg-black/[0.04] dark:text-white/40 dark:hover:bg-white/[0.06]",
                !selected &&
                  !inWeek &&
                  !cell.isToday &&
                  cell.inMonth &&
                  "text-black/80 hover:bg-black/[0.06] dark:text-white/85 dark:hover:bg-white/[0.08]",
              )}
            >
              {cell.day}
            </button>
          )
        })}
      </div>
    </div>
  )
}