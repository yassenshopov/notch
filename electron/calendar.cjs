/**
 * Google Calendar — OAuth + Calendar API (all selected calendars)
 */
const path = require("path")
const { app } = require("electron")
const { runLoopbackOAuth } = require("./oauth-loopback.cjs")

const SCOPES = [
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/calendar.events",
  /** Secondary calendar creation (Fitness & Health for sleep logging). */
  "https://www.googleapis.com/auth/calendar",
].join(" ")
const CALLBACK_PORT = 43112
let calendarAuthInFlight = false
const CACHE_MS = 5 * 60 * 1000
const CALENDAR_DB_STALE_MS = 30 * 60 * 1000
/** How far back / forward to expand recurring instances (Google events.list timeMin/timeMax). */
const CALENDAR_SYNC_PAST_MONTHS = 12
const CALENDAR_SYNC_FUTURE_YEARS = 5
const kv = require("./snapshot-kv.cjs")
const settingsStore = require("./settings-store.cjs")
const { readTokenFile, writeTokenFile, clearTokenFile } = require("./secure-token-file.cjs")
const CALENDAR_KV_NS = "calendar"

let cache = { at: 0, events: [], calendars: [] }

function tokenPath() {
  return path.join(app.getPath("userData"), "google-calendar-tokens.json")
}

function readTokens() {
  return readTokenFile(tokenPath())
}

function writeTokens(tokens) {
  writeTokenFile(tokenPath(), tokens)
}

function clearTokens() {
  clearTokenFile(tokenPath())
  cache = { at: 0, events: [], calendars: [] }
}

function getConfig() {
  return {
    clientId: process.env.GOOGLE_CALENDAR_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || "",
    clientSecret:
      process.env.GOOGLE_CALENDAR_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || "",
    redirectUri:
      process.env.GOOGLE_CALENDAR_REDIRECT_URI ||
      `http://127.0.0.1:${CALLBACK_PORT}/callback`,
  }
}

function isConfigured() {
  const { clientId, clientSecret } = getConfig()
  return Boolean(clientId && clientSecret)
}

function isConnected() {
  const tokens = readTokens()
  return Boolean(tokens?.refresh_token || tokens?.access_token)
}

function seedTokensFromEnv() {
  const refresh = process.env.GOOGLE_CALENDAR_REFRESH_TOKEN?.trim()
  const access = process.env.GOOGLE_CALENDAR_ACCESS_TOKEN?.trim()
  if (!refresh && !access) return
  const existing = readTokens()
  if (existing?.refresh_token) return
  writeTokens({
    access_token: access || "",
    refresh_token: refresh || "",
    expires_at: Date.now() + 60 * 60 * 1000,
  })
}

async function exchangeToken(body) {
  const { clientId, clientSecret } = getConfig()
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      ...body,
    }),
  })
  if (!res.ok) {
    const err = await res.text()
    throw new Error(`Google token failed: ${err}`)
  }
  return res.json()
}

/** @type {Promise<string | null> | null} */
let refreshInFlight = null

async function refreshAccessToken() {
  if (refreshInFlight) return refreshInFlight

  refreshInFlight = (async () => {
    const tokens = readTokens()
    if (!tokens?.refresh_token) return tokens?.access_token ?? null

    const refreshed = await exchangeToken({
      grant_type: "refresh_token",
      refresh_token: tokens.refresh_token,
    })

    const next = {
      access_token: refreshed.access_token,
      refresh_token: tokens.refresh_token,
      expires_at: Date.now() + (refreshed.expires_in ?? 3600) * 1000,
    }
    writeTokens(next)
    return next.access_token
  })().finally(() => {
    refreshInFlight = null
  })

  return refreshInFlight
}

async function getAccessToken() {
  seedTokensFromEnv()
  const tokens = readTokens()
  if (!tokens?.access_token && !tokens?.refresh_token) return null

  if (tokens.access_token && tokens.expires_at && tokens.expires_at > Date.now() + 30_000) {
    return tokens.access_token
  }

  if (!tokens.refresh_token) return tokens.access_token || null

  return refreshAccessToken()
}

function extractUrl(text) {
  if (!text) return null
  const match = String(text).match(/https?:\/\/[^\s<>"']+/i)
  return match ? match[0].replace(/[.,;]+$/, "") : null
}

function stripHtmlDescription(html) {
  if (!html) return null
  const text = String(html)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
  return text || null
}

// Google Calendar colorId → hex (keep in sync with src/lib/google-calendar-colors.ts)
const GOOGLE_CALENDAR_COLOR_BY_ID = {
  "1": "#7986cb",
  "2": "#33b679",
  "3": "#8e24aa",
  "4": "#e67c73",
  "5": "#f6bf26",
  "6": "#f4511e",
  "7": "#039be5",
  "8": "#616161",
  "9": "#3f51b5",
  "10": "#0b8043",
  "11": "#d50000",
}

const DEFAULT_CALENDAR_COLOR = "#039be5"

function colorFromGoogleId(colorId) {
  if (!colorId) return null
  return GOOGLE_CALENDAR_COLOR_BY_ID[String(colorId)] ?? null
}

function resolveCalendarColor(cal) {
  if (cal.backgroundColor && /^#[0-9a-f]{6}$/i.test(cal.backgroundColor)) {
    return cal.backgroundColor
  }
  return colorFromGoogleId(cal.colorId) || DEFAULT_CALENDAR_COLOR
}

function resolveEventColor(item, calendarColor) {
  return colorFromGoogleId(item.colorId) || calendarColor || DEFAULT_CALENDAR_COLOR
}

function mapGcalEvent(item, calendarId, calendarSummary, calendarColor) {
  const allDay = Boolean(item.start?.date && !item.start?.dateTime)
  let start = null
  if (item.start?.dateTime) {
    start = new Date(item.start.dateTime).toISOString()
  } else if (item.start?.date) {
    start = new Date(`${item.start.date}T12:00:00`).toISOString()
  }

  let end = start
  if (item.end?.dateTime) {
    end = new Date(item.end.dateTime).toISOString()
  } else if (item.end?.date) {
    end = new Date(`${item.end.date}T12:00:00`).toISOString()
  }

  const videoEntry = (item.conferenceData?.entryPoints ?? []).find(
    (e) => e.entryPointType === "video" && e.uri,
  )

  const eventId = item.id || `${start}-${item.summary}`
  const color = resolveEventColor(item, calendarColor)

  return {
    id: `${calendarId}:${eventId}`,
    iCalUID: item.iCalUID || null,
    summary: item.summary || "(No title)",
    start,
    end,
    allDay,
    location: item.location || null,
    calendarId,
    calendarName: calendarSummary || null,
    color,
    description: stripHtmlDescription(item.description),
    htmlLink: item.htmlLink || null,
    organizerName: item.organizer?.displayName || null,
    organizerEmail: item.organizer?.email || null,
    attendees: (item.attendees ?? []).map((a) => ({
      email: a.email || "",
      name: a.displayName || null,
      optional: Boolean(a.optional),
      responseStatus: a.responseStatus || null,
    })),
    status: item.status || null,
    visibility: item.visibility || null,
    joinUrl:
      item.hangoutLink ||
      videoEntry?.uri ||
      extractUrl(item.location) ||
      extractUrl(item.description) ||
      null,
  }
}

async function googleCalendarFetch(pathname, options = {}, allow401Retry = true) {
  const accessToken = await getAccessToken()
  if (!accessToken) {
    const err = new Error("not_connected")
    err.code = "not_connected"
    throw err
  }

  const { signal: _ignoredSignal, ...restOptions } = options
  const timeoutSignal =
    typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(25_000)
      : undefined

  const res = await fetch(`https://www.googleapis.com/calendar/v3${pathname}`, {
    ...restOptions,
    signal: timeoutSignal,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(restOptions.headers || {}),
    },
  })

  if (res.status === 401 && allow401Retry) {
    const tokens = readTokens()
    if (tokens) writeTokens({ ...tokens, expires_at: 0 })
    await refreshAccessToken()
    return googleCalendarFetch(pathname, options, false)
  }

  return res
}

/** Sync window for events.list (singleEvents=true expands recurrence inside this range). */
function eventTimeRange() {
  const now = new Date()
  const timeMin = new Date(
    now.getFullYear(),
    now.getMonth() - CALENDAR_SYNC_PAST_MONTHS,
    1,
    0,
    0,
    0,
    0,
  )
  const timeMax = new Date(
    now.getFullYear() + CALENDAR_SYNC_FUTURE_YEARS,
    now.getMonth() + 1,
    0,
    23,
    59,
    59,
    999,
  )
  return {
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    horizonStart: timeMin.getTime(),
    horizonEnd: timeMax.getTime(),
  }
}

async function fetchCalendarList() {
  const calendars = []
  let pageToken = null

  do {
    const params = new URLSearchParams({
      minAccessRole: "reader",
      maxResults: "250",
      showHidden: "true",
    })
    if (pageToken) params.set("pageToken", pageToken)

    const res = await googleCalendarFetch(`/users/me/calendarList?${params}`)
    if (!res.ok) throw new Error("calendar_list_failed")

    const data = await res.json()
    for (const cal of data.items ?? []) {
      if (cal.selected === false) continue
      if (cal.deleted === true) continue
      if (cal.accessRole === "freeBusyReader") continue
      calendars.push({
        id: cal.id,
        summary: cal.summaryOverride || cal.summary || cal.id,
        color: resolveCalendarColor(cal),
        writable: cal.accessRole === "owner" || cal.accessRole === "writer",
      })
    }
    pageToken = data.nextPageToken || null
  } while (pageToken)

  if (calendars.length === 0) {
    calendars.push({
      id: "primary",
      summary: "Primary",
      color: DEFAULT_CALENDAR_COLOR,
      writable: true,
    })
  }

  return calendars
}

async function fetchEventsForCalendar(calendarId, calendarSummary, calendarColor, timeMin, timeMax) {
  const events = []
  let pageToken = null

  do {
    const params = new URLSearchParams({
      timeMin,
      timeMax,
      singleEvents: "true",
      orderBy: "startTime",
      maxResults: "250",
    })
    if (pageToken) params.set("pageToken", pageToken)

    const res = await googleCalendarFetch(
      `/calendars/${encodeURIComponent(calendarId)}/events?${params}`,
    )
    if (!res.ok) {
      if (res.status === 403 || res.status === 404) return []
      throw new Error("calendar_fetch_failed")
    }

    const data = await res.json()
    for (const item of data.items ?? []) {
      const mapped = mapGcalEvent(item, calendarId, calendarSummary, calendarColor)
      if (mapped.start) events.push(mapped)
    }
    pageToken = data.nextPageToken || null
  } while (pageToken)

  return events
}

function dedupeEvents(events) {
  const out = []
  const seen = new Set()

  for (const event of events) {
    const key = event.iCalUID
      ? `${event.iCalUID}:${event.start}`
      : event.id
    if (seen.has(key)) continue
    seen.add(key)
    const { iCalUID: _iCalUID, ...rest } = event
    out.push(rest)
  }

  return out
}

async function fetchGoogleEvents() {
  const { timeMin, timeMax } = eventTimeRange()
  const calendars = await fetchCalendarList()

  const batches = await Promise.all(
    calendars.map((cal) =>
      fetchEventsForCalendar(cal.id, cal.summary, cal.color, timeMin, timeMax),
    ),
  )

  return {
    calendars,
    events: dedupeEvents(batches.flat()),
  }
}

async function snapshot(options = {}) {
  const configured = isConfigured()
  const connected = isConnected()

  if (!configured) {
    return { configured: false, connected: false, calendars: [], events: [], error: null }
  }
  if (!connected) {
    return { configured: true, connected: false, calendars: [], events: [], error: null }
  }

  const force = options.force === true
  const now = Date.now()
  if (!force && now - cache.at < CACHE_MS) {
    return {
      configured: true,
      connected: true,
      calendars: cache.calendars,
      events: cache.events,
      error: null,
    }
  }

  if (!force) {
    const row = await kv.readWithMeta(CALENDAR_KV_NS, "default")
    if (row?.payload && Array.isArray(row.payload.events)) {
      const age = row.syncedAt ? Date.now() - row.syncedAt : Number.POSITIVE_INFINITY
      if (age < CALENDAR_DB_STALE_MS) {
        cache = {
          at: row.syncedAt ?? now,
          events: row.payload.events,
          calendars: row.payload.calendars ?? [],
        }
        return {
          configured: true,
          connected: true,
          calendars: cache.calendars,
          events: cache.events,
          error: row.payload.error ?? null,
          fromCache: true,
          cachedAt: row.syncedAt,
        }
      }
    }
  }

  try {
    const { horizonStart, horizonEnd } = eventTimeRange()
    const { events: rawEvents, calendars } = await fetchGoogleEvents()
    const filtered = rawEvents
      .filter((e) => {
        const start = new Date(e.start).getTime()
        const end = new Date(e.end).getTime()
        return end >= horizonStart && start <= horizonEnd
      })
      .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())
    cache = { at: now, events: filtered, calendars }
    const result = {
      configured: true,
      connected: true,
      calendars,
      events: filtered,
      error: null,
    }
    await kv.write(CALENDAR_KV_NS, "default", {
      calendars,
      events: filtered,
      error: null,
    })
    return result
  } catch (err) {
    const row = await kv.readWithMeta(CALENDAR_KV_NS, "default").catch(() => null)
    if (row?.payload?.events) {
      return {
        configured: true,
        connected: true,
        calendars: row.payload.calendars ?? [],
        events: row.payload.events,
        error: err instanceof Error ? err.message : "calendar_error",
        fromCache: true,
        cachedAt: row.syncedAt,
      }
    }
    return {
      configured: true,
      connected: true,
      calendars: cache.calendars,
      events: cache.events,
      error: err instanceof Error ? err.message : "calendar_error",
    }
  }
}

function startAuth() {
  const { clientId, redirectUri } = getConfig()
  if (!clientId) {
    return Promise.reject(new Error("not_configured"))
  }

  return runLoopbackOAuth({
    port: CALLBACK_PORT,
    getInFlight: () => calendarAuthInFlight,
    setInFlight: (value) => {
      calendarAuthInFlight = value
    },
    successHtml:
      "<h1>Connected to Google Calendar</h1><p>You can close this window and return to notch.</p>",
    failHtml: "<h1>Google Calendar auth failed</h1><p>You can close this window.</p>",
    buildAuthorizeUrl: (state) => {
      const params = new URLSearchParams({
        client_id: clientId,
        response_type: "code",
        redirect_uri: redirectUri,
        scope: SCOPES,
        access_type: "offline",
        prompt: "consent",
        include_granted_scopes: "true",
        state,
      })
      return `https://accounts.google.com/o/oauth2/v2/auth?${params}`
    },
    onCallback: async (code) => {
      const tokens = await exchangeToken({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
      })
      writeTokens({
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token || readTokens()?.refresh_token || "",
        expires_at: Date.now() + (tokens.expires_in ?? 3600) * 1000,
      })
      cache = { at: 0, events: [], calendars: [] }
      clearPinnedSleepCalendarId()
    },
  })
}

const SLEEP_GCAL_EVENT_SUMMARY = "Sleep"
/** Sleep blocks are written to this calendar (created if missing). */
const SLEEP_GCAL_TARGET_CALENDAR = "Fitness & Health (new)"

function normalizeCalendarSummary(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/&amp;/g, "&")
}

function calendarSummaryMatches(a, b) {
  return normalizeCalendarSummary(a) === normalizeCalendarSummary(b)
}

/** Same breadth as calendar snapshot UI — hidden / unselected included. */
async function fetchAllCalendarsForSleepLookup() {
  const calendars = []
  let pageToken = null

  do {
    const params = new URLSearchParams({
      minAccessRole: "reader",
      maxResults: "250",
      showHidden: "true",
    })
    if (pageToken) params.set("pageToken", pageToken)

    const res = await googleCalendarFetch(`/users/me/calendarList?${params}`)
    if (!res.ok) throw new Error("calendar_list_failed")

    const data = await res.json()
    for (const cal of data.items ?? []) {
      if (cal.deleted === true) continue
      if (cal.accessRole === "freeBusyReader") continue
      const summary = cal.summaryOverride || cal.summary || cal.id
      calendars.push({
        id: cal.id,
        summary,
        canonicalSummary: cal.summary || "",
        writable: cal.accessRole === "owner" || cal.accessRole === "writer",
        summaryOverride: cal.summaryOverride || "",
      })
    }
    pageToken = data.nextPageToken || null
  } while (pageToken)

  return calendars
}

/** Match canonical Google calendar name only — not summaryOverride (local rename). */
function calendarRowMatchesSleepTarget(cal, targetName = SLEEP_GCAL_TARGET_CALENDAR) {
  const canonical = cal.canonicalSummary || ""
  if (!canonical) return false
  return calendarSummaryMatches(canonical, targetName)
}

async function loadSleepCalendarCandidates() {
  return fetchAllCalendarsForSleepLookup()
}

function readPinnedSleepCalendarId() {
  const settings = settingsStore.readSettings()
  const id = settings?.health?.sleepGoogleCalendarId
  return typeof id === "string" && id.trim() ? id.trim() : null
}

function pinSleepCalendarId(calendarId) {
  if (!calendarId) return
  const settings = settingsStore.readSettings()
  if (settings?.health?.sleepGoogleCalendarId === calendarId) return
  settingsStore.writeSettings({
    health: {
      ...(settings.health || {}),
      sleepGoogleCalendarId: calendarId,
    },
  })
}

function clearPinnedSleepCalendarId() {
  const settings = settingsStore.readSettings()
  if (!settings?.health?.sleepGoogleCalendarId) return
  settingsStore.writeSettings({
    health: {
      ...(settings.health || {}),
      sleepGoogleCalendarId: null,
    },
  })
}

async function fetchCanonicalCalendarSummary(calendarId) {
  const listRes = await googleCalendarFetch(
    `/users/me/calendarList/${encodeURIComponent(calendarId)}`,
  )
  if (listRes.ok) {
    const row = await listRes.json()
    const fromList = typeof row.summary === "string" ? row.summary.trim() : ""
    if (fromList) return fromList
  }

  const res = await googleCalendarFetch(`/calendars/${encodeURIComponent(calendarId)}`)
  if (!res.ok) return null
  const data = await res.json()
  return typeof data.summary === "string" ? data.summary.trim() : null
}

async function calendarIdMatchesSleepTarget(
  calendarId,
  targetName = SLEEP_GCAL_TARGET_CALENDAR,
) {
  if (!calendarId) return false
  const summary = await fetchCanonicalCalendarSummary(calendarId)
  if (!summary) return false
  return calendarSummaryMatches(summary, targetName)
}

async function resolveSleepTargetCalendarId(targetName = SLEEP_GCAL_TARGET_CALENDAR) {
  const pinned = readPinnedSleepCalendarId()
  if (pinned && (await calendarIdMatchesSleepTarget(pinned, targetName))) {
    return pinned
  }
  if (pinned) {
    clearPinnedSleepCalendarId()
  }

  const list = await loadSleepCalendarCandidates()
  const matches = list.filter((cal) => cal.writable && calendarRowMatchesSleepTarget(cal, targetName))
  if (matches.length === 0) {
    const readOnly = list.find((cal) => calendarRowMatchesSleepTarget(cal, targetName))
    if (readOnly) return { error: "calendar_write_denied" }
    return { error: "calendar_target_missing" }
  }

  const exact =
    matches.find((cal) =>
      calendarSummaryMatches(cal.canonicalSummary || "", targetName),
    ) ?? matches[0]
  const calendarId = exact.id
  pinSleepCalendarId(calendarId)
  cache = { at: 0, events: cache.events, calendars: cache.calendars }
  return calendarId
}

async function createSleepEvent(payload) {
  if (!isConnected()) {
    return { ok: false, error: "not_connected" }
  }
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "invalid_payload" }
  }
  const sleepStart = typeof payload.sleepStart === "string" ? payload.sleepStart.trim() : ""
  const sleepEnd = typeof payload.sleepEnd === "string" ? payload.sleepEnd.trim() : ""
  const requestedName =
    typeof payload.calendarName === "string" && payload.calendarName.trim()
      ? payload.calendarName.trim()
      : SLEEP_GCAL_TARGET_CALENDAR
  if (!sleepStart || !sleepEnd) {
    return { ok: false, error: "invalid_payload" }
  }
  if (!calendarSummaryMatches(requestedName, SLEEP_GCAL_TARGET_CALENDAR)) {
    return { ok: false, error: "calendar_target_missing" }
  }

  try {
    const resolved = await resolveSleepTargetCalendarId(requestedName)
    if (resolved && typeof resolved === "object" && resolved.error) {
      return { ok: false, error: resolved.error }
    }
    const calendarId = typeof resolved === "string" ? resolved : ""
    if (!calendarId || !(await calendarIdMatchesSleepTarget(calendarId, requestedName))) {
      return { ok: false, error: "calendar_target_missing" }
    }

    const created = await createEvent({
      calendarId,
      summary: SLEEP_GCAL_EVENT_SUMMARY,
      start: sleepStart,
      end: sleepEnd,
    })
    if (created.ok) {
      pinSleepCalendarId(calendarId)
    }
    return created
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      (err.name === "TimeoutError" || err.name === "AbortError")
    ) {
      return { ok: false, error: "timeout" }
    }
    if (err && typeof err === "object" && "code" in err && err.code === "not_connected") {
      return { ok: false, error: "not_connected" }
    }
    return { ok: false, error: "create_failed" }
  }
}

async function createEvent(payload) {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "invalid_payload" }
  }

  const calendarId = typeof payload.calendarId === "string" ? payload.calendarId.trim() : ""
  const summary = typeof payload.summary === "string" ? payload.summary.trim() : ""
  const start = typeof payload.start === "string" ? payload.start.trim() : ""
  const end = typeof payload.end === "string" ? payload.end.trim() : ""
  const timeZone =
    typeof payload.timeZone === "string" && payload.timeZone.trim()
      ? payload.timeZone.trim()
      : Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
  const location =
    typeof payload.location === "string" && payload.location.trim()
      ? payload.location.trim()
      : null

  if (!calendarId || !summary || !start || !end) {
    return { ok: false, error: "invalid_payload" }
  }

  const scheduleFields = scheduleFieldsFromPayload({
    start,
    end,
    allDay: false,
    timeZone,
  })
  const body = {
    summary,
    start: scheduleFields.start,
    end: scheduleFields.end,
    ...(location ? { location } : {}),
  }

  const res = await googleCalendarFetch(
    `/calendars/${encodeURIComponent(calendarId)}/events`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  )

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      return { ok: false, error: "calendar_write_denied" }
    }
    if (res.status === 400) {
      return { ok: false, error: "invalid_payload" }
    }
    return { ok: false, error: "create_failed" }
  }

  const item = await res.json()
  let event = null
  try {
    const calendars = await fetchCalendarList()
    const calMeta = calendars.find((c) => c.id === calendarId)
    const calendarSummary = calMeta?.summary || null
    const calendarColor = calMeta?.color || DEFAULT_CALENDAR_COLOR
    event = mapGcalEvent(item, calendarId, calendarSummary, calendarColor)
  } catch {
    event = mapGcalEvent(item, calendarId, null, DEFAULT_CALENDAR_COLOR)
  }
  cache = { at: 0, events: cache.events, calendars: cache.calendars }
  return { ok: true, event }
}

async function deleteEvent(payload) {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "invalid_payload" }
  }

  const calendarId = typeof payload.calendarId === "string" ? payload.calendarId.trim() : ""
  const eventId = typeof payload.eventId === "string" ? payload.eventId.trim() : ""
  if (!calendarId || !eventId) {
    return { ok: false, error: "invalid_payload" }
  }

  const res = await googleCalendarFetch(
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    { method: "DELETE" },
  )

  if (!res.ok && res.status !== 204 && res.status !== 410) {
    if (res.status === 401 || res.status === 403) {
      return { ok: false, error: "calendar_write_denied" }
    }
    return { ok: false, error: "delete_failed" }
  }

  cache = { at: 0, events: cache.events, calendars: cache.calendars }
  return { ok: true }
}

function scheduleFieldsFromPayload({ start, end, allDay, timeZone }) {
  if (allDay) {
    return {
      start: { date: start.slice(0, 10) },
      end: { date: end.slice(0, 10) },
    }
  }
  const hasOffset =
    /[+-]\d{2}:\d{2}$/.test(start) ||
    start.endsWith("Z") ||
    /[+-]\d{2}:\d{2}$/.test(end) ||
    end.endsWith("Z")
  if (hasOffset) {
    return {
      start: { dateTime: start },
      end: { dateTime: end },
    }
  }
  return {
    start: { dateTime: start, timeZone },
    end: { dateTime: end, timeZone },
  }
}

function applyScheduleFieldsToEvent(existing, scheduleFields, allDay) {
  const next = { ...existing }
  if (allDay) {
    next.start = { date: scheduleFields.start.date }
    next.end = { date: scheduleFields.end.date }
    return next
  }
  next.start = { ...scheduleFields.start }
  next.end = { ...scheduleFields.end }
  if (next.start) delete next.start.date
  if (next.end) delete next.end.date
  return next
}

async function updateEvent(payload) {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "invalid_payload" }
  }

  const calendarId = typeof payload.calendarId === "string" ? payload.calendarId.trim() : ""
  const eventId = typeof payload.eventId === "string" ? payload.eventId.trim() : ""
  const start = typeof payload.start === "string" ? payload.start.trim() : ""
  const end = typeof payload.end === "string" ? payload.end.trim() : ""
  const allDay = payload.allDay === true
  const timeZone =
    typeof payload.timeZone === "string" && payload.timeZone.trim()
      ? payload.timeZone.trim()
      : Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"

  if (!calendarId || !eventId || !start || !end) {
    return { ok: false, error: "invalid_payload" }
  }

  const scheduleFields = scheduleFieldsFromPayload({ start, end, allDay, timeZone })
  const path = `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`

  const getRes = await googleCalendarFetch(path)
  if (!getRes.ok) {
    if (getRes.status === 401 || getRes.status === 403) {
      return { ok: false, error: "calendar_write_denied" }
    }
    return { ok: false, error: "update_failed" }
  }
  const existing = await getRes.json()
  const body = applyScheduleFieldsToEvent(existing, scheduleFields, allDay)
  const res = await googleCalendarFetch(path, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      return { ok: false, error: "calendar_write_denied" }
    }
    return { ok: false, error: "update_failed" }
  }

  const item = await res.json()
  const calendars = await fetchCalendarList()
  const calMeta = calendars.find((c) => c.id === calendarId)
  const calendarSummary = calMeta?.summary || null
  const calendarColor = calMeta?.color || DEFAULT_CALENDAR_COLOR
  const event = mapGcalEvent(item, calendarId, calendarSummary, calendarColor)
  cache = { at: 0, events: cache.events, calendars: cache.calendars }
  return { ok: true, event }
}

async function moveEvent(payload) {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "invalid_payload" }
  }

  const calendarId = typeof payload.calendarId === "string" ? payload.calendarId.trim() : ""
  const eventId = typeof payload.eventId === "string" ? payload.eventId.trim() : ""
  const destinationCalendarId =
    typeof payload.destinationCalendarId === "string" ? payload.destinationCalendarId.trim() : ""

  if (!calendarId || !eventId || !destinationCalendarId) {
    return { ok: false, error: "invalid_payload" }
  }

  if (calendarId === destinationCalendarId) {
    return { ok: false, error: "same_calendar" }
  }

  const params = new URLSearchParams({ destination: destinationCalendarId })
  const res = await googleCalendarFetch(
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}/move?${params}`,
    { method: "POST" },
  )

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      return { ok: false, error: "calendar_write_denied" }
    }
    return { ok: false, error: "move_failed" }
  }

  const item = await res.json()
  const calendars = await fetchCalendarList()
  const calMeta = calendars.find((c) => c.id === destinationCalendarId)
  const calendarSummary = calMeta?.summary || null
  const calendarColor = calMeta?.color || DEFAULT_CALENDAR_COLOR
  const event = mapGcalEvent(item, destinationCalendarId, calendarSummary, calendarColor)
  cache = { at: 0, events: cache.events, calendars: cache.calendars }
  return { ok: true, event }
}

function disconnect() {
  clearTokens()
  clearPinnedSleepCalendarId()
  void kv.remove(CALENDAR_KV_NS, "default")
  return snapshot({ force: true })
}

function getRedirectUri() {
  return getConfig().redirectUri
}

module.exports = {
  snapshot,
  startAuth,
  disconnect,
  createEvent,
  createSleepEvent,
  deleteEvent,
  updateEvent,
  moveEvent,
  isConfigured,
  isConnected,
  getRedirectUri,
}
