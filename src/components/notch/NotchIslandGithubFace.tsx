import { Icon } from "@iconify/react"
import { lazy, Suspense } from "react"
import type { GitHubStatus } from "../../lib/github"
import { todayContributionCount } from "../../lib/github-contribution-stats"

const GitHubContributionHeatmap = lazy(() =>
  import("../GitHubContributionHeatmap").then((m) => ({ default: m.GitHubContributionHeatmap })),
)

type Props = {
  status: GitHubStatus
}

export function NotchIslandGithubFace({ status }: Props) {
  const weeks = status.contributions?.weeks ?? []
  return (
    <>
      {weeks.length ? (
        <Suspense
          fallback={<Icon icon="simple-icons:github" className="size-3.5 opacity-75" aria-hidden />}
        >
          <GitHubContributionHeatmap weeks={weeks} variant="mini" />
        </Suspense>
      ) : (
        <Icon icon="simple-icons:github" className="size-3.5 opacity-75" aria-hidden />
      )}
      <span className="text-[11px] font-semibold tabular-nums leading-none opacity-80">
        {todayContributionCount(weeks)}
      </span>
    </>
  )
}