import { App } from "@capacitor/app"
import { Capacitor } from "@capacitor/core"
import { Haptics, ImpactStyle } from "@capacitor/haptics"
import { SplashScreen } from "@capacitor/splash-screen"
import { StatusBar, Style } from "@capacitor/status-bar"
import type { NotchPanel } from "../panel-routing"

export async function initAndroidShell(): Promise<void> {
  if (Capacitor.getPlatform() !== "android") return
  try {
    await StatusBar.setStyle({ style: Style.Dark })
    await StatusBar.setBackgroundColor({ color: "#0a0a0a" })
  } catch {
    // Status bar plugin optional on older WebViews
  }
  try {
    await SplashScreen.hide()
  } catch {
    // ignore
  }
}

export async function hapticTabChange(): Promise<void> {
  if (Capacitor.getPlatform() !== "android") return
  try {
    await Haptics.impact({ style: ImpactStyle.Light })
  } catch {
    // ignore
  }
}

export function registerAndroidBackHandler(args: {
  getPanel: () => NotchPanel
  onPanel: (panel: NotchPanel) => void
  onExitApp: () => void
  isMoreOpen: () => boolean
  closeMore: () => void
  isDriveFullscreen: () => boolean
}): () => void {
  if (Capacitor.getPlatform() !== "android") return () => undefined

  let lastBackMs = 0

  const handle = App.addListener("backButton", () => {
    if (args.isDriveFullscreen()) return
    if (args.isMoreOpen()) {
      args.closeMore()
      return
    }
    const panel = args.getPanel()
    if (panel !== "overview") {
      void hapticTabChange()
      args.onPanel("overview")
      return
    }
    const now = Date.now()
    if (now - lastBackMs < 2200) {
      args.onExitApp()
    } else {
      lastBackMs = now
    }
  })

  return () => {
    void handle.then((h) => h.remove())
  }
}