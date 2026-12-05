import type { GitHubRepoWeekBucket, GitHubRepoWeeklyStack } from "./github"
import type { GitHubHeroPeriod } from "./github-hero-period"
import type { RepoStackGranularity } from "./github-repo-stack-granularity"

const OTHER_REPO = "__other__"
const TOP_REPO_COUNT = 7
const ROLLING_WEEK_LIMIT = 53

function sortBucketsChronologically(buckets: GitHubRepoWeekBucket[]) {
  return [...buckets].sort((a, b) => a.weekStart.localeCompare(b.weekStart))
}

function bucketInCalendarYear(weekStart: string, year: number) {
  const y = Number.parseInt(weekStart.slice(0, 4), 10)
  return y === year
}

function rollingWeekCutoffDate() {
  const end = new Date()
  end.setHours(0, 0, 0, 0)
  const start = new Date(end)
  start.setDate(start.getDate() - 365)
  return localDateKey(start)
}

function localDateKey(d: Date) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

function filterBucketsForHeroPeriod(
  buckets: GitHubRepoWeekBucket[],
  period: GitHubHeroPeriod,
  currentYear: number,
): GitHubRepoWeekBucket[] {
  const sorted = sortBucketsChronologically(buckets)
  if (!sorted.length) return []

  if (period === "all") return sorted

  if (period === "rolling") {
    return sorted.slice(-ROLLING_WEEK_LIMIT)
  }

  if (typeof period === "number") {
    return sorted.filter((b) => bucketInCalendarYear(b.weekStart, period))
  }

  return sorted.filter((b) => bucketInCalendarYear(b.weekStart, currentYear))
}

function packRepoStackBuckets(
  rawRows: GitHubRepoWeekBucket[],
  topRepos: string[],
  repoUrls: Record<string, string>,
): GitHubRepoWeekBucket[] {
  const topSet = new Set(topRepos)
  return rawRows.map((row) => {
    const byTop = new Map<string, number>()
    let other = 0
    for (const item of row.repos ?? []) {
      if (item.repo === OTHER_REPO) {
        other += item.count
        continue
      }
      if (topSet.has(item.repo)) {
        byTop.set(item.repo, (byTop.get(item.repo) ?? 0) + item.count)
      } else {
        other += item.count
      }
    }
    const repos = topRepos
      .map((repo) => ({
        repo,
        url: repoUrls[repo] ?? `https://github.com/${repo}`,
        count: byTop.get(repo) ?? 0,
      }))
      .filter((r) => r.count > 0)
    if (other > 0) {
      repos.push({ repo: OTHER_REPO, url: "", count: other })
    }
    const stackTotal = repos.reduce((sum, r) => sum + r.count, 0)
    return {
      weekStart: row.weekStart,
      total: stackTotal,
      repos,
    }
  })
}

function rankTopRepos(
  buckets: GitHubRepoWeekBucket[],
  repoUrls: Record<string, string>,
): string[] {
  const totals = new Map<string, number>()
  for (const week of buckets) {
    for (const row of week.repos) {
      if (row.repo === OTHER_REPO || row.count <= 0) continue
      totals.set(row.repo, (totals.get(row.repo) ?? 0) + row.count)
      if (!repoUrls[row.repo] && row.url) repoUrls[row.repo] = row.url
    }
  }
  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, TOP_REPO_COUNT)
    .map(([repo]) => repo)
}

/** Slice weekly/daily repo stack buckets to match the contribution hero period. */
export function filterRepoWeeklyStackForHeroPeriod(
  stack: GitHubRepoWeeklyStack,
  period: GitHubHeroPeriod,
  currentYear: number,
): GitHubRepoWeeklyStack {
  const filteredWeeks = filterBucketsForHeroPeriod(stack.weeks, period, currentYear)
  const rollingCutoff = period === "rolling" ? rollingWeekCutoffDate() : null
  const filteredDays = (stack.days ?? []).filter((b) => {
    if (period === "all") return true
    if (period === "rolling") {
      return rollingCutoff ? b.weekStart >= rollingCutoff : true
    }
    if (typeof period === "number") {
      return bucketInCalendarYear(b.weekStart, period)
    }
    return bucketInCalendarYear(b.weekStart, currentYear)
  })

  const repoUrls = { ...stack.repoUrls }
  const topRepos = rankTopRepos(filteredWeeks, repoUrls)
  const weeks = packRepoStackBuckets(filteredWeeks, topRepos, repoUrls)
  const days = packRepoStackBuckets(sortBucketsChronologically(filteredDays), topRepos, repoUrls)

  return {
    ...stack,
    topRepos,
    repoUrls,
    weeks,
    days,
  }
}

export function repoMixPeriodLabel(period: GitHubHeroPeriod): string {
  if (period === "all") return "all time"
  if (period === "rolling") return "last 52 weeks"
  return String(period)
}

export function repoMixSubtitle(period: GitHubHeroPeriod, granularity: RepoStackGranularity): string {
  const periodLabel = repoMixPeriodLabel(period)
  const granularityLabel =
    granularity === "daily" ? "Daily" : granularity === "weekly" ? "Weekly" : "Monthly"
  return `${granularityLabel} commit split · ${periodLabel}`
}