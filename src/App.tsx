import { Capacitor } from "@capacitor/core"
import { useEffect, useState } from "react"
import { DesktopApp } from "./components/DesktopApp"
import { MobileApp } from "./components/MobileApp"
import { Notch } from "./components/Notch"
import { CarDataProvider } from "./context/CarDataContext"
import { DEFAULT_CAR_ID } from "./lib/car-mock"
import { parsePanelId, readDesktopRouteFromLocation } from "./lib/desktop-route"
import { mobileHashForPanel, readMobileRouteFromLocation } from "./lib/mobile-route"
import { TimerEngineProvider } from "./hooks/useTimerEngine"

export default function App() {
  const [desktopRoute, setDesktopRoute] = useState(() => readDesktopRouteFromLocation())
  const [mobileRoute, setMobileRoute] = useState(() => readMobileRouteFromLocation())

  useEffect(() => {
    if (Capacitor.getPlatform() === "android" && !window.location.hash.match(/^#\//)) {
      window.location.hash = mobileHashForPanel("overview")
    }
  }, [])

  useEffect(() => {
    const sync = () => {
      setDesktopRoute(readDesktopRouteFromLocation())
      setMobileRoute(readMobileRouteFromLocation())
    }
    sync()
    window.addEventListener("hashchange", sync)
    const off = window.notch?.desktop?.onNavigate?.((panel) => {
      const id = parsePanelId(panel)
      if (id) setDesktopRoute({ isDesktop: true, panel: id })
    })
    return () => {
      window.removeEventListener("hashchange", sync)
      off?.()
    }
  }, [])

  const shell = mobileRoute.isMobile || Capacitor.getPlatform() === "android" ? "mobile" : desktopRoute.isDesktop ? "desktop" : "notch"

  return (
    <TimerEngineProvider>
      <CarDataProvider carId={DEFAULT_CAR_ID}>
        {shell === "mobile" ? (
          <main className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden">
            <MobileApp />
          </main>
        ) : shell === "desktop" ? (
          <main className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden">
            <DesktopApp initialPanel={desktopRoute.panel} />
          </main>
        ) : (
          <main className="block h-full w-full min-h-0 overflow-hidden bg-transparent">
            <Notch />
          </main>
        )}
      </CarDataProvider>
    </TimerEngineProvider>
  )
}
