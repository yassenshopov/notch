import { describe, expect, it } from "vitest"
import { filterRepoWeeklyStackForHeroPeriod } from "../../src/lib/github-repo-stack-period"
import type { GitHubRepoWeeklyStack } from "../../src/lib/github"

function bucket(weekStart: string, repo: string, count: number) {
  return {
    weekStart,
    total: count,
    repos: [{ repo, url: `https://github.com/${repo}`, count }],
  }
}

const base: GitHubRepoWeeklyStack = {
  configured: true,
  connected: true,
  topRepos: ["a/r1"],
  repoUrls: { "a/r1": "https://github.com/a/r1" },
  weeks: [
    bucket("2023-01-02", "a/r1", 1),
    bucket("2024-06-03", "a/r1", 2),
    bucket("2025-06-02", "a/r1", 3),
  ],
  days: [bucket("2025-11-01", "a/r1", 1)],
}

describe("filterRepoWeeklyStackForHeroPeriod", () => {
  it("keeps all weeks for all time", () => {
    const out = filterRepoWeeklyStackForHeroPeriod(base, "all", 2025)
    expect(out.weeks).toHaveLength(3)
  })

  it("keeps every repo when filtering a period (no top-N repack)", () => {
    const repos = Array.from({ length: 9 }, (_, i) => `a/r${i + 1}`)
    const weeks = repos.map((repo, i) => bucket(`2024-0${i + 1}-02`, repo, 1))
    const manyRepos = {
      ...base,
      topRepos: repos,
      weeks,
    }
    const out = filterRepoWeeklyStackForHeroPeriod(manyRepos, 2024, 2025)
    expect(out.topRepos).toHaveLength(9)
    expect(out.weeks).toHaveLength(9)
  })

  it("filters to a calendar year", () => {
    const out = filterRepoWeeklyStackForHeroPeriod(base, 2024, 2025)
    expect(out.weeks).toHaveLength(1)
    expect(out.weeks[0]?.weekStart).toBe("2024-06-03")
    expect(out.days).toHaveLength(0)
  })

  it("limits rolling to the newest 53 weeks", () => {
    const start = new Date("2024-01-01T12:00:00")
    const manyWeeks = Array.from({ length: 60 }, (_, i) => {
      const d = new Date(start)
      d.setDate(d.getDate() + i * 7)
      const key = d.toISOString().slice(0, 10)
      return bucket(key, "a/r1", 1)
    })
    const many = { ...base, weeks: manyWeeks }
    const out = filterRepoWeeklyStackForHeroPeriod(many, "rolling", 2025)
    expect(out.weeks).toHaveLength(53)
    expect(out.weeks[0]?.weekStart).toBe(manyWeeks[7]?.weekStart)
  })
})