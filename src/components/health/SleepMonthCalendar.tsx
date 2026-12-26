import { useMemo, useState } from "react"
import { ChevronLeft, ChevronRight, Pencil, Plus } from "lucide-react"
import type { SleepSession } from "../../lib/notch-sleep"
import {
  buildSleepMonth,
  dateInMonth,
  defaultSelectedForMonth,
  localDateKeyFromDate,
  startOfMonth,
} from "../../lib/sleep-calendar"
import { formatSleepDuration } from "../../lib/sleep-analytics"
import { cn } from "../../lib/utils"
import { SleepStageDonut } from "./SleepStageDonut"

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"]

type Props = {
  sessions: SleepSession[]
  className?: string
  compact?: boolean
  onAddSleep?: (wakeDateKey: string) => void
  onEditSleep?: (session: SleepSession) => void
}

export function SleepMonthCalendar({
  sessions,
  className,
  compact,
  onAddSleep,
  onEditSleep,
}: Props) {
  const [viewMonth, setViewMonth] = useState(() => startOfMonth(new Date()))
  const [selected, setSelected] = useState<string | null>(() => localDateKeyFromDate(new Date()))

  const month = useMemo(() => buildSleepMonth(sessions, viewMonth), [sessions, viewMonth])

  const selectedInView = selected != null && dateInMonth(selected, viewMonth)

  const shiftMonth = (delta: number) => {
    setViewMonth((m) => {
      const nextMonth = startOfMonth(new Date(m.getFullYear(), m.getMonth() + delta, 1))
      setSelected((prev) => defaultSelectedForMonth(nextMonth, prev))
      return nextMonth
    })
  }

  const donutSize = compact ? 42 : 48

  return (
    <div className={className}>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => shiftMonth(-1)}
          className="rounded-full p-1 text-black/45 hover:bg-black/5 dark:text-white/45 dark:hover:bg-white/10"
        >
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <p className="min-w-0 flex-1 truncate text-center text-[13px] font-semibold tracking-tight">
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

      <div className="mb-1.5 mt-3 grid grid-cols-7 gap-0.5 text-center text-[10px] font-medium text-black/35 dark:text-white/35">
        {WEEKDAYS.map((d, i) => (
          <span key={`${d}-${i}`}>{d}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-0.5">
        {month.cells.map((cell, i) => {
          if (!cell.date || cell.day == null) {
            return <span key={`pad-${i}`} className="aspect-square min-h-12" />
          }
          const active = selectedInView && cell.date === selected
          const summary = cell.summary
          const hasSleep = summary != null
          const canAdd = !hasSleep && cell.inMonth && onAddSleep

          return (
            <div
              key={cell.date}
              className={cn(
                "group relative aspect-square min-h-12 rounded-lg",
                !cell.inMonth && !active && "opacity-45",
              )}
            >
              {canAdd ? (
                <button
                  type="button"
                  aria-label={`Log sleep for ${cell.date}`}
                  title="Log sleep"
                  onClick={(e) => {
                    e.stopPropagation()
                    setSelected(cell.date!)
                    onAddSleep(cell.date!)
                  }}
                  className={cn(
                    "absolute right-0 top-0 z-10 flex size-5 items-center justify-center rounded-md",
                    "bg-indigo-600 text-white shadow-sm",
                    "opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100",
                    "[@media(hover:none)]:opacity-80",
                  )}
                >
                  <Plus className="size-3" strokeWidth={2.5} />
                </button>
              ) : null}
              {hasSleep && onEditSleep ? (
                <button
                  type="button"
                  aria-label={`Edit sleep for ${cell.date}`}
                  title="Edit sleep"
                  onClick={(e) => {
                    e.stopPropagation()
                    const full = sessions.find((s) => s.id === summary.id)
                    if (full) {
                      setSelected(cell.date!)
                      onEditSleep(full)
                    }
                  }}
                  className={cn(
                    "absolute right-0 top-0 z-10 flex size-5 items-center justify-center rounded-md",
                    "border border-black/10 bg-[#f7f7f5] text-black/65 shadow-sm dark:border-white/15 dark:bg-[#222] dark:text-white/75",
                    "opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100",
                    "[@media(hover:none)]:opacity-80",
                  )}
                >
                  <Pencil className="size-3" strokeWidth={2.25} />
                </button>
              ) : null}
              <button
                type="button"
                title={
                  hasSleep
                    ? `${cell.date} · ${formatSleepDuration(summary.durationMs)}`
                    : cell.date
                }
                onClick={() => setSelected(cell.date!)}
                className={cn(
                  "flex size-full flex-col items-center justify-center gap-0.5 rounded-lg p-0.5 transition-colors",
                  active && "bg-indigo-500/15",
                  !active && cell.isToday && "bg-black/6 dark:bg-white/10",
                  !active && !cell.isToday && "hover:bg-black/5 dark:hover:bg-white/8",
                )}
              >
                {hasSleep ? (
                  <SleepStageDonut
                    stages={summary.stages}
                    size={donutSize}
                    centerLabel={String(cell.day)}
                  />
                ) : (
                  <span
                    className={cn(
                      "flex size-12 items-center justify-center text-[12px] font-semibold tabular-nums",
                      cell.inMonth ? "text-black/55 dark:text-white/60" : "text-black/35 dark:text-white/40",
                      cell.isToday && "text-indigo-600 dark:text-indigo-400",
                    )}
                  >
                    {cell.day}
                  </span>
                )}
              </button>
            </div>
          )
        })}
      </div>

    </div>
  )
}