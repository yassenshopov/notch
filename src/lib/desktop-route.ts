import type { NotchPanel } from "./panel-routing"

const PANEL_IDS = new Set<NotchPanel>([
  "overview",
  "weather",
  "spotify",
  "media",
  "cursor",
  "clock",
  "markets",
  "github",
  "strava",
  "car",
  "home",
  "mint",
  "wifi-sense",
  "pi",
  "air",
  "calendar",
  "people",
  "health",
  "controls",
  "pacman",
  "settings",
])

export function parsePanelId(raw: string | null | undefined): NotchPanel | null {
  if (!raw) return null
  const id = decodeURIComponent(raw).trim() as NotchPanel
  return PANEL_IDS.has(id) ? id : null
}

export function desktopHashForPanel(panel: NotchPanel, detail?: string) {
  const base = `#/desktop/${encodeURIComponent(panel)}`
  if (panel === "people" && detail?.trim()) {
    return `${base}/${encodeURIComponent(detail.trim())}`
  }
  return base
}

export function readDesktopRouteFromLocation(): {
  isDesktop: boolean
  panel: NotchPanel
  personId?: string
} {
  const hash = window.location.hash.replace(/^#/, "")
  const match = hash.match(/^\/desktop\/([^/?]+)(?:\/([^/?]+))?/)
  const panel = parsePanelId(match?.[1]) ?? "overview"
  const personId =
    panel === "people" && match?.[2] ? decodeURIComponent(match[2]).trim() || undefined : undefined
  return { isDesktop: Boolean(match), panel, personId }
}
