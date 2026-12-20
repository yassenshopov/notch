import { App } from "@capacitor/app"
import { useCallback, useEffect, useState } from "react"
import { LayoutGrid } from "lucide-react"
import { mobileHashForPanel, readMobileRouteFromLocation } from "../lib/mobile-route"
import type { NotchPanel } from "../lib/panel-routing"
import { panelLabel } from "../lib/panel-routing"
import { PanelLayoutContext } from "../lib/panel-layout"
import { isDriveActive } from "../lib/car-mobile-drive"
import { hapticTabChange, registerAndroidBackHandler } from "../lib/platform/mobile-shell"
import { useNotchActivePanelProps } from "../hooks/useNotchActivePanelProps"
import { NotchActivePanel } from "./NotchActivePanel"
import { ClerkMobileAuthProvider } from "../context/ClerkMobileAuthContext"
import { isClerkConfigured } from "../lib/clerk-config"
import { ClerkAuthControls } from "./ClerkAuthControls"
import { MobileTabBar, MOBILE_PRIMARY_PANELS } from "./mobile/MobileTabBar"
import { MobileMoreSheet } from "./mobile/MobileMoreSheet"
import { useDriveLive } from "../hooks/useDriveLive"
import { useMobilePanelRefresh } from "../hooks/useMobilePanelRefresh"
import { usePullToRefresh } from "../hooks/usePullToRefresh"
import { MobilePullRefreshIndicator } from "./mobile/MobilePullRefreshIndicator"

export function MobileApp() {
  const [panel, setPanel] = useState<NotchPanel>(() => readMobileRouteFromLocation().panel)
  const [moreOpen, setMoreOpen] = useState(false)
  const { active: driveActive } = useDriveLive()

  useEffect(() => {
    document.documentElement.classList.add("notch-mobile")
    document.documentElement.classList.add("dark")
    if (!window.location.hash.match(/^#\/mobile\//)) {
      window.location.hash = mobileHashForPanel(panel)
    }
    return () => {
      document.documentElement.classList.remove("notch-mobile")
    }
  }, [panel])

  useEffect(() => {
    const sync = () => setPanel(readMobileRouteFromLocation().panel)
    window.addEventListener("hashchange", sync)
    return () => window.removeEventListener("hashchange", sync)
  }, [])

  const pick = useCallback((next: NotchPanel) => {
    void hapticTabChange()
    setPanel(next)
    window.location.hash = mobileHashForPanel(next)
  }, [])

  useEffect(() => {
    return registerAndroidBackHandler({
      getPanel: () => panel,
      onPanel: pick,
      onExitApp: () => void App.exitApp(),
      isMoreOpen: () => moreOpen,
      closeMore: () => setMoreOpen(false),
      isDriveFullscreen: () => document.documentElement.dataset.driveMapFs === "1",
    })
  }, [moreOpen, panel, pick])

  const driving = driveActive || isDriveActive()
  const panelProps = useNotchActivePanelProps(panel, "expanded", { onNavigatePanel: pick })
  const refreshPanel = useMobilePanelRefresh(panel)
  const pull = usePullToRefresh({ onRefresh: refreshPanel, enabled: !driving })
  const headerTitle = panelLabel(panel)

  const shell = (
    <div data-testid="mobile-app" className="flex h-full min-h-0 w-full flex-col bg-[#0a0a0a] text-white">
      {driving ? <RecordingBanner /> : null}
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 px-4 pb-2 pt-[max(0.65rem,env(safe-area-inset-top))]">
          <div className="min-w-0">
            <h1 className="truncate text-[18px] font-semibold tracking-tight">{headerTitle}</h1>
            <p className="text-[11px] text-white/45">Pocket Notch</p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              data-testid="mobile-more-trigger"
              className="rounded-full p-2.5 text-white/50 hover:bg-white/10"
              aria-label="More panels"
              onClick={() => setMoreOpen(true)}
            >
              <LayoutGrid className="size-5" strokeWidth={1.75} />
            </button>
            <ClerkAuthControls dark compact className="pt-0.5" />
          </div>
        </header>
      <main
        data-testid="mobile-main"
        data-active-panel={panel}
        className="relative min-h-0 flex-1 overflow-hidden px-2 py-3"
      >
        <MobilePullRefreshIndicator
          pullPx={pull.pullPx}
          refreshing={pull.refreshing}
          thresholdPx={pull.thresholdPx}
        />
        <div className="notch-mobile-pull-root notch-scroll h-full min-h-0">
          <NotchActivePanel {...panelProps} layout="compact" />
        </div>
      </main>
      <MobileTabBar active={panel} panels={MOBILE_PRIMARY_PANELS} onSelect={pick} />
      <MobileMoreSheet
        open={moreOpen}
        active={panel}
        onClose={() => setMoreOpen(false)}
        onSelect={pick}
      />
    </div>
  )

  return (
    <PanelLayoutContext.Provider value="compact">
      {isClerkConfigured() ? <ClerkMobileAuthProvider>{shell}</ClerkMobileAuthProvider> : shell}
    </PanelLayoutContext.Provider>
  )
}

function RecordingBanner() {
  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-emerald-500/25 bg-emerald-950/50 px-4 py-2">
      <span className="relative flex size-2 shrink-0">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-50" />
        <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
      </span>
      <p className="text-[12px] font-medium text-emerald-100/90">Drive logging — open Car to end & save</p>
    </div>
  )
}