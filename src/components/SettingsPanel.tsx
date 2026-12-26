import { AnimatePresence, motion } from "motion/react"
import { useEffect, useState, type ReactNode } from "react"
import { DEFAULT_WEATHER_LOCATION } from "../config/default-location"
import type { ChartStyle, ClockFormat, MarketWatchItem, ThemeMode } from "../config/settings"
import { resetSettings, updateSettings, useSettings } from "../config/settings-store"
import { notchUi, notchUiFast } from "../lib/island-motion"
import { CRYPTO_IDS } from "../lib/market-assets"
import {
  mergeYearWallpaper,
  wallpaperFileName,
  wallpaperOutputDirLabel,
  type YearWallpaperShape,
} from "../lib/year-wallpaper"
import { useTheme } from "../hooks/useTheme"
import { usePanelLayout } from "../lib/panel-layout"
import { cn } from "../lib/utils"
import { BentoGrid, BentoTile, bentoPad, type BentoCol } from "./desktop/DesktopBento"
import { PanelPageHeader } from "./desktop/PanelPageHeader"
import { SegmentedControl } from "./SegmentedControl"
import { YearWallpaperPreview } from "./YearWallpaperPreview"
import { ClerkAuthControls } from "./ClerkAuthControls"
import { isPocketNotchShell } from "../lib/platform/runtime"
import { MobileIntegrationNotice } from "./mobile/MobileIntegrationNotice"
import type { CalendarSnapshot } from "../lib/calendar"
import { CalendarSettingsDialog } from "./desktop/CalendarSettingsDialog"
import {
  SettingsBackupSection,
  SettingsConnectionHealthSection,
} from "./SettingsOperationalPanel"
import { SleepStageColorsEditor } from "./health/SleepStageColorsEditor"

type Props = {
  spotifyConnected: boolean
  spotifyConfigured: boolean
  onConnectSpotify: () => void
  onDisconnectSpotify: () => void
  connecting?: boolean
  stravaConnected: boolean
  stravaConfigured: boolean
  onConnectStrava: () => void
  onDisconnectStrava: () => void
  stravaConnecting?: boolean
  calendarConnected: boolean
  calendarConfigured: boolean
  onConnectCalendar: () => void
  onDisconnectCalendar: () => void
  calendarConnecting?: boolean
  calendarSnapshot: CalendarSnapshot
}

export function SettingsPanel({
  spotifyConnected,
  spotifyConfigured,
  onConnectSpotify,
  onDisconnectSpotify,
  connecting,
  stravaConnected,
  stravaConfigured,
  onConnectStrava,
  onDisconnectStrava,
  stravaConnecting,
  calendarConnected,
  calendarConfigured,
  onConnectCalendar,
  onDisconnectCalendar,
  calendarConnecting,
  calendarSnapshot,
}: Props) {
  const s = useSettings()
  const desktop = usePanelLayout() === "desktop"
  const mobile = isPocketNotchShell()
  const dark = useTheme()
  const year = new Date().getFullYear()
  const wallpaper = mergeYearWallpaper(s.yearWallpaper)
  const [wallpaperBusy, setWallpaperBusy] = useState(false)
  const [wallpaperNote, setWallpaperNote] = useState<string | null>(null)
  const [calendarSettingsOpen, setCalendarSettingsOpen] = useState(false)

  const patchWallpaper = (patch: Partial<typeof wallpaper>) => {
    void updateSettings({ yearWallpaper: { ...wallpaper, ...patch } })
  }
  const [manualLabel, setManualLabel] = useState(
    s.location.mode === "manual" ? s.location.label : "",
  )
  const [manualLat, setManualLat] = useState(
    s.location.mode === "manual" ? String(s.location.latitude) : "",
  )
  const [manualLon, setManualLon] = useState(
    s.location.mode === "manual" ? String(s.location.longitude) : "",
  )
  const [manualCountry, setManualCountry] = useState(
    s.location.mode === "manual"
      ? s.location.countryCode ?? DEFAULT_WEATHER_LOCATION.countryCode
      : DEFAULT_WEATHER_LOCATION.countryCode,
  )

  const saveManual = (
    label = manualLabel,
    lat = manualLat,
    lon = manualLon,
    countryCode = manualCountry,
  ) => {
    void updateSettings({
      location: {
        mode: "manual",
        latitude: Number(lat) || DEFAULT_WEATHER_LOCATION.latitude,
        longitude: Number(lon) || DEFAULT_WEATHER_LOCATION.longitude,
        label: label || DEFAULT_WEATHER_LOCATION.label,
        countryCode: countryCode.trim().toUpperCase().slice(0, 2) || DEFAULT_WEATHER_LOCATION.countryCode,
      },
    })
  }

  return (
    <div
      className={cn(
        "flex flex-col pr-1",
        desktop ? "min-h-0 pb-4" : "notch-scroll h-full min-h-0",
      )}
      onClick={(e) => e.stopPropagation()}
    >
      <PanelPageHeader className="mb-5">
        <p className="text-[15px] font-semibold tracking-tight">Settings</p>
        <p className="mt-1 text-[12px] text-black/45 dark:text-white/45">
          {mobile
            ? "Phone-friendly preferences — island & desktop wallpaper live in desktop Notch."
            : "Grouped by topic — general, island, integrations, and servers."}
        </p>
      </PanelPageHeader>

      {mobile ? (
        <MobileIntegrationNotice
          integration="Integrations"
          title="Desktop OAuth"
          className="mb-4 text-left"
        >
          Spotify, GitHub, Google Calendar, and Strava connect in desktop Notch. Here you can tune
          units, location, privacy, and account sync.
        </MobileIntegrationNotice>
      ) : null}

      {mobile ? (
        <div className="mb-4">
          <SettingsTile col={12}>
            <Section
              title="Markets watchlist"
              description="Crypto loads live on phone; stocks sync from desktop when signed in."
            >
              <WatchlistField
                value={s.markets.watchlist.map((w) => w.symbol).join(", ")}
                onSave={(raw) => {
                  const items = parseWatchlist(raw)
                  void updateSettings({ markets: { ...s.markets, watchlist: items } })
                }}
              />
            </Section>
          </SettingsTile>
        </div>
      ) : null}

      <SettingsShell>
        <SettingsGroupLabel title="General" />

        <SettingsTile col={6}>
          <Section title="App" description="Startup, appearance, clock, and motion.">
            {!mobile ? (
              <Row label="Launch at login">
                <Segmented
                  value={s.launchAtLogin ? "on" : "off"}
                  options={[
                    { value: "on", label: "On" },
                    { value: "off", label: "Off" },
                  ]}
                  onChange={(v) => void updateSettings({ launchAtLogin: v === "on" })}
                />
              </Row>
            ) : null}
            <Row label="Theme">
              <Segmented
                value={s.theme}
                options={[
                  { value: "system", label: "Auto" },
                  { value: "light", label: "Light" },
                  { value: "dark", label: "Dark" },
                ]}
                onChange={(theme) => void updateSettings({ theme: theme as ThemeMode })}
              />
            </Row>
            <Row label="Privacy mode">
              <Segmented
                value={s.privacyMode ? "on" : "off"}
                options={[
                  { value: "on", label: "On" },
                  { value: "off", label: "Off" },
                ]}
                onChange={(v) => void updateSettings({ privacyMode: v === "on" })}
              />
            </Row>
            <p className="-mt-1 text-[11px] leading-snug text-black/40 dark:text-white/40">
              Hides emails, SSH hosts, and logins in the desktop UI (handy for screenshots).
            </p>
            <Row label="Time">
              <Segmented
                value={s.clock.format}
                options={[
                  { value: "24h", label: "24h" },
                  { value: "12h", label: "12h" },
                ]}
                onChange={(format) =>
                  void updateSettings({ clock: { format: format as ClockFormat } })
                }
              />
            </Row>
            <Row label="Motion">
              <Segmented
                value={
                  s.motion.stiffness >= 420 ? "snappy" : s.motion.stiffness <= 280 ? "soft" : "balanced"
                }
                options={[
                  { value: "soft", label: "Soft" },
                  { value: "balanced", label: "Balanced" },
                  { value: "snappy", label: "Snappy" },
                ]}
                onChange={(feel) => {
                  const presets = {
                    soft: { stiffness: 260, damping: 28, mass: 1 },
                    balanced: { stiffness: 380, damping: 32, mass: 0.85 },
                    snappy: { stiffness: 480, damping: 34, mass: 0.7 },
                  } as const
                  void updateSettings({ motion: { type: "spring", ...presets[feel] } })
                }}
              />
            </Row>
          </Section>
          <Section title="Charts" nested>
            <Row label="Style">
              <Segmented
                value={s.charts.style}
                options={[
                  { value: "bar", label: "Bars" },
                  { value: "line", label: "Line" },
                ]}
                onChange={(style) =>
                  void updateSettings({ charts: { style: style as ChartStyle } })
                }
              />
            </Row>
          </Section>
          <Section
            title="Health"
            nested
            description="Stage colors for sleep bars and the 14-night trend."
          >
            <SleepStageColorsEditor />
          </Section>
        </SettingsTile>

        <SettingsTile col={6}>
          <Section title="Weather" description="Units, refresh interval, and location.">
            <Row label="Temperature">
              <Segmented
                value={s.temperatureUnit}
                options={[
                  { value: "celsius", label: "°C" },
                  { value: "fahrenheit", label: "°F" },
                ]}
                onChange={(temperatureUnit) => void updateSettings({ temperatureUnit })}
              />
            </Row>
            <Row label="Wind">
              <Segmented
                value={s.windSpeedUnit}
                options={[
                  { value: "kmh", label: "km/h" },
                  { value: "mph", label: "mph" },
                  { value: "ms", label: "m/s" },
                ]}
                onChange={(windSpeedUnit) => void updateSettings({ windSpeedUnit })}
              />
            </Row>
            <Row label="Refresh">
              <Segmented
                value={String(s.refreshIntervalMs)}
                options={[
                  { value: String(5 * 60 * 1000), label: "5m" },
                  { value: String(10 * 60 * 1000), label: "10m" },
                  { value: String(30 * 60 * 1000), label: "30m" },
                ]}
                onChange={(v) => void updateSettings({ refreshIntervalMs: Number(v) })}
              />
            </Row>
            <Row label="Location">
              <Segmented
                value={s.location.mode}
                options={[
                  { value: "auto", label: "Auto" },
                  { value: "manual", label: "Manual" },
                ]}
                onChange={(mode) => {
                  if (mode === "auto") {
                    void updateSettings({ location: { mode: "auto" } })
                  } else {
                    const { label, latitude, longitude, countryCode } = DEFAULT_WEATHER_LOCATION
                    setManualLabel(label)
                    setManualLat(String(latitude))
                    setManualLon(String(longitude))
                    setManualCountry(countryCode)
                    saveManual(label, String(latitude), String(longitude), countryCode)
                  }
                }}
              />
            </Row>
            <AnimatePresence initial={false}>
              {s.location.mode === "manual" ? (
                <motion.div
                  key="manual-location"
                  initial={{ opacity: 0, height: 0, y: -6 }}
                  animate={{ opacity: 1, height: "auto", y: 0 }}
                  exit={{ opacity: 0, height: 0, y: -6 }}
                  transition={notchUi}
                  className="overflow-hidden"
                >
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <Field
                      label="Label"
                      value={manualLabel}
                      onChange={setManualLabel}
                      onBlur={() => saveManual()}
                      className="col-span-2"
                    />
                    <Field
                      label="Lat"
                      value={manualLat}
                      onChange={setManualLat}
                      onBlur={() => saveManual()}
                    />
                    <Field
                      label="Lon"
                      value={manualLon}
                      onChange={setManualLon}
                      onBlur={() => saveManual()}
                    />
                    <Field
                      label="Country"
                      value={manualCountry}
                      onChange={(v) => setManualCountry(v.toUpperCase().slice(0, 2))}
                      onBlur={() => saveManual()}
                      className="col-span-2"
                    />
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </Section>
        </SettingsTile>

        <SettingsTile col={6}>
          <Section title="Google Calendar" description="Primary calendar via Google OAuth.">
            <p className="text-[12px] leading-snug text-black/45 dark:text-white/45">
              Uses the same OAuth client as life-app (<span className="font-medium">GOOGLE_CLIENT_ID</span>{" "}
              / <span className="font-medium">GOOGLE_CLIENT_SECRET</span> from{" "}
              <span className="font-medium">life-app/.env</span> when loaded). In Google Cloud →
              your OAuth client → <span className="font-medium">Authorized redirect URIs</span>, add{" "}
              <span className="font-medium text-black/70 dark:text-white/80">
                http://127.0.0.1:43112/callback
              </span>{" "}
              (keep life-app&apos;s <span className="font-medium">/api/google-calendar/callback</span>{" "}
              too). <span className="font-medium">127.0.0.1</span> and{" "}
              <span className="font-medium">localhost</span> are different to Google.
            </p>
            <Row label="Refresh">
              <Segmented
                value={String(s.calendar?.pollIntervalMs ?? 300_000)}
                options={[
                  { value: "120000", label: "2m" },
                  { value: "300000", label: "5m" },
                  { value: "600000", label: "10m" },
                ]}
                onChange={(v) =>
                  void updateSettings({
                    calendar: {
                      pollIntervalMs: Number(v),
                      hiddenCalendarIds: s.calendar?.hiddenCalendarIds ?? [],
                      calendarColors: s.calendar?.calendarColors ?? {},
                    },
                  })
                }
              />
            </Row>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <AnimatePresence mode="wait" initial={false}>
                {!calendarConfigured ? (
                  <motion.p
                    key="calendar-unconfigured"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={notchUiFast}
                    className="text-[12px] text-black/45 dark:text-white/45"
                  >
                    Add Google Calendar keys to <span className="font-medium">.env</span> and
                    restart.
                  </motion.p>
                ) : calendarConnected ? (
                  <motion.button
                    key="calendar-manage"
                    type="button"
                    onClick={() => setCalendarSettingsOpen(true)}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={notchUiFast}
                    className="rounded-full border border-black/10 bg-black/[0.03] px-3 py-1.5 text-[12px] font-semibold hover:bg-black/5 dark:border-white/15 dark:bg-white/[0.05] dark:hover:bg-white/10"
                  >
                    My calendars…
                  </motion.button>
                ) : (
                  <motion.button
                    key="calendar-connect"
                    type="button"
                    onClick={onConnectCalendar}
                    disabled={calendarConnecting}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={notchUiFast}
                    className="rounded-full bg-[#4285f4] px-3 py-1.5 text-[12px] font-semibold text-white disabled:opacity-50"
                  >
                    {calendarConnecting ? "Waiting…" : "Connect Google Calendar"}
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
            <CalendarSettingsDialog
              open={calendarSettingsOpen}
              snapshot={calendarSnapshot}
              onClose={() => setCalendarSettingsOpen(false)}
              onDisconnect={calendarConnected ? onDisconnectCalendar : undefined}
            />
          </Section>
          <Section title="Browser media" nested>
            <Row label="YouTube / web">
              <Segmented
                value={(s.media?.enabled ?? true) ? "on" : "off"}
                options={[
                  { value: "on", label: "On" },
                  { value: "off", label: "Off" },
                ]}
                onChange={(v) =>
                  void updateSettings({
                    media: { ...(s.media ?? { pollIntervalMs: 2000 }), enabled: v === "on" },
                  })
                }
              />
            </Row>
          </Section>
        </SettingsTile>

        <SettingsTile col={6}>
          <Section title="Live activities" description="Rotating alerts in the island.">
            <Row label="Alerts">
              <Segmented
                value={s.liveActivities.enabled ? "on" : "off"}
                options={[
                  { value: "on", label: "On" },
                  { value: "off", label: "Off" },
                ]}
                onChange={(v) =>
                  void updateSettings({
                    liveActivities: { ...s.liveActivities, enabled: v === "on" },
                  })
                }
              />
            </Row>
            <Row label="Rotate">
              <Segmented
                value={String(s.liveActivities.dwellMs)}
                options={[
                  { value: "6000", label: "6s" },
                  { value: "8000", label: "8s" },
                  { value: "12000", label: "12s" },
                ]}
                onChange={(v) =>
                  void updateSettings({
                    liveActivities: { ...s.liveActivities, dwellMs: Number(v) },
                  })
                }
              />
            </Row>
            <Row label="Rain soon">
              <Segmented
                value={s.liveActivities.weather.enabled ? "on" : "off"}
                options={[
                  { value: "on", label: "On" },
                  { value: "off", label: "Off" },
                ]}
                onChange={(v) =>
                  void updateSettings({
                    liveActivities: {
                      ...s.liveActivities,
                      weather: {
                        ...s.liveActivities.weather,
                        enabled: v === "on",
                      },
                    },
                  })
                }
              />
            </Row>
            <Row label="Cursor usage">
              <Segmented
                value={s.liveActivities.cursor.enabled ? "on" : "off"}
                options={[
                  { value: "on", label: "On" },
                  { value: "off", label: "Off" },
                ]}
                onChange={(v) =>
                  void updateSettings({
                    liveActivities: {
                      ...s.liveActivities,
                      cursor: { ...s.liveActivities.cursor, enabled: v === "on" },
                    },
                  })
                }
              />
            </Row>
          </Section>
        </SettingsTile>

        {!mobile ? (
          <>
        <SettingsGroupLabel title="Island" />

        <SettingsTile col={12}>
          <Section
            title="Rotation & faces"
            description="How fast the collapsed notch cycles, and which panels appear in the carousel."
          >
            <Row label="Rotate interval">
              <Segmented
                value={String(s.island.rotateIntervalMs)}
                options={[
                  { value: "3000", label: "3s" },
                  { value: "5000", label: "5s" },
                  { value: "8000", label: "8s" },
                ]}
                onChange={(v) =>
                  void updateSettings({
                    island: { ...s.island, rotateIntervalMs: Number(v) },
                  })
                }
              />
            </Row>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <IslandFaceRow
                label="Weather"
                on={s.island.faces.weather}
                onChange={(on) =>
                  void updateSettings({
                    island: { ...s.island, faces: { ...s.island.faces, weather: on } },
                  })
                }
              />
              <IslandFaceRow
                label="Battery"
                on={s.island.faces.battery}
                onChange={(on) =>
                  void updateSettings({
                    island: { ...s.island, faces: { ...s.island.faces, battery: on } },
                  })
                }
              />
              <IslandFaceRow
                label="Clock"
                on={s.island.faces.clock}
                onChange={(on) =>
                  void updateSettings({
                    island: { ...s.island, faces: { ...s.island.faces, clock: on } },
                  })
                }
              />
              <IslandFaceRow
                label="Air quality"
                on={s.island.faces.air ?? true}
                onChange={(on) =>
                  void updateSettings({
                    island: { ...s.island, faces: { ...s.island.faces, air: on } },
                  })
                }
              />
              <IslandFaceRow
                label="Calendar"
                on={s.island.faces.calendar ?? true}
                onChange={(on) =>
                  void updateSettings({
                    island: { ...s.island, faces: { ...s.island.faces, calendar: on } },
                  })
                }
              />
              <IslandFaceRow
                label="Markets"
                on={s.island.faces.markets}
                onChange={(on) =>
                  void updateSettings({
                    island: { ...s.island, faces: { ...s.island.faces, markets: on } },
                  })
                }
              />
              <IslandFaceRow
                label="GitHub"
                on={s.island.faces.github}
                onChange={(on) =>
                  void updateSettings({
                    island: { ...s.island, faces: { ...s.island.faces, github: on } },
                  })
                }
              />
              <IslandFaceRow
                label="Strava"
                on={s.island.faces.strava ?? true}
                onChange={(on) =>
                  void updateSettings({
                    island: { ...s.island, faces: { ...s.island.faces, strava: on } },
                  })
                }
              />
              <IslandFaceRow
                label="Mint server"
                on={s.island.faces.mint ?? true}
                onChange={(on) =>
                  void updateSettings({
                    island: { ...s.island, faces: { ...s.island.faces, mint: on } },
                  })
                }
              />
              <IslandFaceRow
                label="Raspberry Pi"
                on={s.island.faces.pi ?? true}
                onChange={(on) =>
                  void updateSettings({
                    island: { ...s.island, faces: { ...s.island.faces, pi: on } },
                  })
                }
              />
            </div>
          </Section>
        </SettingsTile>
          </>
        ) : null}

        <SettingsGroupLabel title="Account" />

        <SettingsTile col={12}>
          <Section
            title="Disaster recovery"
            description="Encrypted JSON backup of settings and OAuth tokens on this PC."
          >
            <SettingsBackupSection />
          </Section>
        </SettingsTile>

        <SettingsTile col={12}>
          <Section title="Connection health" description="Tokens, Postgres, and SSH at a glance.">
            <SettingsConnectionHealthSection />
          </Section>
        </SettingsTile>

        <SettingsTile col={6}>
          <Section title="Clerk">
            <p className="text-[12px] text-black/45 dark:text-white/45">
              Sign in to sync settings through Supabase with your Clerk session. Finish dashboard
              setup in <span className="font-medium">docs/clerk-supabase.md</span>.
            </p>
            <div className="mt-3">
              <ClerkAuthControls dark={dark} />
            </div>
          </Section>
        </SettingsTile>

        <SettingsGroupLabel title="Integrations" />

        <SettingsTile col={6}>
          <Section title="Spotify">
            <Row label="Lyrics">
              <Segmented
                value={(s.spotify.showLyrics ?? true) ? "on" : "off"}
                options={[
                  { value: "on", label: "On" },
                  { value: "off", label: "Off" },
                ]}
                onChange={(v) =>
                  void updateSettings({
                    spotify: { ...s.spotify, showLyrics: v === "on" },
                  })
                }
              />
            </Row>
            <Row label="Poll">
              <Segmented
                value={String(s.spotify.pollIntervalMs)}
                options={[
                  { value: "2000", label: "2s" },
                  { value: "4000", label: "4s" },
                  { value: "8000", label: "8s" },
                ]}
                onChange={(v) =>
                  void updateSettings({ spotify: { ...s.spotify, pollIntervalMs: Number(v) } })
                }
              />
            </Row>
            <div className="mt-1">
              <AnimatePresence mode="wait" initial={false}>
                {!spotifyConfigured ? (
                  <motion.p
                    key="spotify-unconfigured"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={notchUiFast}
                    className="text-[12px] text-black/45 dark:text-white/45"
                  >
                    Add Spotify keys to <span className="font-medium">.env</span> first.
                  </motion.p>
                ) : spotifyConnected ? (
                  <motion.button
                    key="spotify-disconnect"
                    type="button"
                    onClick={onDisconnectSpotify}
                    initial={{ opacity: 0, y: 4, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.96 }}
                    transition={notchUiFast}
                    whileTap={{ scale: 0.97 }}
                    className="rounded-full bg-black/5 px-4 py-2 text-[12px] font-semibold dark:bg-white/10"
                  >
                    Disconnect Spotify
                  </motion.button>
                ) : (
                  <motion.button
                    key="spotify-connect"
                    type="button"
                    onClick={onConnectSpotify}
                    initial={{ opacity: 0, y: 4, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.96 }}
                    transition={notchUiFast}
                    whileTap={{ scale: 0.97 }}
                    className="rounded-full bg-[#111] px-4 py-2 text-[12px] font-semibold text-white dark:bg-white dark:text-[#111]"
                  >
                    {connecting ? "Waiting…" : "Connect Spotify"}
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          </Section>
        </SettingsTile>

        <SettingsTile col={6}>
          <Section title="Strava">
            <p className="text-[12px] leading-snug text-black/45 dark:text-white/45">
              Use your Strava API app credentials in <span className="font-medium">.env</span>{" "}
              (<span className="font-medium">STRAVA_CLIENT_ID</span> /{" "}
              <span className="font-medium">STRAVA_CLIENT_SECRET</span>). Set callback to{" "}
              <span className="font-medium">http://127.0.0.1:43111/callback</span>.
            </p>
            <Row label="Refresh">
              <Segmented
                value={String(s.strava?.pollIntervalMs ?? 180_000)}
                options={[
                  { value: "120000", label: "2m" },
                  { value: "180000", label: "3m" },
                  { value: "300000", label: "5m" },
                ]}
                onChange={(v) =>
                  void updateSettings({
                    strava: { ...(s.strava ?? { pollIntervalMs: 180_000 }), pollIntervalMs: Number(v) },
                  })
                }
              />
            </Row>
            <div className="mt-1">
              <AnimatePresence mode="wait" initial={false}>
                {!stravaConfigured ? (
                  <motion.p
                    key="strava-unconfigured"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={notchUiFast}
                    className="text-[12px] text-black/45 dark:text-white/45"
                  >
                    Add Strava keys to <span className="font-medium">.env</span> and restart.
                  </motion.p>
                ) : stravaConnected ? (
                  <motion.button
                    key="strava-disconnect"
                    type="button"
                    onClick={onDisconnectStrava}
                    initial={{ opacity: 0, y: 4, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.96 }}
                    transition={notchUiFast}
                    whileTap={{ scale: 0.97 }}
                    className="rounded-full bg-black/5 px-4 py-2 text-[12px] font-semibold dark:bg-white/10"
                  >
                    Disconnect Strava
                  </motion.button>
                ) : (
                  <motion.button
                    key="strava-connect"
                    type="button"
                    onClick={onConnectStrava}
                    initial={{ opacity: 0, y: 4, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.96 }}
                    transition={notchUiFast}
                    whileTap={{ scale: 0.97 }}
                    className="rounded-full bg-[#fc4c02] px-4 py-2 text-[12px] font-semibold text-white"
                  >
                    {stravaConnecting ? "Waiting…" : "Connect Strava"}
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          </Section>
        </SettingsTile>

        <SettingsTile col={6}>
          <Section title="Markets">
            <WatchlistField
              value={s.markets.watchlist.map((w) => w.symbol).join(", ")}
              onSave={(raw) => {
                const items = parseWatchlist(raw)
                void updateSettings({ markets: { ...s.markets, watchlist: items } })
              }}
            />
            <Row label="Refresh">
              <Segmented
                value={String(s.markets.pollIntervalMs)}
                options={[
                  { value: "60000", label: "1m" },
                  { value: "90000", label: "1.5m" },
                  { value: "180000", label: "3m" },
                ]}
                onChange={(v) =>
                  void updateSettings({ markets: { ...s.markets, pollIntervalMs: Number(v) } })
                }
              />
            </Row>
          </Section>
        </SettingsTile>

        <SettingsTile col={6}>
          <Section title="GitHub">
            <p className="text-[12px] leading-snug text-black/45 dark:text-white/45">
              Set <span className="font-medium">GITHUB_TOKEN</span> in{" "}
              <span className="font-medium">.env</span> (classic PAT with{" "}
              <span className="font-medium">notifications</span> scope) and restart Notch.
            </p>
            <Row label="Refresh">
              <Segmented
                value={String(s.github.pollIntervalMs)}
                options={[
                  { value: "60000", label: "1m" },
                  { value: "120000", label: "2m" },
                  { value: "300000", label: "5m" },
                ]}
                onChange={(v) =>
                  void updateSettings({ github: { ...s.github, pollIntervalMs: Number(v) } })
                }
              />
            </Row>
            <p className="mt-3 text-[11px] leading-snug text-black/40 dark:text-white/40">
              Contribution graph colors: use the <span className="font-medium">⋯</span> menu on the
              heatmap legend.
            </p>
          </Section>
        </SettingsTile>

        <SettingsGroupLabel title="Servers" />

        <SettingsTile col={6}>
          <Section title="Mint server">
            <p className="text-[12px] leading-snug text-black/45 dark:text-white/45">
              Polls your home Linux box over SSH. Default host{" "}
              Use <span className="font-medium">mint-ts</span> (Tailscale); sync also tries{" "}
              <span className="font-medium">mint-home</span> / <span className="font-medium">mint-via-pi</span>.
              Tailscale must be connected on this PC.
            </p>
            <Row label="SSH host">
              <input
                type="text"
                value={s.mint?.sshHost ?? "mint"}
                onChange={(e) =>
                  void updateSettings({
                    mint: { ...(s.mint ?? { pollIntervalMs: 30_000, sshHost: "mint" }), sshHost: e.target.value },
                  })
                }
                className="w-full max-w-[140px] rounded-lg border border-black/10 bg-black/[0.03] px-2 py-1.5 text-[12px] dark:border-white/15 dark:bg-white/[0.06]"
              />
            </Row>
            <Row label="Refresh">
              <Segmented
                value={String(s.mint?.pollIntervalMs ?? 30_000)}
                options={[
                  { value: "15000", label: "15s" },
                  { value: "30000", label: "30s" },
                  { value: "60000", label: "1m" },
                ]}
                onChange={(v) =>
                  void updateSettings({
                    mint: { ...(s.mint ?? { pollIntervalMs: 30_000, sshHost: "mint" }), pollIntervalMs: Number(v) },
                  })
                }
              />
            </Row>
          </Section>
        </SettingsTile>

        <SettingsTile col={6}>
          <Section title="Wi‑Fi Sense">
            <p className="text-[12px] leading-snug text-black/45 dark:text-white/45">
              Live link metrics from the Mint agent (managed RSSI — not CSI). Leave URL empty to use Mint
              Tailscale IP on port 8765.
            </p>
            <Row label="Enabled">
              <Segmented
                value={(s.wifiSense?.enabled ?? true) ? "1" : "0"}
                options={[
                  { value: "1", label: "On" },
                  { value: "0", label: "Off" },
                ]}
                onChange={(v) =>
                  void updateSettings({
                    wifiSense: {
                      ...(s.wifiSense ?? {
                        enabled: true,
                        agentUrl: "",
                        port: 8765,
                        token: "",
                        statusPollMs: 15_000,
                      }),
                      enabled: v === "1",
                    },
                  })
                }
              />
            </Row>
            <Row label="Agent URL">
              <input
                type="text"
                placeholder="http://100.x.x.x:8765"
                value={s.wifiSense?.agentUrl ?? ""}
                onChange={(e) =>
                  void updateSettings({
                    wifiSense: {
                      ...(s.wifiSense ?? {
                        enabled: true,
                        agentUrl: "",
                        port: 8765,
                        token: "",
                        statusPollMs: 15_000,
                      }),
                      agentUrl: e.target.value,
                    },
                  })
                }
                className="w-full rounded-lg border border-black/10 bg-black/[0.03] px-2 py-1.5 text-[12px] dark:border-white/15 dark:bg-white/[0.06]"
              />
            </Row>
          </Section>
        </SettingsTile>

        <SettingsTile col={6}>
          <Section title="Raspberry Pi">
            <p className="text-[12px] leading-snug text-black/45 dark:text-white/45">
              TV Pi over SSH. Default <span className="font-medium">pi</span> uses Tailscale (falls back to{" "}
              <span className="font-medium">pi-home</span> on LAN).
            </p>
            <Row label="SSH host">
              <input
                type="text"
                value={s.pi?.sshHost ?? "pi"}
                onChange={(e) =>
                  void updateSettings({
                    pi: { ...(s.pi ?? { pollIntervalMs: 30_000, sshHost: "pi" }), sshHost: e.target.value },
                  })
                }
                className="w-full max-w-[140px] rounded-lg border border-black/10 bg-black/[0.03] px-2 py-1.5 text-[12px] dark:border-white/15 dark:bg-white/[0.06]"
              />
            </Row>
            <Row label="Refresh">
              <Segmented
                value={String(s.pi?.pollIntervalMs ?? 30_000)}
                options={[
                  { value: "15000", label: "15s" },
                  { value: "30000", label: "30s" },
                  { value: "60000", label: "1m" },
                ]}
                onChange={(v) =>
                  void updateSettings({
                    pi: { ...(s.pi ?? { pollIntervalMs: 30_000, sshHost: "pi" }), pollIntervalMs: Number(v) },
                  })
                }
              />
            </Row>
          </Section>
        </SettingsTile>

        {!mobile ? (
          <>
        <SettingsGroupLabel title="Personalization" />

        <SettingsTile col={12}>
          <Section title="Wallpaper">
        <p className="text-[12px] leading-snug text-black/45 dark:text-white/45">
          {year} week heatmap (Mon→Sun). Saves{" "}
          <span className="font-medium">{wallpaperFileName(year)}</span> to your folder below.
        </p>
        <div
          className={cn(
            "overflow-hidden rounded-2xl border border-black/10 dark:border-white/15",
            "grid gap-4 p-3 sm:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] sm:items-start",
          )}
        >
          <div className="min-w-0 overflow-hidden rounded-xl bg-black/5 dark:bg-white/5">
            <YearWallpaperPreview
              year={year}
              settings={wallpaper}
              className="aspect-video w-full"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-2.5">
            <Row label="Shape">
              <Segmented
                value={wallpaper.shape}
                options={[
                  { value: "square", label: "Square" },
                  { value: "circle", label: "Circle" },
                ]}
                onChange={(v) => patchWallpaper({ shape: v as YearWallpaperShape })}
              />
            </Row>
            <Row label="Cell">
              <Segmented
                value={String(wallpaper.cellSize)}
                options={[
                  { value: "10", label: "S" },
                  { value: "13", label: "M" },
                  { value: "16", label: "L" },
                ]}
                onChange={(v) => patchWallpaper({ cellSize: Number(v) })}
              />
            </Row>
            <Row label="Gap">
              <Segmented
                value={String(wallpaper.gap)}
                options={[
                  { value: "0", label: "0" },
                  { value: "4", label: "4" },
                  { value: "6", label: "6" },
                  { value: "8", label: "8" },
                ]}
                onChange={(v) => patchWallpaper({ gap: Number(v) })}
              />
            </Row>
            {wallpaper.shape === "square" ? (
              <Row label="Corners">
                <Segmented
                  value={String(wallpaper.cornerRadius)}
                  options={[
                    { value: "0", label: "0" },
                    { value: "2", label: "2" },
                    { value: "4", label: "4" },
                  ]}
                  onChange={(v) => patchWallpaper({ cornerRadius: Number(v) })}
                />
              </Row>
            ) : null}
            <div className="grid grid-cols-2 gap-2">
              <ColorField
                label="Background"
                value={wallpaper.backgroundColor}
                onChange={(v) => patchWallpaper({ backgroundColor: v })}
              />
              <ColorField
                label="Passed"
                value={wallpaper.passedColor}
                onChange={(v) => patchWallpaper({ passedColor: v })}
              />
              <ColorField
                label="Upcoming"
                value={wallpaper.futureColor}
                onChange={(v) => patchWallpaper({ futureColor: v })}
              />
              <ColorField
                label="Today"
                value={wallpaper.todayColor}
                onChange={(v) => patchWallpaper({ todayColor: v })}
              />
            </div>
          </div>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium">Save folder</span>
          <p className="text-[11px] leading-snug text-black/45 dark:text-white/45">
            {wallpaperOutputDirLabel(wallpaper.outputDir)}
            {!wallpaper.outputDir.trim() ? " (default)" : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            <motion.button
              type="button"
              disabled={!window.notch?.wallpaper?.pickOutputFolder}
              onClick={() => {
                void (async () => {
                  const pick = window.notch?.wallpaper?.pickOutputFolder
                  if (!pick) return
                  const result = await pick()
                  if (result.ok && result.path) {
                    patchWallpaper({ outputDir: result.path })
                  }
                })()
              }}
              whileTap={{ scale: 0.97 }}
              transition={notchUiFast}
              className="rounded-full bg-black/5 px-3 py-1.5 text-[11px] font-semibold dark:bg-white/10"
            >
              Choose folder…
            </motion.button>
            {wallpaper.outputDir.trim() ? (
              <button
                type="button"
                onClick={() => patchWallpaper({ outputDir: "" })}
                className="rounded-full px-3 py-1.5 text-[11px] font-medium text-black/45 underline-offset-2 hover:underline dark:text-white/45"
              >
                Use default
              </button>
            ) : null}
          </div>
        </label>
        <Row label="Daily update">
          <Segmented
            value={wallpaper.autoUpdateDaily ? "on" : "off"}
            options={[
              { value: "on", label: "On" },
              { value: "off", label: "Off" },
            ]}
            onChange={(v) => patchWallpaper({ autoUpdateDaily: v === "on" })}
          />
        </Row>
        <p className="text-[11px] leading-snug text-black/45 dark:text-white/45">
          When on, Notch regenerates the heatmap once per day (on launch, after sleep, and at
          midnight) so today&apos;s cell stays current.
          {wallpaper.lastAutoDate ? ` Last auto run: ${wallpaper.lastAutoDate}.` : ""}
        </p>
        <Row label="Apply">
          <Segmented
            value={wallpaper.applyAfterRegenerate ? "on" : "off"}
            options={[
              { value: "on", label: "On" },
              { value: "off", label: "Off" },
            ]}
            onChange={(v) => patchWallpaper({ applyAfterRegenerate: v === "on" })}
          />
        </Row>
        <Row label="Sync to Mint">
          <Segmented
            value={wallpaper.syncToMint !== false ? "on" : "off"}
            options={[
              { value: "on", label: "On" },
              { value: "off", label: "Off" },
            ]}
            onChange={(v) => patchWallpaper({ syncToMint: v === "on" })}
          />
        </Row>
        <p className="text-[11px] leading-snug text-black/45 dark:text-white/45">
          After each generate, copies the PNG to your Mint laptop over SSH (
          <span className="font-medium">~/Pictures/Notch</span>) and sets the Cinnamon wallpaper.
          Uses the same SSH host as the Mint server panel (Tailscale fallbacks included).
        </p>
        <div className="mt-1 flex flex-col gap-2">
          <motion.button
            type="button"
            disabled={wallpaperBusy || !window.notch?.wallpaper}
            onClick={() => {
              void (async () => {
                const bridge = window.notch?.wallpaper
                if (!bridge) {
                  setWallpaperNote("Run notch with npm run dev or npm start (not the browser tab).")
                  return
                }
                setWallpaperBusy(true)
                setWallpaperNote(null)
                try {
                  const result = await bridge.regenerate({
                    year,
                    apply: wallpaper.applyAfterRegenerate,
                    style: wallpaper,
                  })
                  if (!result.ok) {
                    setWallpaperNote(result.error ?? "Could not generate wallpaper")
                    return
                  }
                  let note = `${result.passed}/${result.total} days · ${result.path}`
                  if (result.applied) {
                    note += " · desktop updated"
                  } else if (wallpaper.applyAfterRegenerate && result.applyError) {
                    note += ` · apply failed: ${result.applyError}`
                  }
                  const mint = result.mintSync
                  if (mint?.synced) {
                    note += ` · Mint synced (${mint.host})`
                  } else if (wallpaper.syncToMint !== false && mint && !mint.skipped) {
                    note += ` · Mint sync failed: ${mint.error ?? "unknown"}`
                  }
                  setWallpaperNote(note)
                } catch (err) {
                  const raw = err instanceof Error ? err.message : "Could not generate wallpaper"
                  const msg = /no handler registered/i.test(raw)
                    ? "Restart notch (quit from tray, then npm run dev) so the main process reloads."
                    : raw
                  setWallpaperNote(msg)
                } finally {
                  setWallpaperBusy(false)
                }
              })()
            }}
            whileTap={{ scale: 0.97 }}
            transition={notchUiFast}
            className="w-fit rounded-full bg-[#111] px-4 py-2 text-[12px] font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-[#111]"
          >
            {wallpaperBusy ? "Generating…" : `Regenerate ${year} wallpaper`}
          </motion.button>
          <motion.button
            type="button"
            disabled={wallpaperBusy || !window.notch?.wallpaper?.syncMint}
            onClick={() => {
              void (async () => {
                const syncMint = window.notch?.wallpaper?.syncMint
                if (!syncMint) {
                  setWallpaperNote("Restart notch so wallpaper sync loads (quit from tray, then npm run dev).")
                  return
                }
                setWallpaperBusy(true)
                setWallpaperNote(null)
                try {
                  const result = await syncMint()
                  if (!result.ok) {
                    setWallpaperNote(result.error)
                    return
                  }
                  const mint = result.mintSync
                  if (mint?.synced) {
                    setWallpaperNote(`Mint synced (${mint.host}) · ${mint.remotePath ?? ""}`)
                    return
                  }
                  if (mint?.uploaded && mint.applied === false) {
                    setWallpaperNote(mint.error ?? "Uploaded but wallpaper did not apply on Mint.")
                    return
                  }
                  setWallpaperNote(
                    mint?.error ?? "Mint sync failed — check Tailscale and SSH.",
                  )
                } catch (err) {
                  const raw = err instanceof Error ? err.message : "Mint sync failed"
                  setWallpaperNote(
                    /no handler registered/i.test(raw)
                      ? "Restart notch (quit from tray, then npm run dev)."
                      : raw,
                  )
                } finally {
                  setWallpaperBusy(false)
                }
              })()
            }}
            whileTap={{ scale: 0.97 }}
            transition={notchUiFast}
            className="w-fit rounded-full border border-black/15 px-4 py-2 text-[12px] font-semibold disabled:opacity-50 dark:border-white/20"
          >
            {wallpaperBusy ? "Syncing…" : "Sync to Mint only"}
          </motion.button>
          {wallpaperNote ? (
            <p className="text-[11px] leading-snug text-black/45 dark:text-white/45">{wallpaperNote}</p>
          ) : null}
        </div>
          </Section>
        </SettingsTile>
          </>
        ) : null}
      </SettingsShell>

      <div className="mt-auto pt-4 pb-1">
        <button
          type="button"
          onClick={() => void resetSettings()}
          className="text-[12px] font-medium text-black/40 underline-offset-2 hover:underline dark:text-white/40"
        >
          Reset all knobs
        </button>
      </div>
    </div>
  )
}

function SettingsShell({ children }: { children: ReactNode }) {
  const desktop = usePanelLayout() === "desktop"
  if (!desktop) return <div className="flex flex-col">{children}</div>
  return <BentoGrid className="gap-4">{children}</BentoGrid>
}

function SettingsTile({ col = 12, children }: { col?: BentoCol; children: ReactNode }) {
  const desktop = usePanelLayout() === "desktop"
  if (!desktop) return <>{children}</>
  return (
    <BentoTile col={col} className={bentoPad()}>
      {children}
    </BentoTile>
  )
}

function SettingsGroupLabel({ title }: { title: string }) {
  const desktop = usePanelLayout() === "desktop"
  if (desktop) {
    return (
      <div className="col-span-12 pt-1">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-black/35 dark:text-white/35">
          {title}
        </p>
      </div>
    )
  }
  return (
    <p className="mb-1 mt-4 border-t border-black/6 pt-4 text-[10px] font-semibold uppercase tracking-[0.18em] text-black/35 first:mt-0 first:border-t-0 first:pt-0 dark:border-white/8">
      {title}
    </p>
  )
}

function Section({
  title,
  description,
  nested,
  children,
}: {
  title: string
  description?: string
  nested?: boolean
  children: ReactNode
}) {
  const desktop = usePanelLayout() === "desktop"
  return (
    <section
      className={cn(
        !desktop && "mb-5 border-b border-black/8 pb-5 last:mb-0 last:border-b-0 dark:border-white/10",
        nested && desktop && "mt-5 border-t border-black/6 pt-5 dark:border-white/8",
        nested && !desktop && "mt-4 border-t border-black/6 pt-4 dark:border-white/8",
      )}
    >
      <div className={cn("mb-3", nested && "mb-2")}>
        <p
          className={cn(
            "font-semibold uppercase tracking-[0.14em] text-black/40 dark:text-white/40",
            nested ? "text-[10px]" : "text-[11px]",
          )}
        >
          {title}
        </p>
        {description ? (
          <p className="mt-1 text-[12px] leading-snug text-black/45 dark:text-white/45">{description}</p>
        ) : null}
      </div>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  )
}

function IslandFaceRow({
  label,
  on,
  onChange,
}: {
  label: string
  on: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <Row label={label}>
      <Segmented
        value={on ? "on" : "off"}
        options={[
          { value: "on", label: "On" },
          { value: "off", label: "Off" },
        ]}
        onChange={(v) => onChange(v === "on")}
      />
    </Row>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="shrink-0 text-[13px] font-medium">{label}</span>
      {children}
    </div>
  )
}

function Segmented<T extends string>(props: {
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return <SegmentedControl {...props} variant="filled" />
}

function parseWatchlist(raw: string): MarketWatchItem[] {
  const parts = raw
    .split(/[,;\s]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
  const out: MarketWatchItem[] = []
  for (const symbol of parts) {
    const cryptoKey = symbol.replace(/-USD$/i, "")
    const coinId = CRYPTO_IDS[cryptoKey] ?? CRYPTO_IDS[symbol]
    if (coinId) {
      out.push({ id: coinId, symbol, type: "crypto" })
    } else {
      out.push({
        id: symbol.toLowerCase(),
        symbol,
        type: "stock",
      })
    }
  }
  return out
}

function WatchlistField({ value, onSave }: { value: string; onSave: (raw: string) => void }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => {
    setDraft(value)
  }, [value])
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[13px] font-medium">Watchlist</span>
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => onSave(draft)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.currentTarget.blur()
          }
        }}
        placeholder="BTC, ETH, AAPL"
        className="rounded-xl border border-black/10 bg-transparent px-3 py-2 text-[13px] outline-none focus:border-black/30 dark:border-white/15"
      />
      <span className="text-[11px] text-black/40 dark:text-white/40">
        Comma-separated tickers. Known crypto symbols use CoinGecko.
      </span>
    </label>
  )
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (hex: string) => void
}) {
  const normalized = /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#ffffff"
  return (
    <label className="flex items-center justify-between gap-2 rounded-xl border border-black/10 px-2 py-1.5 dark:border-white/15">
      <span className="text-[11px] font-medium">{label}</span>
      <input
        type="color"
        value={normalized}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 w-10 cursor-pointer rounded border-0 bg-transparent p-0"
        aria-label={`${label} color`}
      />
    </label>
  )
}

function Field({
  label,
  value,
  onChange,
  onBlur,
  className,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  onBlur?: () => void
  className?: string
}) {
  return (
    <label className={cn("flex flex-col gap-1", className)}>
      <span className="text-[10px] text-black/40 dark:text-white/40">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        className="rounded-xl border border-black/10 bg-transparent px-3 py-2 text-[13px] outline-none focus:border-black/30 dark:border-white/15 dark:focus:border-white/40"
      />
    </label>
  )
}
