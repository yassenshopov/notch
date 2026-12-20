import { rainyWeatherNow } from "./weather"

type Listener = (...args: unknown[]) => void

const emptyListeners = new Map<string, Set<Listener>>()

function emptySnapshot<T extends object>(extra: T): T {
  return extra
}

/** Installs a full `window.notch` stub for Vitest jsdom and Playwright. */
export function installNotchBridgeMock(win: Window = window) {
  const listeners: { desktopNav: Set<(panel: string) => void> } = { desktopNav: new Set() }

  const calendarSnap = {
    configured: true,
    connected: false,
    events: [] as unknown[],
    calendars: [],
  }

  const bridge = {
    settings: {
      get: async () => ({}),
      set: async (patch: object) => patch,
      reset: async () => {},
    },
    desktop: {
      onNavigate: (cb: (panel: string) => void) => {
        listeners.desktopNav.add(cb)
        return () => listeners.desktopNav.delete(cb)
      },
      openPanel: (panel: string) => {
        for (const cb of listeners.desktopNav) cb(panel)
      },
    },
    weather: {
      snapshot: async () => rainyWeatherNow(),
    },
    spotify: {
      status: async () => ({
        connected: false,
        configured: true,
        isPlaying: false,
        track: null,
      }),
      connect: async () => ({ connected: false, configured: true, isPlaying: false, track: null }),
      disconnect: async () => ({ connected: false, configured: true, isPlaying: false, track: null }),
      action: async () => ({}),
      playUri: async () => ({}),
      recentlyPlayed: async () => [],
      lyrics: async () => ({ found: false }),
    },
    calendar: {
      snapshot: async () => calendarSnap,
      connect: async () => ({ ...calendarSnap, connected: true }),
      disconnect: async () => calendarSnap,
    },
    github: {
      status: async () => ({
        configured: true,
        connected: false,
        login: null,
        avatarUrl: null,
        profile: null,
        notifications: [],
        pullRequests: [],
        contributions: null,
        todayBreakdown: null,
      }),
    },
    strava: {
      status: async () => ({
        configured: true,
        connected: false,
        athlete: null,
        activities: [],
        error: null,
      }),
      connect: async () => ({}),
      disconnect: async () => ({}),
    },
    markets: {
      snapshot: async () => ({ quotes: [], configured: true }),
      chart: async () => ({
        points: [],
        changePercent: null,
        high: null,
        low: null,
      }),
    },
    cursor: {
      status: async () => ({
        connected: false,
        usage: null,
        billing: null,
      }),
    },
    mint: {
      status: async () => ({
        connected: false,
        tailscaleIp: null,
        lanIp: null,
        stats: null,
      }),
      history: async () => ({ points: [] }),
    },
    pi: {
      status: async () => ({ connected: false, stats: null }),
      history: async () => ({ points: [] }),
    },
    wifiSense: {
      post: async () => ({ ok: true, status: 200, body: {} }),
    },
    media: {
      status: async () => ({ active: false, title: null }),
      action: async () => {},
    },
  }

  ;(win as Window & { notch?: typeof bridge }).notch = bridge as typeof win extends { notch?: infer N }
    ? N
    : never

  return bridge
}

/** Inline script for Playwright `addInitScript` (no imports). */
export function notchBridgeInitScript(): string {
  return `(${installNotchBridgeMock.toString()})();`
}