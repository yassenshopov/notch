import type { GitHubContributionDay, GitHubContributionWeek } from "./github"

const PAD: GitHubContributionDay = { date: "", count: 0 }

/** Mon = 0 (top) … Sun = 6 (bottom), matching github.com with Monday-first rows. */
function mondayFirstRowIndex(date: string) {
  const weekday = new Date(`${date}T12:00:00`).getDay()
  return weekday === 0 ? 6 : weekday - 1
}

/** ISO week column key (Monday of that calendar week). */
function mondayWeekKey(date: string) {
  const d = new Date(`${date}T12:00:00`)
  const weekday = d.getDay()
  const toMonday = weekday === 0 ? -6 : 1 - weekday
  d.setDate(d.getDate() + toMonday)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

/** Group days into Mon→Sun columns like GitHub’s profile graph (not raw Sun-start API weeks). */
export function buildIsoWeekColumns(weeks: GitHubContributionWeek[], weekCount: number) {
  const columnMap = new Map<string, GitHubContributionDay[]>()

  for (const week of weeks) {
    for (const day of week) {
      if (!day?.date) continue
      const key = mondayWeekKey(day.date)
      let column = columnMap.get(key)
      if (!column) {
        column = Array.from({ length: 7 }, () => PAD)
        columnMap.set(key, column)
      }
      column[mondayFirstRowIndex(day.date)] = day
    }
  }

  const sorted = [...columnMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, column]) => column)

  if (!Number.isFinite(weekCount) || weekCount >= sorted.length) return sorted
  return sorted.slice(-weekCount)
}