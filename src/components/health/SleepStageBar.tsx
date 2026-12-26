import { useSleepStageColors } from "../../hooks/useSleepStageColors"
import type { SleepStageBreakdown } from "../../lib/sleep-analytics"
import type { SleepStageColors } from "../../lib/sleep-stage-colors"
import { cn } from "../../lib/utils"

type Props = {
  stages: SleepStageBreakdown
  /** Override settings (e.g. live preview in Settings) */
  colors?: SleepStageColors
  className?: string
  heightClass?: string
  showLegend?: boolean
}

const STAGE_ORDER = [
  { key: "deep" as const, label: "Deep" },
  { key: "rem" as const, label: "REM" },
  { key: "light" as const, label: "Light" },
  { key: "awake" as const, label: "Awake" },
]

export function SleepStageBar({
  stages,
  colors: colorsProp,
  className,
  heightClass = "h-3",
  showLegend = false,
}: Props) {
  const settingsColors = useSleepStageColors()
  const colors = colorsProp ?? settingsColors

  const segments = STAGE_ORDER.map(({ key }) => ({
    key,
    pct: stages[key],
    color: colors[key],
  })).filter((s) => s.pct > 0.05)

  return (
    <div className={className}>
      <div
        className={cn(
          "flex w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/10",
          heightClass,
        )}
        role="img"
        aria-label={`Sleep stages: ${segments.map((s) => `${s.key} ${s.pct.toFixed(0)}%`).join(", ")}`}
      >
        {segments.map((s) => (
          <span
            key={s.key}
            className="h-full min-w-0 transition-[width] duration-300"
            style={{ width: `${s.pct}%`, backgroundColor: s.color }}
          />
        ))}
      </div>
      {showLegend ? (
        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-black/50 dark:text-white/50">
          {STAGE_ORDER.map(({ key, label }) => (
            <li key={key} className="flex items-center gap-1.5">
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: colors[key] }}
              />
              <span>
                {label}{" "}
                <span className="tabular-nums text-black/70 dark:text-white/70">
                  {stages[key].toFixed(0)}%
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}