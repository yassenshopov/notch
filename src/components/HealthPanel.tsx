import { Download, LoaderCircle, Palette, Plus } from "lucide-react"
import { useMemo, useState } from "react"
import { useSleep } from "../context/SleepContext"
import {
  buildSleepAnalytics,
  formatSleepDuration,
} from "../lib/sleep-analytics"
import { buildLastNightSleepInsights } from "../lib/sleep-insights"
import { buildSleepTrendWindow } from "../lib/sleep-calendar"
import {
  createSleepGoogleCalendarEvent,
  sleepGoogleCalendarErrorMessage,
} from "../lib/sleep-google-calendar"
import type { SleepSession } from "../lib/notch-sleep"
import { usePanelLayout } from "../lib/panel-layout"
import { cn } from "../lib/utils"
import { PanelPageHeader } from "./desktop/PanelPageHeader"
import { SleepStageBar } from "./health/SleepStageBar"
import { LastNightSleepCard } from "./health/LastNightSleepCard"
import { SleepTrendClockChart } from "./health/SleepTrendClockChart"
import { SleepStageColorsDialog } from "./health/SleepStageColorsDialog"
import { SleepExportDialog } from "./health/SleepExportDialog"
import { SleepMonthCalendar } from "./health/SleepMonthCalendar"
import { LogSleepDialog } from "./health/LogSleepDialog"
import { HealthBentoTile } from "./health/HealthBentoTile"

const bentoGrid =
  "grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-12 lg:auto-rows-min lg:items-start"

function StageColorsButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Sleep stage colors"
      title="Stage colors"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-xl p-2 text-[12px] font-semibold",
        "border border-black/[0.08] bg-black/[0.03] text-black/70",
        "dark:border-white/12 dark:bg-white/[0.06] dark:text-white/80",
      )}
    >
      <Palette className="size-4" strokeWidth={1.75} />
    </button>
  )
}

function ExportSleepButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Export sleep"
      title="Export sleep"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-xl p-2 text-[12px] font-semibold",
        "border border-black/[0.08] bg-black/[0.03] text-black/70",
        "dark:border-white/12 dark:bg-white/[0.06] dark:text-white/80",
      )}
    >
      <Download className="size-4" strokeWidth={1.75} />
    </button>
  )
}

function LogSleepButton({
  onClick,
  className,
}: {
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-semibold",
        "border border-black/[0.08] bg-black/[0.03] text-black/80",
        "dark:border-white/12 dark:bg-white/[0.06] dark:text-white/90",
        className,
      )}
    >
      <Plus className="size-3.5" strokeWidth={2} />
      Log sleep
    </button>
  )
}

export function HealthPanel() {
  const layout = usePanelLayout()
  const desktop = layout === "desktop"
  const {
    configured,
    sessions,
    loading,
    error,
    ready,
    createSession,
    updateSession,
  } = useSleep()
  const [logOpen, setLogOpen] = useState(false)
  const [logPresetWakeDate, setLogPresetWakeDate] = useState<string | null>(null)
  const [editSession, setEditSession] = useState<SleepSession | null>(null)
  const [colorsOpen, setColorsOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [gcalNotice, setGcalNotice] = useState<string | null>(null)
  const analytics = useMemo(() => buildSleepAnalytics(sessions), [sessions])

  const trendWindow = useMemo(() => buildSleepTrendWindow(sessions, { days: 14 }), [sessions])
  const lastNightInsights = useMemo(() => {
    if (!analytics.lastNight) return []
    return buildLastNightSleepInsights({
      night: analytics.lastNight,
      avgStages: analytics.avgStages,
      trend: analytics.trend,
    })
  }, [analytics.lastNight, analytics.avgStages, analytics.trend])

  const openLogForm = (wakeDate?: string) => {
    setEditSession(null)
    setLogPresetWakeDate(wakeDate ?? null)
    setLogOpen(true)
  }

  const openEditForm = (session: SleepSession) => {
    setEditSession(session)
    setLogPresetWakeDate(null)
    setLogOpen(true)
  }

  const closeLogForm = () => {
    setLogOpen(false)
    setLogPresetWakeDate(null)
    setEditSession(null)
  }

  return (
    <div
      className={cn(
        "flex min-h-0 flex-col",
        desktop
          ? "flex h-[calc(100dvh-7rem)] max-h-[calc(100dvh-7rem)] w-full min-w-0 flex-col overflow-hidden"
          : "h-full pr-1 notch-scroll",
      )}
      onClick={(e) => e.stopPropagation()}
    >
      {desktop ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-black/8 px-4 py-3 dark:border-white/10">
          <h1 className="text-lg font-semibold tracking-tight">Health</h1>
          <p className="w-full text-[12px] text-black/45 dark:text-white/45 sm:mr-auto sm:w-auto sm:pl-1">
            Sleep &amp; recovery
          </p>
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:ml-0">
            <ExportSleepButton onClick={() => setExportOpen(true)} />
            <StageColorsButton onClick={() => setColorsOpen(true)} />
            <LogSleepButton onClick={() => openLogForm()} />
          </div>
        </div>
      ) : (
        <PanelPageHeader className="mb-4 pr-10">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold tracking-tight">Health</p>
              <p className="mt-1 text-[12px] text-black/45 dark:text-white/45">
                Sleep windows and stage breakdown, synced to your database.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <ExportSleepButton onClick={() => setExportOpen(true)} />
              <StageColorsButton onClick={() => setColorsOpen(true)} />
              <LogSleepButton onClick={() => openLogForm()} />
            </div>
          </div>
        </PanelPageHeader>
      )}

      <SleepStageColorsDialog open={colorsOpen} onClose={() => setColorsOpen(false)} />
      <SleepExportDialog
        open={exportOpen}
        sessions={sessions}
        onClose={() => setExportOpen(false)}
      />
      <LogSleepDialog
        open={logOpen}
        onClose={closeLogForm}
        presetWakeDate={logPresetWakeDate}
        editSession={editSession}
        onSave={async (input, options) => {
          setGcalNotice(null)
          const saved = editSession
            ? await updateSession(editSession.id, input)
            : await createSession(input)
          if (saved.error) return { error: saved.error }
          if (options.syncGoogleCalendar) {
            const gcal = await createSleepGoogleCalendarEvent(input)
            if (!gcal.ok) {
              const verb = editSession ? "Sleep updated." : "Sleep saved."
              setGcalNotice(`${verb} ${sleepGoogleCalendarErrorMessage(gcal.error)}`)
              return { gcalError: sleepGoogleCalendarErrorMessage(gcal.error) }
            }
          }
          return {}
        }}
      />

      <div
        className={cn(
          "min-h-0 flex-1",
          desktop ? "notch-scroll overflow-y-auto px-4 py-4 lg:px-6 lg:py-5" : "",
        )}
      >
        {!configured ? (
          <HealthBentoTile className="text-[12px] text-black/55 dark:text-white/55">
            Add Clerk + Supabase env vars and apply{" "}
            <span className="font-mono text-[11px]">docs/supabase-health.sql</span> to store sleep
            sessions.
          </HealthBentoTile>
        ) : null}

        {error ? (
          <p className="mb-3 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11px] text-red-700 dark:text-red-300">
            {error}
          </p>
        ) : null}

        {gcalNotice ? (
          <p className="mb-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-950 dark:text-amber-100">
            {gcalNotice}
          </p>
        ) : null}

        <div className={bentoGrid}>
          <section className="flex flex-col gap-3 lg:col-span-5">
            {loading && !ready ? (
              <HealthBentoTile className="flex items-center gap-2 text-[12px] text-black/45 dark:text-white/45">
                <LoaderCircle className="size-4 animate-spin" />
                Loading sleep data…
              </HealthBentoTile>
            ) : analytics.lastNight ? (
              <LastNightSleepCard night={analytics.lastNight} insights={lastNightInsights} />
            ) : (
              <HealthBentoTile className="space-y-3">
                <p className="text-[12px] text-black/45 dark:text-white/45">
                  No sleep logged yet — add your first night.
                </p>
                <LogSleepButton
                  onClick={() => openLogForm()}
                  className="bg-indigo-600 text-white border-indigo-600 dark:bg-indigo-500 dark:border-indigo-500 dark:text-white"
                />
              </HealthBentoTile>
            )}

            {analytics.avgDurationMs != null && analytics.avgStages ? (
              <HealthBentoTile>
                <p className="text-[12px] font-semibold">14-night average</p>
                <SleepTrendClockChart slots={trendWindow} compact className="mt-3" />
                <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
                  <AvgStatRow
                    label="Avg sleep"
                    value={formatSleepDuration(analytics.avgDurationMs)}
                  />
                  <AvgStatRow label="Avg deep" value={`${analytics.avgStages.deep.toFixed(0)}%`} />
                  <AvgStatRow label="Avg REM" value={`${analytics.avgStages.rem.toFixed(0)}%`} />
                  <AvgStatRow
                    label="Avg core"
                    value={`${analytics.avgStages.light.toFixed(0)}%`}
                  />
                </div>
                <p className="mt-4 text-[9px] font-semibold uppercase tracking-wide text-black/35 dark:text-white/35">
                  Avg stage mix
                </p>
                <SleepStageBar
                  stages={analytics.avgStages}
                  className="mt-2"
                  heightClass="h-3"
                />
              </HealthBentoTile>
            ) : analytics.sessionCount > 0 && analytics.lastNight ? (
              <HealthBentoTile className="text-[12px] text-black/45 dark:text-white/45">
                Log a few more nights to see rolling averages here.
              </HealthBentoTile>
            ) : null}
          </section>

          {configured ? (
            <HealthBentoTile className="lg:col-span-7">
              <p className="text-[12px] font-semibold">Sleep calendar</p>
              <p className="text-[10px] text-black/40 dark:text-white/40">
                Donuts on logged wake days · hover an empty day and tap + to log.
              </p>
              <SleepMonthCalendar
                sessions={sessions}
                className="mt-4"
                compact={!desktop}
                onAddSleep={(day) => openLogForm(day)}
                onEditSleep={openEditForm}
              />
            </HealthBentoTile>
          ) : null}

        </div>
      </div>
    </div>
  )
}

function AvgStatRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[9px] font-semibold uppercase tracking-wide text-black/40 dark:text-white/40">
        {label}
      </p>
      <p className="mt-0.5 text-[17px] font-semibold tabular-nums leading-none tracking-tight text-black/90 dark:text-white/95">
        {value}
      </p>
    </div>
  )
}