import { useMemo } from "react"
import { useSleepStageColors } from "../../hooks/useSleepStageColors"
import type { SleepStageBreakdown } from "../../lib/sleep-analytics"
import type { SleepStageColors } from "../../lib/sleep-stage-colors"
import { cn } from "../../lib/utils"

type Props = {
  stages: SleepStageBreakdown
  colors?: SleepStageColors
  size?: number
  className?: string
  centerLabel?: string
}

type Slice = { key: string; pct: number; color: string }

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180
  return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) }
}

function describeFullDonutRing(
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number,
) {
  const outerTop = polarToCartesian(cx, cy, outerRadius, 0)
  const outerBottom = polarToCartesian(cx, cy, outerRadius, 180)
  const innerTop = polarToCartesian(cx, cy, innerRadius, 0)
  const innerBottom = polarToCartesian(cx, cy, innerRadius, 180)
  return [
    `M ${outerTop.x} ${outerTop.y}`,
    `A ${outerRadius} ${outerRadius} 0 1 1 ${outerBottom.x} ${outerBottom.y}`,
    `A ${outerRadius} ${outerRadius} 0 1 1 ${outerTop.x} ${outerTop.y}`,
    `L ${innerTop.x} ${innerTop.y}`,
    `A ${innerRadius} ${innerRadius} 0 1 0 ${innerBottom.x} ${innerBottom.y}`,
    `A ${innerRadius} ${innerRadius} 0 1 0 ${innerTop.x} ${innerTop.y}`,
    "Z",
  ].join(" ")
}

function describeDonutWedge(
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number,
  startAngle: number,
  endAngle: number,
) {
  const outerStart = polarToCartesian(cx, cy, outerRadius, startAngle)
  const outerEnd = polarToCartesian(cx, cy, outerRadius, endAngle)
  const innerEnd = polarToCartesian(cx, cy, innerRadius, endAngle)
  const innerStart = polarToCartesian(cx, cy, innerRadius, startAngle)
  const largeArc = endAngle - startAngle > 180 ? "1" : "0"
  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerEnd.x} ${innerEnd.y}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${innerStart.x} ${innerStart.y}`,
    "Z",
  ].join(" ")
}

function buildWedges(slices: Slice[], total: number, size: number) {
  const cx = size / 2
  const cy = size / 2
  const outerRadius = size / 2 - 1
  const innerRadius = outerRadius * 0.58
  const gapDeg = slices.length > 1 ? 2 : 0
  const usable = 360 - gapDeg * slices.length
  let angle = 0
  const wedges: Array<{ key: string; d: string; color: string }> = []

  for (let index = 0; index < slices.length; index++) {
    const slice = slices[index]!
    const sweep = total > 0 ? (slice.pct / total) * usable : 0
    if (sweep <= 0.15) continue
    const pad = gapDeg > 0 ? gapDeg / 2 : 0
    const start = angle + pad
    const end = angle + sweep - pad
    angle += sweep + gapDeg
    if (end <= start) continue
    const span = end - start
    const d =
      slices.length === 1 || span >= 359.5
        ? describeFullDonutRing(cx, cy, innerRadius, outerRadius)
        : describeDonutWedge(cx, cy, innerRadius, outerRadius, start, end)
    wedges.push({ key: `${slice.key}-${index}`, d, color: slice.color })
  }
  return wedges
}

const STAGE_ORDER = ["deep", "rem", "light", "awake"] as const

export function SleepStageDonut({
  stages,
  colors: colorsProp,
  size = 48,
  className,
  centerLabel,
}: Props) {
  const settingsColors = useSleepStageColors()
  const colors = colorsProp ?? settingsColors

  const wedges = useMemo(() => {
    const slices: Slice[] = STAGE_ORDER.map((key) => ({
      key,
      pct: stages[key],
      color: colors[key],
    })).filter((s) => s.pct > 0.05)
    const total = slices.reduce((sum, s) => sum + s.pct, 0)
    if (total <= 0) return []
    return buildWedges(slices, total, size)
  }, [stages, colors, size])

  const ariaLabel = STAGE_ORDER.map((key) => `${key} ${stages[key].toFixed(0)}%`).join(", ")

  return (
    <span className={cn("relative inline-flex shrink-0", className)} role="img" aria-label={ariaLabel}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block">
        {wedges.length > 0 ? (
          wedges.map((seg) => <path key={seg.key} d={seg.d} fill={seg.color} />)
        ) : (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={size / 2 - 2}
            className="fill-black/[0.06] dark:fill-white/10"
          />
        )}
      </svg>
      {centerLabel ? (
        <span
          className="pointer-events-none absolute inset-0 flex items-center justify-center text-[10px] font-semibold tabular-nums text-black/70 dark:text-white/75"
          aria-hidden
        >
          {centerLabel}
        </span>
      ) : null}
    </span>
  )
}