import { AlertTriangle, CheckCircle2, ChevronRight, Circle, Loader2 } from "lucide-react"
import {
  buildIntegrationHealthReport,
  worstHealthSeverity,
  type IntegrationHealthItem,
} from "../lib/integration-health"
import { useOperationalHealth } from "../hooks/useOperationalHealth"
import type { NotchPanel } from "../lib/panel-routing"
import type { CalendarSnapshot } from "../lib/calendar"
import type { CursorStatus } from "../lib/cursor"
import type { GitHubStatus } from "../lib/github"
import type { MarketsSnapshot } from "../lib/markets"
import type { MintServerStatus } from "../lib/mint"
import type { PiServerStatus } from "../lib/pi"
import type { SpotifyStatus } from "../lib/spotify"
import type { StravaStatus } from "../lib/strava"
import { cn } from "../lib/utils"

type Props = {
  compact?: boolean
  weatherError: string | null
  spotify: SpotifyStatus
  github: GitHubStatus
  strava: StravaStatus
  cursor: CursorStatus
  calendar: CalendarSnapshot
  markets: MarketsSnapshot
  mint: MintServerStatus
  pi: PiServerStatus
  onNavigate?: (panel: NotchPanel) => void
}

export function IntegrationHealthCard({ compact, onNavigate, ...statuses }: Props) {
  const { snapshot: operational, loading: operationalLoading } = useOperationalHealth(true)
  const items = buildIntegrationHealthReport({
    operational,
    weatherError: statuses.weatherError,
    spotify: statuses.spotify,
    github: statuses.github,
    strava: statuses.strava,
    cursor: statuses.cursor,
    calendar: statuses.calendar,
    markets: statuses.markets,
    mint: statuses.mint,
    pi: statuses.pi,
  })

  const issues = items.filter((i) => i.severity === "error" || i.severity === "warn")
  const show = items.length > 0
  if (!show) return null

  const overall = worstHealthSeverity(issues.length ? issues : items)

  return (
    <section
      className={cn(
        "rounded-2xl border px-3.5 py-3",
        overall === "error" && "border-red-500/25 bg-red-500/[0.06]",
        overall === "warn" && "border-amber-500/25 bg-amber-500/[0.06]",
        overall === "ok" && "border-emerald-500/20 bg-emerald-500/[0.05]",
        overall === "idle" && "border-black/[0.07] bg-black/[0.02] dark:border-white/10 dark:bg-white/[0.03]",
      )}
      aria-label="Connection health"
    >
      <div className="flex w-full items-start gap-2.5 text-left">
        <HealthIcon severity={overall} loading={operationalLoading} />
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold tracking-tight">
            {issues.length === 0 ? "Systems look good" : `${issues.length} need attention`}
          </p>
          <p className="mt-0.5 text-[11px] text-black/45 dark:text-white/45">
            {issues.length === 0
              ? "Integrations, tokens, and sync"
              : issues
                  .slice(0, 2)
                  .map((i) => `${i.label}: ${i.detail}`)
                  .join(" · ")}
          </p>
        </div>
        {onNavigate ? (
          <button
            type="button"
            aria-label="Open settings"
            onClick={() => onNavigate("settings")}
            className="rounded-full p-1 text-black/25 hover:bg-black/5 dark:text-white/30 dark:hover:bg-white/10"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>

      {!compact && issues.length > 0 ? (
        <ul className="mt-3 space-y-1 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
          {issues.slice(0, 6).map((item) => (
            <HealthRow key={item.id} item={item} onNavigate={onNavigate} />
          ))}
        </ul>
      ) : null}
    </section>
  )
}

function HealthIcon({ severity, loading }: { severity: string; loading?: boolean }) {
  if (loading) {
    return <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-black/40 dark:text-white/40" />
  }
  if (severity === "error") {
    return <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-500" aria-hidden />
  }
  if (severity === "warn") {
    return <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden />
  }
  if (severity === "ok") {
    return <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" aria-hidden />
  }
  return <Circle className="mt-0.5 size-4 shrink-0 text-black/30 dark:text-white/35" aria-hidden />
}

function HealthRow({
  item,
  onNavigate,
}: {
  item: IntegrationHealthItem
  onNavigate?: (panel: NotchPanel) => void
}) {
  const clickable = Boolean(onNavigate && item.panel)
  return (
    <li>
      <button
        type="button"
        disabled={!clickable}
        onClick={() => item.panel && onNavigate?.(item.panel)}
        className={cn(
          "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px]",
          clickable && "hover:bg-black/4 dark:hover:bg-white/6",
        )}
      >
        <span className="font-medium text-black/70 dark:text-white/75">{item.label}</span>
        <span
          className={cn(
            "truncate text-right text-black/45 dark:text-white/45",
            item.severity === "error" && "text-red-400/90",
            item.severity === "warn" && "text-amber-600/90 dark:text-amber-400/90",
          )}
        >
          {item.detail}
        </span>
      </button>
    </li>
  )
}