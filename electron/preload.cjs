const { contextBridge, ipcRenderer } = require("electron")
const { exposeClerkBridge } = require("@clerk/electron/preload")

exposeClerkBridge()

const verifyExpandBridge =
  process.env.NOTCH_VERIFY_EXPAND === "1"
    ? {
        onTestExpand: (cb) => {
          const handler = () => cb()
          ipcRenderer.on("notch:test-expand", handler)
          return () => ipcRenderer.removeListener("notch:test-expand", handler)
        },
      }
    : {}

contextBridge.exposeInMainWorld("notch", {
  ...verifyExpandBridge,
  desktop: {
    open: (panel) => ipcRenderer.invoke("desktop:open", panel),
    onNavigate: (cb) => {
      const handler = (_event, panel) => cb(panel)
      ipcRenderer.on("desktop:navigate", handler)
      return () => ipcRenderer.removeListener("desktop:navigate", handler)
    },
  },
  setExpanded: (payload) => ipcRenderer.invoke("notch:set-expanded", payload),
  setPassthrough: (pass) => ipcRenderer.invoke("notch:set-passthrough", pass),
  reposition: () => ipcRenderer.invoke("notch:reposition"),
  getPlacement: () => ipcRenderer.invoke("notch:placement-get"),
  dragStart: (payload) => ipcRenderer.invoke("notch:drag-start", payload),
  dragMove: (payload) => ipcRenderer.send("notch:drag-move", payload),
  dragEnd: () => ipcRenderer.invoke("notch:drag-end"),
  dragCancel: () => ipcRenderer.invoke("notch:drag-cancel"),
  onPlacement: (cb) => {
    const handler = (_event, placement) => cb(placement)
    ipcRenderer.on("notch:placement", handler)
    return () => ipcRenderer.removeListener("notch:placement", handler)
  },
  onBlur: (cb) => {
    const handler = () => cb()
    ipcRenderer.on("notch:window-blur", handler)
    return () => ipcRenderer.removeListener("notch:window-blur", handler)
  },
  onEscape: (cb) => {
    const handler = () => cb()
    ipcRenderer.on("notch:escape", handler)
    return () => ipcRenderer.removeListener("notch:escape", handler)
  },
  platform: process.platform,
  spotify: {
    status: () => ipcRenderer.invoke("spotify:status"),
    connect: () => ipcRenderer.invoke("spotify:connect"),
    disconnect: () => ipcRenderer.invoke("spotify:disconnect"),
    action: (action, options) => ipcRenderer.invoke("spotify:action", action, options),
    recentlyPlayed: (limit) => ipcRenderer.invoke("spotify:recently-played", limit),
    listeningHistory: (limit) => ipcRenderer.invoke("spotify:listening-history", limit),
    libraryStatus: () => ipcRenderer.invoke("spotify:library-status"),
    insights: (options) => ipcRenderer.invoke("spotify:insights", options),
    dayDetail: (date) => ipcRenderer.invoke("spotify:day-detail", date),
    importExtended: (dir) => ipcRenderer.invoke("spotify:import-extended", dir),
    playUri: (uri, options) => ipcRenderer.invoke("spotify:play-uri", uri, options),
    lyrics: (query) => ipcRenderer.invoke("spotify:lyrics", query),
  },
  settings: {
    get: () => ipcRenderer.invoke("settings:get"),
    set: (partial) => ipcRenderer.invoke("settings:set", partial),
    reset: () => ipcRenderer.invoke("settings:reset"),
  },
  operational: {
    health: () => ipcRenderer.invoke("operational:health"),
  },
  backup: {
    export: (options) => ipcRenderer.invoke("backup:export", options),
    import: (options) => ipcRenderer.invoke("backup:import", options),
  },
  clerk: {
    setSession: (payload) => ipcRenderer.invoke("clerk:set-session", payload),
    clearSession: () => ipcRenderer.invoke("clerk:clear-session"),
    status: () => ipcRenderer.invoke("clerk:status"),
  },
  cursor: {
    status: (options) => ipcRenderer.invoke("cursor:status", options),
    analytics: (options) => ipcRenderer.invoke("cursor:analytics", options),
    insights: (options) => ipcRenderer.invoke("cursor:insights", options),
    openDashboard: () => ipcRenderer.invoke("cursor:open-dashboard"),
    openUrl: (url) => ipcRenderer.invoke("cursor:open-url", url),
  },
  markets: {
    snapshot: (watchlist) => ipcRenderer.invoke("markets:snapshot", watchlist),
    chart: (quote, range) => ipcRenderer.invoke("markets:chart", quote, range),
  },
  github: {
    status: (options) => ipcRenderer.invoke("github:status", options),
    insights: (options) => ipcRenderer.invoke("github:insights", options),
    weeklyRepoStack: (options) => ipcRenderer.invoke("github:weekly-repo-stack", options),
    dayBreakdown: (options) => ipcRenderer.invoke("github:day-breakdown", options),
    notificationsInbox: (options) => ipcRenderer.invoke("github:notifications-inbox", options),
    markNotificationRead: (threadId) => ipcRenderer.invoke("github:notification-read", threadId),
    markAllNotificationsRead: () => ipcRenderer.invoke("github:notifications-read-all"),
    openUrl: (url) => ipcRenderer.invoke("github:open-url", url),
    repoPullRequests: async (options) => {
      try {
        return await ipcRenderer.invoke("github:repo-pull-requests", options)
      } catch (primary) {
        try {
          return await ipcRenderer.invoke("github:weekly-repo-stack", {
            repoPullRequests: options?.repo,
            force: options?.force,
          })
        } catch {
          const msg = primary?.message ?? "github_repo_prs_error"
          return {
            configured: true,
            connected: false,
            repo: options?.repo ?? "",
            items: [],
            error: msg,
            message:
              /no handler registered/i.test(msg) || msg === "github_repo_prs_error"
                ? "Fully quit and reopen Notch so the GitHub PR API can load."
                : undefined,
          }
        }
      }
    },
    pullRequestDetail: async (options) => {
      try {
        return await ipcRenderer.invoke("github:pull-request-detail", options)
      } catch (primary) {
        try {
          return await ipcRenderer.invoke("github:weekly-repo-stack", {
            pullRequestDetail: { repo: options?.repo, number: options?.number },
            force: options?.force,
          })
        } catch {
          return {
            configured: true,
            connected: false,
            error: primary?.message ?? "github_pr_detail_error",
            message: "Fully quit and reopen Notch, then try again.",
          }
        }
      }
    },
    repoIssues: async (options) => {
      try {
        return await ipcRenderer.invoke("github:repo-issues", options)
      } catch (primary) {
        try {
          return await ipcRenderer.invoke("github:weekly-repo-stack", {
            repoIssues: options?.repo,
            force: options?.force,
          })
        } catch {
          const msg = primary?.message ?? "github_repo_issues_error"
          return {
            configured: true,
            connected: false,
            repo: options?.repo ?? "",
            items: [],
            error: msg,
            message:
              /no handler registered/i.test(msg) || msg === "github_repo_issues_error"
                ? "Fully quit and reopen Notch so the GitHub issues API can load."
                : undefined,
          }
        }
      }
    },
    issueDetail: async (options) => {
      try {
        return await ipcRenderer.invoke("github:issue-detail", options)
      } catch (primary) {
        try {
          return await ipcRenderer.invoke("github:weekly-repo-stack", {
            issueDetail: { repo: options?.repo, number: options?.number },
            force: options?.force,
          })
        } catch {
          return {
            configured: true,
            connected: false,
            error: primary?.message ?? "github_issue_detail_error",
            message: "Fully quit and reopen Notch, then try again.",
          }
        }
      }
    },
  },
  mint: {
    status: (options) => ipcRenderer.invoke("mint:status", options),
  },
  wifiSense: {
    post: (options) => ipcRenderer.invoke("wifi-sense:post", options),
  },
  pi: {
    status: (options) => ipcRenderer.invoke("pi:status", options),
    displayMode: (options) => ipcRenderer.invoke("pi-display:mode", options),
    displaySetMode: (mode, options) => ipcRenderer.invoke("pi-display:set-mode", mode, options),
    displayNowPlaying: (options) => ipcRenderer.invoke("pi-display:now-playing", options),
  },
  piDisplay: {
    mode: (options) => ipcRenderer.invoke("pi-display:mode", options),
    setMode: (mode, options) => ipcRenderer.invoke("pi-display:set-mode", mode, options),
    nowPlaying: (options) => ipcRenderer.invoke("pi-display:now-playing", options),
  },
  strava: {
    status: (options) => ipcRenderer.invoke("strava:status", options),
    activity: (activityId) => ipcRenderer.invoke("strava:activity", activityId),
    activityStreams: (activityId) => ipcRenderer.invoke("strava:activity-streams", activityId),
    connect: () => ipcRenderer.invoke("strava:connect"),
    disconnect: () => ipcRenderer.invoke("strava:disconnect"),
    openUrl: (url) => ipcRenderer.invoke("strava:open-url", url),
  },
  media: {
    status: () => ipcRenderer.invoke("media:status"),
    action: (action) => ipcRenderer.invoke("media:action", action),
  },
  calendar: {
    snapshot: (options) => ipcRenderer.invoke("calendar:snapshot", options),
    connect: () => ipcRenderer.invoke("calendar:connect"),
    disconnect: () => ipcRenderer.invoke("calendar:disconnect"),
    createEvent: (payload) => ipcRenderer.invoke("calendar:create-event", payload),
    createSleepEvent: (payload) => ipcRenderer.invoke("calendar:create-sleep-event", payload),
    deleteEvent: (payload) => ipcRenderer.invoke("calendar:delete-event", payload),
    updateEvent: (payload) => ipcRenderer.invoke("calendar:update-event", payload),
    moveEvent: (payload) => ipcRenderer.invoke("calendar:move-event", payload),
    redirectUri: () => ipcRenderer.invoke("calendar:redirect-uri"),
    openUrl: (url) => ipcRenderer.invoke("calendar:open-url", url),
  },
  wallpaper: {
    regenerate: (options) => ipcRenderer.invoke("wallpaper:regenerate", options),
    pickOutputFolder: () => ipcRenderer.invoke("wallpaper:pick-output-folder"),
    syncMint: () => ipcRenderer.invoke("wallpaper:sync-mint"),
  },
  controls: {
    status: () => ipcRenderer.invoke("controls:status"),
    setVolume: (level) => ipcRenderer.invoke("controls:set-volume", level),
    setMuted: (muted) => ipcRenderer.invoke("controls:set-muted", muted),
    setMicMuted: (muted) => ipcRenderer.invoke("controls:set-mic-muted", muted),
    setBrightness: (level) => ipcRenderer.invoke("controls:set-brightness", level),
    setPlayback: (id) => ipcRenderer.invoke("controls:set-playback", id),
    setBluetooth: (id, connected) =>
      ipcRenderer.invoke("controls:set-bluetooth", { id, connected }),
  },
  mapTiles: {
    fetchCartoApiKey: () => ipcRenderer.invoke("notch:carto-api-key"),
  },
  car: {
    listTrips: (vehicleId) => ipcRenderer.invoke("car:vehicle-trips", vehicleId),
  },
  keyboardLayout: {
    getCurrent: () => ipcRenderer.invoke("keyboard-layout:current"),
    onChange: (cb) => {
      const handler = (_event, layout) => cb(layout)
      ipcRenderer.on("keyboard-layout:changed", handler)
      return () => ipcRenderer.removeListener("keyboard-layout:changed", handler)
    },
  },
})
