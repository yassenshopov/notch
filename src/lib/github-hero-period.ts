import type { GitHubContributionWeek, GitHubContributionYear, GitHubContributions } from "./github"
import { padContributionWeeksToCalendarYear } from "./contribution-calendar-year"

export type GitHubHeroPeriod = number | "all" | "rolling"

export type HeroContributionView = {
  weeks: GitHubContributionWeek[]
  total: number
  heatmapVariant: "desktop" | "year"
  weekLimit?: number
  periodLabel: string
  statsWindowDays: number
}

export function listHeroYearOptions(years: GitHubContributionYear[], currentYear: number): number[] {
  const fromInsights = years.map((y) => y.year)
  const merged = new Set([currentYear, ...fromInsights])
  return [...merged].sort((a, b) => b - a)
}

export type HeroYearColumn = {
  year: number
  total: number
  weeks: GitHubContributionWeek[]
}

/** Newest calendar year first (current year leftmost in all-time hero). */
export function listAllTimeHeroYearColumns(
  years: GitHubContributionYear[],
  currentYear: number,
): HeroYearColumn[] {
  const byYear = new Map<number, GitHubContributionYear>()
  for (const row of years) byYear.set(row.year, row)
  if (!byYear.has(currentYear)) {
    byYear.set(currentYear, { year: currentYear, total: 0, weeks: [] })
  }
  return [...byYear.values()]
    .sort((a, b) => b.year - a.year)
    .map((row) => ({
      year: row.year,
      total: row.total,
      weeks: padContributionWeeksToCalendarYear(row.weeks, row.year),
    }))
}

export function resolveHeroContributionView(
  period: GitHubHeroPeriod,
  years: GitHubContributionYear[],
  rollingFallback: GitHubContributions | null,
  currentYear: number,
): HeroContributionView | null {
  if (period === "rolling") {
    if (!rollingFallback?.weeks?.length) return null
    return {
      weeks: rollingFallback.weeks,
      total: rollingFallback.total,
      heatmapVariant: "desktop",
      weekLimit: 53,
      periodLabel: "last 52 weeks",
      statsWindowDays: 365,
    }
  }

  if (period === "all") {
    const columns = listAllTimeHeroYearColumns(years, currentYear)
    if (!columns.length) return null
    return {
      weeks: columns.flatMap((y) => y.weeks),
      total: columns.reduce((sum, y) => sum + y.total, 0),
      heatmapVariant: "year",
      weekLimit: Number.POSITIVE_INFINITY,
      periodLabel: "all time",
      statsWindowDays: Number.POSITIVE_INFINITY,
    }
  }

  const row = years.find((y) => y.year === period)
  if (row) {
    return {
      weeks: padContributionWeeksToCalendarYear(row.weeks, period),
      total: row.total,
      heatmapVariant: "desktop",
      weekLimit: Number.POSITIVE_INFINITY,
      periodLabel: String(period),
      statsWindowDays:
        period === currentYear
          ? numberOfDaysInCalendarYear(currentYear)
          : Number.POSITIVE_INFINITY,
    }
  }

  return null
}

function numberOfDaysInCalendarYear(year: number) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365
}