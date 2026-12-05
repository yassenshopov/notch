import { useEffect, useState } from "react"
import { mobileHashForPanel, readMobileRouteFromLocation } from "../lib/mobile-route"
import type { NotchPanel } from "../lib/panel-routing"
import { PanelLayoutContext } from "../lib/panel-layout"
import { useNotchActivePanelProps } from "../hooks/useNotchActivePanelProps"
import { NotchActivePanel } from "./NotchActivePanel"
import { ClerkMobileAuthProvider } from "../context/ClerkMobileAuthContext"
import { isClerkConfigured } from "../lib/clerk-config"
import { ClerkAuthControls } from "./ClerkAuthControls"
import { MobileTabBar, MOBILE_PRIMARY_PANELS } from "./mobile/MobileTabBar"
import { cn } from "../lib/utils"

export function MobileApp() {
  const [panel, setPanel] = useState<NotchPanel>(() => readMobileRouteFromLocation().panel)

  useEffect(() => {
    document.documentElement.classList.add("notch-mobile")
    if (!window.location.hash.match(/^#\/mobile\//)) {
      window.location.hash = mobileHashForPanel(panel)
    }
    return () => document.documentElement.classList.remove("notch-mobile")
  }, [panel])

  useEffect(() => {
    const sync = () => setPanel(readMobileRouteFromLocation().panel)
    window.addEventListener("hashchange", sync)
    return () => window.removeEventListener("hashchange", sync)
  }, [])

  const pick = (next: NotchPanel) => {
    setPanel(next)
    window.location.hash = mobileHashForPanel(next)
  }

  const panelProps = useNotchActivePanelProps(panel, "expanded")

  const shell = (
    <div className="flex h-full min-h-0 w-full flex-col bg-[#0a0a0a] text-white">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 px-4 pb-2 pt-3">
        <div>
          <h1 className="text-[18px] font-semibold tracking-tight">Notch</h1>
          <p className="text-[11px] text-white/45">Full panels · Android</p>
        </div>
        <ClerkAuthControls dark className="pt-0.5" />
      </header>
      <main className={cn("min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-2 py-3")}>
        <NotchActivePanel {...panelProps} layout="compact" />
      </main>
      <MobileTabBar active={panel} panels={MOBILE_PRIMARY_PANELS} onSelect={pick} />
    </div>
  )

  return (
    <PanelLayoutContext.Provider value="compact">
      {isClerkConfigured() ? <ClerkMobileAuthProvider>{shell}</ClerkMobileAuthProvider> : shell}
    </PanelLayoutContext.Provider>
  )
}