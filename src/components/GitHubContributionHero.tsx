import { useMemo, useState } from "react"
import {
  maxContributionCountAcross,
  type GitHubContributionWeek,
  type GitHubTodayBreakdown,
} from "../lib/github"
import { GitHubContributionHeatmap } from "./GitHubContributionHeatmap"
import { GitHubContributionIsometric } from "./GitHubContributionIsometric"
import type { GitHubHeatmapPaletteId } from "../lib/github-heatmap-palettes"
import type { HeroYearColumn } from "../lib/github-hero-period"
import {
  bestContributionDay,
  currentContributionStreak,
  iterContributionDays,
  longestContributionStreak,
} from "../lib/github-contribution-stats"
import { cn, formatShortDate } from "../lib/utils"
import { AnimatedNumber } from "./AnimatedNumber"

type Props = {
  weeks: GitHubContributionWeek[]
  total: number
  statsWindowDays: number
  calendarYear?: number
  variant: "desktop" | "year"
  weekLimit?: number
  dayBreakdownSeed?: GitHubTodayBreakdown | null
  heatmapPalette?: GitHubHeatmapPaletteId
  /** When set, render each calendar year side by side (newest left). */
  yearColumns?: HeroYearColumn[]
}

function formatRangeDate(iso: string) {
  const d = new Date(`${iso}T12:00:00`)
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
}

function windowDays(weeks: GitHubContributionWeek[], statsWindowDays: number) {
  const days = iterContributionDays(weeks)
  if (!Number.isFinite(statsWindowDays)) return days
  return days.slice(-statsWindowDays)
}

export function GitHubContributionHero({
  weeks,
  total,
  statsWindowDays,
  calendarYear,
  variant,
  weekLimit,
  dayBreakdownSeed,
  heatmapPalette,
  yearColumns,
}: Props) {
  const sideStats = useMemo(() => {
    const longest = longestContributionStreak(weeks)
    const streak = currentContributionStreak(weeks)
    const busiest = bestContributionDay(weeks, statsWindowDays)
    const span = windowDays(weeks, statsWindowDays)
    const range =
      span.length > 0
        ? `${formatRangeDate(span[0]!.date)} — ${formatRangeDate(span[span.length - 1]!.date)}`
        : null
    return { longest, streak, busiest, range }
  }, [weeks, statsWindowDays])

  const allTime = Boolean(yearColumns?.length)
  const allTimeScaleMax = useMemo(
    () => (yearColumns?.length ? maxContributionCountAcross(yearColumns.map((c) => c.weeks)) : undefined),
    [yearColumns],
  )
  const [hoveredDate, setHoveredDate] = useState<string | null>(null)

  return (
    <div className="w-full min-w-0" onClick={(e) => e.stopPropagation()}>
      <HeroFlankStats
        sideStats={sideStats}
        total={total}
        layout="mobile"
        className={cn("mb-6", !allTime && "lg:hidden")}
      />

      {allTime ? (
        <>
          <div className="flex w-full min-w-0 gap-8 overflow-x-auto overscroll-x-contain pb-1">
            {yearColumns!.map((column) => (
              <ContributionYearColumn
                key={column.year}
                column={column}
                heatmapPalette={heatmapPalette}
                scaleMaxCount={allTimeScaleMax}
                compact
              />
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="grid items-center gap-6 lg:grid-cols-[10.5rem_minmax(0,1fr)_10.5rem] lg:gap-8">
            <HeroFlankStats sideStats={sideStats} total={total} layout="left" className="hidden lg:flex" />
            <GitHubContributionIsometric
              weeks={weeks}
              weekLimit={weekLimit}
              heatmapPalette={heatmapPalette}
              className="min-w-0"
              highlightedDate={hoveredDate}
            />
            <HeroFlankStats sideStats={sideStats} total={total} layout="right" className="hidden lg:flex" />
          </div>
          <div className="mt-8 w-full min-w-0">
            <GitHubContributionHeatmap
              weeks={weeks}
              calendarYear={calendarYear}
              variant={variant}
              weekLimit={weekLimit}
              dayBreakdownSeed={dayBreakdownSeed}
              heatmapPalette={heatmapPalette}
              onHoverDayChange={setHoveredDate}
            />
          </div>
        </>
      )}
    </div>
  )
}

function ContributionYearColumn({
  column,
  heatmapPalette,
  variant = "year",
  weekLimit,
  dayBreakdownSeed,
  compact,
  showYearHeader = true,
  scaleMaxCount,
}: {
  column: HeroYearColumn
  heatmapPalette?: GitHubHeatmapPaletteId
  variant?: "desktop" | "year"
  weekLimit?: number
  dayBreakdownSeed?: GitHubTodayBreakdown | null
  compact?: boolean
  showYearHeader?: boolean
  scaleMaxCount?: number
}) {
  const [hoveredDate, setHoveredDate] = useState<string | null>(null)

  return (
    <section
      className={cn(
        "flex min-w-[min(100%,280px)] shrink-0 flex-col",
        compact ? "w-[min(72vw,320px)] flex-none" : "w-full min-w-0",
      )}
    >
      {showYearHeader ? (
        <header className="mb-3">
          <p className="text-[16px] font-semibold tracking-tight">{column.year}</p>
          <p className="text-[12px] text-black/45 dark:text-white/45">
            <AnimatedNumber value={column.total} format={(n) => n.toLocaleString()} /> contributions
          </p>
        </header>
      ) : null}
      <GitHubContributionIsometric
        weeks={column.weeks}
        weekLimit={Number.POSITIVE_INFINITY}
        heatmapPalette={heatmapPalette}
        className="min-w-0"
        maxHeight={compact ? "min(36vh, 300px)" : "min(46vh, 400px)"}
        highlightedDate={hoveredDate}
        scaleMaxCount={scaleMaxCount}
      />
      <div className={cn("w-full min-w-0", compact ? "mt-5" : "mt-8")}>
        <GitHubContributionHeatmap
          weeks={column.weeks}
          calendarYear={column.year}
          variant={variant}
          weekLimit={weekLimit}
          dayBreakdownSeed={dayBreakdownSeed}
          heatmapPalette={heatmapPalette}
          onHoverDayChange={setHoveredDate}
          scaleMaxCount={scaleMaxCount}
        />
      </div>
    </section>
  )
}

type SideStats = {
  longest: number
  streak: number
  busiest: { date: string; count: number } | null
  range: string | null
}

function HeroFlankStats({
  sideStats,
  total,
  layout,
  className,
}: {
  sideStats: SideStats
  total: number
  layout: "left" | "right" | "mobile"
  className?: string
}) {
  if (layout === "mobile") {
    return (
      <div className={cn("grid grid-cols-2 gap-x-6 gap-y-4", className)}>
        <FlankStat
          label="Longest streak"
          value={
            <AnimatedNumber
              value={sideStats.longest}
              suffix=" days"
              className="text-[15px] font-semibold tracking-tight"
            />
          }
        />
        <FlankStat
          label="Current streak"
          value={
            <AnimatedNumber
              value={sideStats.streak}
              suffix=" days"
              className="text-[15px] font-semibold tracking-tight"
            />
          }
        />
        <FlankStat
          label="Period total"
          value={
            <AnimatedNumber
              value={total}
              format={(n) => n.toLocaleString()}
              className="text-[15px] font-semibold tracking-tight"
            />
          }
          hint={sideStats.range ?? undefined}
        />
        <FlankStat
          label="Busiest day"
          value={
            sideStats.busiest ? (
              <AnimatedNumber
                value={sideStats.busiest.count}
                format={(n) => n.toLocaleString()}
                className="text-[15px] font-semibold tracking-tight"
              />
            ) : (
              <span className="text-[15px] font-semibold tracking-tight">—</span>
            )
          }
          hint={sideStats.busiest ? formatShortDate(sideStats.busiest.date) : "No activity yet"}
        />
      </div>
    )
  }

  if (layout === "left") {
    return (
      <aside className={cn("flex-col gap-8", className)}>
        <FlankStat
          label="Longest streak"
          value={
            <AnimatedNumber
              value={sideStats.longest}
              suffix=" days"
              className="text-[17px] font-semibold tracking-tight"
            />
          }
        />
        <FlankStat
          label="Current streak"
          value={
            <AnimatedNumber
              value={sideStats.streak}
              suffix=" days"
              className="text-[17px] font-semibold tracking-tight"
            />
          }
        />
      </aside>
    )
  }

  return (
    <aside className={cn("flex-col gap-8", className)}>
      <FlankStat
        label="Period total"
        value={
          <AnimatedNumber
            value={total}
            format={(n) => n.toLocaleString()}
            className="text-[17px] font-semibold tracking-tight"
          />
        }
        hint={sideStats.range ?? undefined}
      />
      <FlankStat
        label="Busiest day"
        value={
          sideStats.busiest ? (
            <AnimatedNumber
              value={sideStats.busiest.count}
              format={(n) => n.toLocaleString()}
              className="text-[17px] font-semibold tracking-tight"
            />
          ) : (
            <span className="text-[17px] font-semibold tracking-tight">—</span>
          )
        }
        hint={sideStats.busiest ? formatShortDate(sideStats.busiest.date) : "No activity yet"}
      />
    </aside>
  )
}

function FlankStat({
  label,
  value,
  hint,
  className,
}: {
  label: string
  value: React.ReactNode
  hint?: string
  className?: string
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <p className="text-[11px] font-medium text-black/40 dark:text-white/40">{label}</p>
      <div className="mt-1 text-black/90 dark:text-white/92">{value}</div>
      {hint ? (
        <p className="mt-1 text-[11px] leading-snug text-black/38 dark:text-white/38">{hint}</p>
      ) : null}
    </div>
  )
}