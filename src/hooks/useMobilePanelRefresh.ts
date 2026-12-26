import { useCallback } from "react"
import type { NotchPanel } from "../lib/panel-routing"
import { useWeather } from "./useWeather"
import { useSpotify } from "./useSpotify"
import { useGithub } from "./useGithub"
import { useStrava } from "./useStrava"
import { useCalendar } from "./useCalendar"
import { useMarkets } from "./useMarkets"
import { useMint } from "./useMint"
import { usePi } from "./usePi"
import { useCursor } from "./useCursor"
import { useSettings } from "../config/settings-store"
import { notchIntegrationPolls } from "../lib/notch-poll"
import { syncPocketSettingsFromSupabase } from "../lib/mobile-settings-sync"
import { useSleep } from "../context/SleepContext"

export function useMobilePanelRefresh(activePanel: NotchPanel) {
  const settings = useSettings()
  const { refresh: refreshWeather } = useWeather()
  const { refresh: refreshSpotify } = useSpotify()
  const polls = notchIntegrationPolls("expanded", activePanel, settings)
  const { refresh: refreshGithub } = useGithub(polls.githubPoll || activePanel === "overview")
  const { refresh: refreshStrava } = useStrava(polls.stravaPoll || activePanel === "overview")
  const { refresh: refreshCalendar } = useCalendar(polls.calendarPoll || activePanel === "calendar")
  const { refresh: refreshMarkets } = useMarkets(polls.marketsPoll || activePanel === "overview")
  const { refresh: refreshMint } = useMint(polls.mintPoll || activePanel === "overview")
  const { refresh: refreshPi } = usePi(polls.piPoll || activePanel === "overview")
  const { refresh: refreshCursor } = useCursor(polls.cursorPoll || activePanel === "overview")
  const { refresh: refreshSleep } = useSleep()

  return useCallback(async () => {
    const tasks: Promise<unknown>[] = []
    const touch = (p: Promise<unknown> | void) => {
      tasks.push(Promise.resolve(p).catch(() => undefined))
    }

    touch(syncPocketSettingsFromSupabase())

    if (activePanel === "overview") {
      touch(refreshWeather())
      touch(refreshGithub())
      touch(refreshStrava())
      touch(refreshCalendar(true))
      touch(refreshSpotify())
      touch(refreshMarkets())
      touch(refreshMint())
      touch(refreshPi())
      touch(refreshCursor())
      await Promise.all(tasks)
      return
    }

    switch (activePanel) {
      case "weather":
        touch(refreshWeather())
        break
      case "spotify":
        touch(refreshSpotify())
        break
      case "github":
        touch(refreshGithub())
        break
      case "strava":
        touch(refreshStrava())
        break
      case "calendar":
        touch(refreshCalendar(true))
        break
      case "markets":
        touch(refreshMarkets())
        break
      case "mint":
        touch(refreshMint())
        break
      case "pi":
        touch(refreshPi())
        break
      case "cursor":
        touch(refreshCursor())
        break
      case "health":
        touch(refreshSleep())
        break
      default:
        break
    }
    await Promise.all(tasks)
  }, [
    activePanel,
    refreshCalendar,
    refreshCursor,
    refreshGithub,
    refreshMarkets,
    refreshMint,
    refreshPi,
    refreshSpotify,
    refreshStrava,
    refreshWeather,
    refreshSleep,
  ])
}