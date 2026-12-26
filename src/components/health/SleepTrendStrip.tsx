import { useSleepStageColors } from "../../hooks/useSleepStageColors"
import { dateFromWakeDateKey, type SleepTrendSlot } from "../../lib/sleep-calendar"
import type { SleepStageColors } from "../../lib/sleep-stage-colors"
import { cn, formatShortDate } from "../../lib/utils"

type Props = {
  slots: SleepTrendSlot[]
  colors?: SleepStageColors
  className?: string
  /** Shorter bars for narrow bento tiles */
  compact?: boolean
}

export function SleepTrendStrip({ slots, colors: colorsProp, className, compact }: Props) {
  const settingsColors = useSleepStageColors()
  const colors = colorsProp ?? settingsColors
  if (slots.length === 0) return null

  const logged = slots.map((s) => s.point).filter((p) => p != null)
  const maxHours = Math.max(...logged.map((p) => p.durationHours), 0.5)
  const railH = compact ? 52 : 72
  const barScale = compact ? 44 : 64

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-end justify-between gap-0.5 sm:gap-1" style={{ minHeight: railH }}>
        {slots.map((slot) => {
          const weekday = dateFromWakeDateKey(slot.wakeDateKey).toLocaleDateString(undefined, {
            weekday: "narrow",
          })

          if (!slot.point) {
            return (
              <div
                key={slot.wakeDateKey}
                className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1"
                aria-hidden
              >
                <div
                  className={cn(
                    "w-full",
                    compact ? "max-w-[22px]" : "max-w-[28px]",
                  )}
                />
                <span className="max-w-full truncate text-[8px] tabular-nums text-black/20 dark:text-white/20">
                  {weekday}
                </span>
              </div>
            )
          }

          const p = slot.point
          const hFrac = p.durationHours / maxHours
          const barH = Math.max(compact ? 6 : 8, Math.round(hFrac * barScale))
          return (
            <div
              key={slot.wakeDateKey}
              className="flex min-w-0 flex-1 flex-col items-center gap-1"
              title={`${formatShortDate(p.time)} · ${p.durationHours.toFixed(1)}h`}
            >
              <div
                className={cn(
                  "flex w-full flex-col justify-end overflow-hidden rounded-md border border-black/[0.06] dark:border-white/10",
                  compact ? "max-w-[22px]" : "max-w-[28px]",
                )}
                style={{ height: barH }}
              >
                {(["deep", "rem", "light", "awake"] as const).map((key) => {
                  const pct = p.stages[key]
                  if (pct <= 0) return null
                  return (
                    <span
                      key={key}
                      className="w-full"
                      style={{
                        flexGrow: pct,
                        backgroundColor: colors[key],
                      }}
                    />
                  )
                })}
              </div>
              <span className="max-w-full truncate text-[8px] tabular-nums text-black/35 dark:text-white/35">
                {weekday}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}