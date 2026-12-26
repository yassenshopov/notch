import { useMemo } from "react"
import { useSettings } from "../config/settings-store"
import { buildIntegrationHealthReport } from "../lib/integration-health"
import { notchIntegrationPolls } from "../lib/notch-poll"
import { useNotchIntegrations } from "../hooks/useNotchIntegrations"
import { useOperationalHealth } from "../hooks/useOperationalHealth"
import { useWeather } from "../hooks/useWeather"
import { useSpotify } from "../hooks/useSpotify"
import { OperationalBackupSection } from "./OperationalBackupSection"
import { cn } from "../lib/utils"

export function SettingsConnectionHealthSection() {
  const settings = useSettings()
  const polls = notchIntegrationPolls("desktop", "settings", settings)
  const {
    github: { status: github },
    strava: { status: strava },
    cursor: { status: cursor },
    calendar: { snapshot: calendar },
    markets: { snapshot: markets },
    mint: { status: mint },
    pi: { status: pi },
  } = useNotchIntegrations(polls)
  const { error: weatherError } = useWeather()
  const { status: spotify } = useSpotify()
  const { snapshot: operational, refresh } = useOperationalHealth(true)

  const items = useMemo(
    () =>
      buildIntegrationHealthReport({
        operational,
        weatherError,
        spotify,
        github,
        strava,
        cursor,
        calendar,
        markets,
        mint,
        pi,
      }),
    [operational, weatherError, spotify, github, strava, cursor, calendar, markets, mint, pi],
  )

  if (items.length === 0) {
    return (
      <p className="text-[12px] text-black/45 dark:text-white/45">
        Open desktop Notch on Windows for token expiry and database health details.
      </p>
    )
  }

  return (
    <ul className="space-y-1.5">
      {items.map((item) => (
        <li
          key={item.id}
          className="flex items-start justify-between gap-3 rounded-lg bg-black/[0.03] px-2.5 py-2 text-[11px] dark:bg-white/[0.04]"
        >
          <span className="font-medium text-black/70 dark:text-white/75">{item.label}</span>
          <span
            className={cn(
              "max-w-[58%] text-right text-black/45 dark:text-white/45",
              item.severity === "error" && "text-red-400/90",
              item.severity === "warn" && "text-amber-600/90 dark:text-amber-400/90",
            )}
          >
            {item.detail}
          </span>
        </li>
      ))}
      <li>
        <button
          type="button"
          onClick={() => void refresh()}
          className="text-[11px] font-medium text-black/45 underline-offset-2 hover:underline dark:text-white/45"
        >
          Refresh health
        </button>
      </li>
    </ul>
  )
}

export function SettingsBackupSection() {
  return (
    <OperationalBackupSection
      onImported={() => {
        window.location.reload()
      }}
    />
  )
}