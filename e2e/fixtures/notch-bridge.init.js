/**
 * Runs in the browser before the app (Playwright addInitScript).
 * Keep self-contained — no imports.
 */
() => {
  const calendarSnap = {
    configured: true,
    connected: false,
    events: [],
    calendars: [],
  }
  const weatherSnap = {
    locationLabel: "Testville",
    countryCode: "BG",
    temperature: 12,
    code: "clear",
    isDay: true,
    days: [],
    upcomingHours: [],
    fetchedAt: Date.now(),
  }

  const disconnectedSpotify = {
    connected: false,
    configured: true,
    isPlaying: false,
    track: null,
  }

  window.notch = {
    settings: {
      get: async () => ({}),
      set: async (patch) => patch,
      reset: async () => {},
    },
    desktop: {
      onNavigate: () => () => {},
    },
    weather: {
      snapshot: async () => weatherSnap,
    },
    spotify: {
      status: async () => disconnectedSpotify,
      connect: async () => disconnectedSpotify,
      disconnect: async () => disconnectedSpotify,
      action: async () => ({}),
      playUri: async () => ({}),
      recentlyPlayed: async () => [],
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
      }),
      connect: async () => ({}),
      disconnect: async () => ({}),
    },
    markets: {
      snapshot: async () => ({ quotes: [], configured: true }),
      chart: async () => ({ points: [], changePercent: null, high: null, low: null }),
    },
    cursor: {
      status: async () => ({ connected: false, usage: null, billing: null }),
    },
    mint: {
      status: async () => ({ connected: false, tailscaleIp: null, lanIp: null, stats: null }),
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
}