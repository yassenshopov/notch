import { useCallback } from "react"
import type { NotchPanel } from "../lib/panel-routing"
import { useWeather } from "./useWeather"
import { useSpotify } from "./useSpotify"
import { useGithub } from "./useGithub"
import { useStrava } from "./useStrava"
import { useCalendar } from "./useCalendar"
import { useSettings } from "../config/settings-store"
import { notchIntegrationPolls } from "../lib/notch-poll"

export function useMobilePanelRefresh(activePanel: NotchPanel) {
  const settings = useSettings()
  const { refresh: refreshWeather } = useWeather()
  const { refresh: refreshSpotify } = useSpotify()
  const polls = notchIntegrationPolls("expanded", activePanel, settings)
  const { refresh: refreshGithub } = useGithub(polls.githubPoll || activePanel === "overview")
  const { refresh: refreshStrava } = useStrava(polls.stravaPoll || activePanel === "overview")
  const { refresh: refreshCalendar } = useCalendar(polls.calendarPoll || activePanel === "calendar")

  return useCallback(async () => {
    const tasks: Promise<unknown>[] = []
    const touch = (p: Promise<unknown> | void) => {
      tasks.push(Promise.resolve(p).catch(() => undefined))
    }

    if (activePanel === "overview") {
      touch(refreshWeather())
      touch(refreshGithub())
      touch(refreshStrava())
      touch(refreshCalendar(true))
      touch(refreshSpotify())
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
      default:
        break
    }
    await Promise.all(tasks)
  }, [
    activePanel,
    refreshCalendar,
    refreshGithub,
    refreshSpotify,
    refreshStrava,
    refreshWeather,
  ])
}