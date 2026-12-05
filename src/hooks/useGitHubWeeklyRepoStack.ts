import { useCallback, useEffect, useMemo, useState } from "react"
import type { GitHubHeroPeriod } from "../lib/github-hero-period"
import {
  fetchGitHubWeeklyRepoStack,
  gitHubRepoStackFetchOptions,
  type GitHubRepoWeeklyStack,
} from "../lib/github"

const idle: GitHubRepoWeeklyStack = {
  configured: false,
  connected: false,
  topRepos: [],
  repoUrls: {},
  weeks: [],
  days: [],
}

export function useGitHubWeeklyRepoStack(active: boolean, period: GitHubHeroPeriod = "rolling") {
  const fetchOptions = useMemo(() => gitHubRepoStackFetchOptions(period), [period])
  const requestKey = useMemo(() => JSON.stringify(fetchOptions), [fetchOptions])
  const [data, setData] = useState<GitHubRepoWeeklyStack>(idle)
  const [loading, setLoading] = useState(() => active)

  const refresh = useCallback(
    async (force = false) => {
      if (!active) return
      setLoading(true)
      try {
        setData(await fetchGitHubWeeklyRepoStack({ ...fetchOptions, force }))
      } catch {
        setData({ ...idle, error: "github_weekly_stack_error" })
      } finally {
        setLoading(false)
      }
    },
    [active, fetchOptions],
  )

  useEffect(() => {
    if (!active) return
    setData((prev) => ({ ...prev, weeks: [], days: [] }))
    void refresh()
  }, [active, requestKey, refresh])

  return { weeklyStack: data, loading, refresh: () => void refresh(true) }
}