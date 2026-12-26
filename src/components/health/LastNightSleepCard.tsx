import { Info, TriangleAlert } from "lucide-react"
import { useMemo } from "react"
import { useClockFormat } from "../../config/settings-store"
import type { SleepInsight } from "../../lib/sleep-insights"
import {
  asleepDurationMs,
  formatSleepDuration,
  formatSleepDurationWords,
  stageDurationsMs,
  type SleepSessionSummary,
} from "../../lib/sleep-analytics"
import { useSleepStageColors } from "../../hooks/useSleepStageColors"
import { textColorOnSolidCalendarColor } from "../../lib/google-calendar-colors"
import { cn, formatClock } from "../../lib/utils"

const BAR_STAGES = [
  { key: "awake" as const, label: "Awake" },
  { key: "rem" as const, label: "REM" },
  { key: "light" as const, label: "Core" },
  { key: "deep" as const, label: "Deep" },
] as const

type StageKey = (typeof BAR_STAGES)[number]["key"]

type Props = {
  night: SleepSessionSummary
  insights?: SleepInsight[]
  className?: string
}

export function LastNightSleepCard({ night, insights = [], className }: Props) {
  const clockFormat = useClockFormat()
  const colors = useSleepStageColors()

  const wakeDateLabel = useMemo(() => {
    return new Date(night.sleepEnd).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    })
  }, [night.sleepEnd])

  const asleepMs = useMemo(
    () => asleepDurationMs(night.durationMs, night.stages),
    [night.durationMs, night.stages],
  )
  const stageMs = useMemo(
    () => stageDurationsMs(night.durationMs, night.stages),
    [night.durationMs, night.stages],
  )

  const fellAsleepLabel = formatClock(night.sleepStart, clockFormat)
  const awakeLabel = formatClock(night.sleepEnd, clockFormat)

  const barSegments = useMemo(() => {
    return BAR_STAGES.map(({ key, label }) => ({
      key,
      label,
      ms: stageMs[key],
      color: colors[key],
    }))
      .filter((s) => s.ms > 0)
      .sort((a, b) => a.ms - b.ms)
  }, [stageMs, colors])

  return (
    <div
      className={cn(
        "rounded-2xl border border-black/[0.07] bg-black/[0.02] p-5 dark:border-white/10 dark:bg-white/[0.03]",
        className,
      )}
    >
      <header className="grid grid-cols-[1fr_auto_1fr] items-baseline gap-2">
        <p className="text-[13px] font-semibold tracking-tight text-black/55 dark:text-white/55">
          {wakeDateLabel}
        </p>
        <p className="text-center text-[2rem] font-bold tabular-nums leading-tight tracking-tight text-black/90 dark:text-white/95 sm:text-[2.15rem]">
          {formatSleepDurationWords(asleepMs)}
        </p>
        <span aria-hidden />
      </header>

      <div className="mt-6">
        <div
          className="flex h-12 w-full gap-1.5"
          role="img"
          aria-label={`Sleep stages, ${formatSleepDuration(night.durationMs)} in bed, ${fellAsleepLabel} to ${awakeLabel}`}
        >
          {barSegments.map((s) => (
            <StageSegment key={s.key} segment={s} />
          ))}
        </div>
        <div className="mt-2 flex justify-between gap-3 text-[11px] font-semibold tabular-nums text-black/65 dark:text-white/70">
          <span>{fellAsleepLabel}</span>
          <span>{awakeLabel}</span>
        </div>
      </div>

      {insights.length > 0 ? (
        <ul className="mt-4 space-y-2 border-t border-black/[0.06] pt-3.5 dark:border-white/10">
          {insights.map((row) => (
            <li key={row.id} className="flex gap-2.5">
              {row.severity === "warn" ? (
                <TriangleAlert
                  className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                  strokeWidth={2}
                  aria-hidden
                />
              ) : (
                <Info
                  className="mt-0.5 size-3.5 shrink-0 text-black/40 dark:text-white/45"
                  strokeWidth={2}
                  aria-hidden
                />
              )}
              <p
                className={cn(
                  "text-[11px] leading-snug",
                  row.severity === "warn"
                    ? "text-amber-950/85 dark:text-amber-100/90"
                    : "text-black/55 dark:text-white/55",
                )}
              >
                {row.message}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

function StageSegment({
  segment,
}: {
  segment: { key: StageKey; label: string; ms: number; color: string }
}) {
  const duration = formatSleepDuration(segment.ms)
  const textColor = textColorOnSolidCalendarColor(segment.color)
  const tip = `${segment.label} · ${duration}`

  return (
    <div
      className="group relative flex h-12 min-w-[2.75rem] flex-1 items-center justify-center overflow-visible rounded-xl px-1"
      style={{
        flexGrow: segment.ms,
        flexBasis: 0,
        backgroundColor: segment.color,
      }}
      title={tip}
      aria-label={tip}
    >
      <span
        className="pointer-events-none absolute bottom-[calc(100%+6px)] left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-lg border border-black/10 bg-[#f7f7f5] px-2 py-1 text-[10px] font-medium text-black/80 [@media(hover:hover)]:group-hover:block dark:border-white/12 dark:bg-[#222228] dark:text-white/90"
        role="tooltip"
      >
        {tip}
      </span>
      <span
        className="max-w-full truncate px-0.5 text-[10px] font-semibold tabular-nums leading-tight"
        style={{ color: textColor }}
      >
        {duration}
      </span>
    </div>
  )
}