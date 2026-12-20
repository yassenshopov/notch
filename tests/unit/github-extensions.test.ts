import { describe, expect, it } from "vitest"
import { buildIsoWeekColumns } from "../../src/lib/github-contribution-columns"
import {
  heatmapCellFill,
  heatmapLevelColor,
  resolveGitHubHeatmapPalette,
} from "../../src/lib/github-heatmap-palettes"
import {
  listAllTimeHeroYearColumns,
  listHeroYearOptions,
  resolveHeroContributionView,
} from "../../src/lib/github-hero-period"
import { resolveGitHubLanguageColor } from "../../src/lib/github-language-colors"
import { defaultRepoColor, isValidRepoColor, resolveRepoColor } from "../../src/lib/github-repo-colors"
import { bucketsForRepoStackGranularity } from "../../src/lib/github-repo-stack-granularity"
import { buildRepoSparklinesFromWeeks } from "../../src/lib/github-repo-sparkline"
import type { GitHubContributionWeek } from "../../src/lib/github"

const week = (days: { date: string; count: number }[]): GitHubContributionWeek =>
  days.map((d) => ({ date: d.date, count: d.count }))

describe("github hero period", () => {
  it("merges year list with current year and sorts descending", () => {
    expect(listHeroYearOptions([{ year: 2024, total: 1, weeks: [] }], 2026)).toEqual([
      2026, 2024,
    ])
  })

  it("resolves rolling and calendar year views", () => {
    const rolling = resolveHeroContributionView(
      "rolling",
      [],
      { total: 10, weeks: [week([{ date: "2026-01-06", count: 2 }])] },
      2026,
    )
    expect(rolling?.periodLabel).toBe("last 52 weeks")
    expect(rolling?.total).toBe(10)

    const yearView = resolveHeroContributionView(
      2025,
      [{ year: 2025, total: 42, weeks: [week([{ date: "2025-01-07", count: 3 }])] }],
      null,
      2026,
    )
    expect(yearView?.total).toBe(42)
    expect(yearView?.periodLabel).toBe("2025")
  })

  it("builds all-time columns newest-first", () => {
    const cols = listAllTimeHeroYearColumns(
      [{ year: 2024, total: 1, weeks: [] }],
      2026,
    )
    expect(cols.map((c) => c.year)).toEqual([2026, 2024])
  })
})

describe("iso week columns", () => {
  it("groups days into Monday-first columns and respects week limit", () => {
    const weeks: GitHubContributionWeek[] = [
      week([
        { date: "2026-01-05", count: 1 },
        { date: "2026-01-07", count: 2 },
      ]),
    ]
    const columns = buildIsoWeekColumns(weeks, 1)
    expect(columns).toHaveLength(1)
    expect(columns[0][0]?.count).toBe(1)
    expect(columns[0][2]?.count).toBe(2)
  })
})

describe("heatmap palettes", () => {
  it("falls back to classic palette for unknown ids", () => {
    expect(resolveGitHubHeatmapPalette("nope")).toBe("classic")
    expect(heatmapLevelColor(3, "github", true)).toMatch(/^#/)
    expect(heatmapCellFill(0, 0, "github", false)).toBeUndefined()
    expect(heatmapCellFill(5, 10, "github", false)).toBeTruthy()
  })
})

describe("repo stack helpers", () => {
  it("aggregates weekly buckets to months", () => {
    const weeks = [
      {
        weekStart: "2026-01-06",
        total: 3,
        repos: [{ repo: "notch", url: "x", count: 3 }],
      },
      {
        weekStart: "2026-01-13",
        total: 2,
        repos: [{ repo: "notch", url: "x", count: 2 }],
      },
    ]
    const monthly = bucketsForRepoStackGranularity("monthly", weeks, undefined)
    expect(monthly).toHaveLength(1)
    expect(monthly[0]?.total).toBe(5)
    expect(monthly[0]?.repos[0]?.count).toBe(5)
  })

  it("builds aligned sparkline arrays", () => {
    const weeks = [
      {
        weekStart: "2026-01-06",
        total: 2,
        repos: [
          { repo: "a", url: "", count: 1 },
          { repo: "b", url: "", count: 1 },
        ],
      },
      {
        weekStart: "2026-01-13",
        total: 1,
        repos: [{ repo: "a", url: "", count: 1 }],
      },
    ]
    const lines = buildRepoSparklinesFromWeeks(weeks, ["a", "b"])
    expect(lines.a).toEqual([1, 1])
    expect(lines.b).toEqual([1, 0])
  })
})

describe("language and repo colors", () => {
  it("returns linguist colors or deterministic HSL fallback", () => {
    expect(resolveGitHubLanguageColor("TypeScript")).toBe("#3178c6")
    expect(resolveGitHubLanguageColor("NimLangX")).toMatch(/^hsl\(/)
  })

  it("validates custom repo colors and falls back to palette", () => {
    expect(isValidRepoColor("#aabbcc")).toBe(true)
    expect(isValidRepoColor("#abc")).toBe(false)
    expect(resolveRepoColor("notch", 1, { notch: "#112233" })).toBe("#112233")
    expect(resolveRepoColor("notch", 1, { notch: "bad" })).toBe(defaultRepoColor(1))
  })
})