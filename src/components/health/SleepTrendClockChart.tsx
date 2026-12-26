import { useMemo } from "react"
import { useClockFormat } from "../../config/settings-store"
import { dateFromWakeDateKey, type SleepTrendSlot } from "../../lib/sleep-calendar"
import {
  buildSleepClockAxis,
  dateFromWakeRelativeMinutes,
  minuteToVerticalFraction,
  wakeRelativeMinutes,
} from "../../lib/sleep-trend-clock"
import { useSleepStageColors } from "../../hooks/useSleepStageColors"
import type { SleepStageColors } from "../../lib/sleep-stage-colors"
import { cn, formatClock, formatShortDate } from "../../lib/utils"

type Props = {
  slots: SleepTrendSlot[]
  colors?: SleepStageColors
  className?: string
  compact?: boolean
}

export function SleepTrendClockChart({ slots, colors: colorsProp, className, compact }: Props) {
  const settingsColors = useSleepStageColors()
  const colors = colorsProp ?? settingsColors
  const clockFormat = useClockFormat()
  const yAxisWidth = clockFormat === "12h" ? "3.15rem" : "2.55rem"

  const axis = useMemo(() => buildSleepClockAxis(slots), [slots])
  const labelWakeKey = useMemo(() => {
    for (let i = slots.length - 1; i >= 0; i--) {
      if (slots[i]?.point) return slots[i]!.wakeDateKey
    }
    return slots[slots.length - 1]?.wakeDateKey ?? slots[0]?.wakeDateKey ?? ""
  }, [slots])

  const plotH = compact ? 132 : 168

  if (slots.length === 0) return null

  return (
    <div className={cn("flex gap-2", className)}>
      <div
        className="relative shrink-0 text-[8px] font-medium tabular-nums text-black/35 dark:text-white/35"
        style={{ height: plotH, width: compact ? yAxisWidth : `calc(${yAxisWidth} + 0.25rem)` }}
        aria-hidden
      >
        {axis.ticks.map((tick) => {
          const top = minuteToVerticalFraction(tick, axis) * plotH
          const label = labelWakeKey
            ? formatClock(dateFromWakeRelativeMinutes(labelWakeKey, tick), clockFormat)
            : ""
          return (
            <span
              key={tick}
              className="absolute right-0 -translate-y-1/2 leading-none"
              style={{ top }}
            >
              {label}
            </span>
          )
        })}
      </div>

      <div className="min-w-0 flex-1">
        <div className="relative" style={{ height: plotH }}>
          {axis.ticks.map((tick) => {
            const top = minuteToVerticalFraction(tick, axis) * plotH
            return (
              <div
                key={`grid-${tick}`}
                className="pointer-events-none absolute left-0 right-0 border-t border-black/[0.06] dark:border-white/[0.08]"
                style={{ top }}
              />
            )
          })}

          <div className="absolute inset-0 flex justify-between gap-0.5 sm:gap-1">
            {slots.map((slot) => {
              if (!slot.point) {
                return <div key={slot.wakeDateKey} className="min-w-0 flex-1" aria-hidden />
              }

              const p = slot.point
              const startM = wakeRelativeMinutes(p.sleepStart, slot.wakeDateKey)
              const endM = wakeRelativeMinutes(p.time, slot.wakeDateKey)
              const topPx = minuteToVerticalFraction(startM, axis) * plotH
              const bottomPx = minuteToVerticalFraction(endM, axis) * plotH
              const barH = Math.max(4, bottomPx - topPx)
              const asleepLabel = formatClock(p.sleepStart, clockFormat)
              const wakeLabel = formatClock(p.time, clockFormat)
              const tip = `${formatShortDate(p.time)} · ${asleepLabel} – ${wakeLabel}`

              return (
                <div
                  key={slot.wakeDateKey}
                  className="relative min-w-0 flex-1"
                  title={tip}
                >
                  <div
                    className={cn(
                      "absolute left-1/2 flex w-full -translate-x-1/2 flex-col overflow-hidden rounded-md border border-black/[0.06] dark:border-white/10",
                      compact ? "max-w-[22px]" : "max-w-[28px]",
                    )}
                    style={{ top: topPx, height: barH }}
                    role="img"
                    aria-label={tip}
                  >
                    {(["deep", "rem", "light", "awake"] as const).map((key) => {
                      const pct = p.stages[key]
                      if (pct <= 0) return null
                      return (
                        <span
                          key={key}
                          className="w-full min-h-0"
                          style={{
                            flexGrow: pct,
                            backgroundColor: colors[key],
                          }}
                        />
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="mt-1 flex justify-between gap-0.5 sm:gap-1">
          {slots.map((slot) => {
            const weekday = dateFromWakeDateKey(slot.wakeDateKey).toLocaleDateString(undefined, {
              weekday: "narrow",
            })
            return (
              <span
                key={slot.wakeDateKey}
                className={cn(
                  "min-w-0 flex-1 truncate text-center text-[8px] tabular-nums",
                  slot.point
                    ? "text-black/35 dark:text-white/35"
                    : "text-black/20 dark:text-white/20",
                )}
              >
                {weekday}
              </span>
            )
          })}
        </div>
      </div>
    </div>
  )
}