import { Check, Circle, Cloud, Loader2, Radio } from "lucide-react"
import type { DriveCloudOutcome } from "../../lib/car-drive-finish"
import type { CarTrip } from "../../lib/car-mock"
import type { DriveJourneyState } from "../../hooks/useCarDriveJourney"
import { cn } from "../../lib/utils"
import { CarDriveLivePanel } from "../CarDriveLivePanel"
import { ClerkAuthControls } from "../ClerkAuthControls"

type Props = {
  state: DriveJourneyState
  needsAccount: boolean
  onStart: () => void
  onEnd: () => void
  onDismissDone: () => void
  onConnectAdapter?: () => void
}

const STEPS = [
  { id: "account", label: "Account" },
  { id: "drive", label: "Drive" },
  { id: "cloud", label: "Database" },
] as const

function stepIndex(step: DriveJourneyState["step"], needsAccount: boolean): number {
  if (needsAccount) {
    if (step === "account") return 0
    if (step === "ready" || step === "connecting" || step === "recording") return 1
    return 2
  }
  if (step === "ready" || step === "connecting" || step === "recording") return 0
  return 1
}

function cloudLabel(cloud: DriveCloudOutcome | null): { title: string; detail: string; ok: boolean } {
  if (!cloud) return { title: "Waiting…", detail: "", ok: false }
  switch (cloud.status) {
    case "synced":
      return {
        title: cloud.verifiedInDb ? "Confirmed in database" : "Uploaded to Supabase",
        detail: cloud.verifiedInDb
          ? "We read your trip back from car_vehicle_trips."
          : "Upload finished; confirmation will appear on next refresh.",
        ok: true,
      }
    case "queued":
      return {
        title: "Saved on phone — upload queued",
        detail: `${cloud.error} Background sync will retry automatically.`,
        ok: true,
      }
    case "skipped":
      return cloud.reason === "signed_out"
        ? {
            title: "Saved on phone only",
            detail: "Sign in to sync this trip to the database.",
            ok: false,
          }
        : {
            title: "Saved on phone",
            detail: "Supabase is not configured in this build.",
            ok: true,
          }
    case "failed":
      return {
        title: "Saved on phone — upload delayed",
        detail: `${cloud.error} We’ll keep retrying in the background.`,
        ok: false,
      }
    default:
      return { title: "", detail: "", ok: false }
  }
}

export function CarDriveJourneyCard({
  state,
  needsAccount,
  onStart,
  onEnd,
  onDismissDone,
  onConnectAdapter,
}: Props) {
  const activeStep = stepIndex(state.step, needsAccount)

  return (
    <section className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/40">New journey</p>

      <ol className="mt-3 flex gap-2">
        {(needsAccount ? STEPS : STEPS.slice(1)).map((s, i) => {
          const done = activeStep > i
          const current = activeStep === i
          return (
            <li key={s.id} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <span
                className={cn(
                  "flex size-7 items-center justify-center rounded-full border text-[11px] font-semibold",
                  done && "border-emerald-500/50 bg-emerald-500/20 text-emerald-100",
                  current && !done && "border-white/30 bg-white/10 text-white",
                  !done && !current && "border-white/10 text-white/35",
                )}
              >
                {done ? <Check className="size-3.5" strokeWidth={2.5} /> : i + 1}
              </span>
              <span className="text-[9px] font-medium uppercase tracking-wide text-white/45">{s.label}</span>
            </li>
          )
        })}
      </ol>

      {state.step === "account" ? (
        <div className="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/[0.06] px-3 py-3">
          <p className="text-[13px] font-medium text-amber-50">Step 1 · Sign in</p>
          <p className="mt-1 text-[12px] leading-relaxed text-amber-100/75">
            Use the same account as desktop Notch. Trips upload automatically when a journey ends — no manual sync.
          </p>
          <div className="mt-3">
            <ClerkAuthControls dark />
          </div>
        </div>
      ) : null}

      {state.step === "ready" || state.step === "connecting" ? (
        <div className="mt-4 space-y-3">
          <p className="text-[12px] leading-relaxed text-white/55">
            {state.step === "connecting"
              ? "Connecting OBD adapter, GPS, and starting the log…"
              : "Step 2 · Pair Android-Vlink in system Bluetooth once, then start. We keep the screen on and log in the background."}
          </p>
          {state.adapterName ? (
            <p className="text-[11px] text-white/45">
              <Radio className="mr-1 inline size-3.5 opacity-70" />
              Last adapter · {state.adapterName}
            </p>
          ) : null}
          <button
            type="button"
            className={primaryBtn}
            disabled={state.step === "connecting"}
            onClick={() => void onStart()}
          >
            {state.step === "connecting" ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Starting…
              </>
            ) : (
              "Start journey"
            )}
          </button>
          {onConnectAdapter ? (
            <button type="button" className={ghostBtn} onClick={() => void onConnectAdapter()}>
              Test adapter connection only
            </button>
          ) : null}
        </div>
      ) : null}

      {state.step === "recording" ? (
        <div className="mt-4 space-y-3">
          <CarDriveLivePanel />
          <p className="text-[11px] text-white/45">
            Notification shows “End drive” if you switch apps. Finishing uploads automatically.
          </p>
          <button type="button" className={primaryBtn} onClick={() => void onEnd()}>
            End journey
          </button>
        </div>
      ) : null}

      {state.step === "finishing" ? (
        <div className="mt-4 flex items-center gap-3 rounded-lg border border-white/10 bg-black/20 px-3 py-3">
          <Loader2 className="size-5 shrink-0 animate-spin text-white/70" />
          <div>
            <p className="text-[13px] font-medium text-white/90">
              {state.finishPhase === "saving" ? "Saving trip on phone…" : "Uploading to database…"}
            </p>
            <p className="text-[11px] text-white/45">Stay on Wi‑Fi or mobile data if you can.</p>
          </div>
        </div>
      ) : null}

      {state.step === "done" && state.lastTrip ? (
        <DonePanel trip={state.lastTrip} cloud={state.cloud} onDismiss={onDismissDone} />
      ) : null}

      {state.error ? (
        <p className="mt-3 text-[11px] leading-relaxed text-amber-200/90">{state.error}</p>
      ) : null}
    </section>
  )
}

function DonePanel({
  trip,
  cloud,
  onDismiss,
}: {
  trip: CarTrip
  cloud: DriveCloudOutcome | null
  onDismiss: () => void
}) {
  const c = cloudLabel(cloud)
  return (
    <div className="mt-4 space-y-3 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.07] px-3 py-3">
      <div className="flex items-start gap-2.5">
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-full",
            c.ok ? "bg-emerald-500/25 text-emerald-100" : "bg-amber-500/20 text-amber-100",
          )}
        >
          {c.ok ? <Check className="size-5" strokeWidth={2.5} /> : <Circle className="size-4" />}
        </span>
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-white">{c.title}</p>
          <p className="mt-0.5 text-[11px] text-white/50">{c.detail}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 text-[11px] text-white/55">
        <p>
          <span className="text-white/35">Distance</span>
          <br />
          <span className="font-semibold tabular-nums text-white/85">
            {trip.distanceKm.toFixed(1)} km
          </span>
        </p>
        <p>
          <span className="text-white/35">Duration</span>
          <br />
          <span className="font-semibold tabular-nums text-white/85">{trip.durationMin} min</span>
        </p>
      </div>
      <p className="flex items-center gap-1.5 text-[10px] text-white/40">
        <Cloud className="size-3" />
        Trip id · <span className="font-mono text-white/55">{trip.id}</span>
      </p>
      <button type="button" className={primaryBtn} onClick={onDismiss}>
        Start another journey
      </button>
    </div>
  )
}

const primaryBtn =
  "flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-[13px] font-semibold text-[#111] disabled:opacity-45"

const ghostBtn =
  "w-full rounded-lg border border-white/10 px-3 py-2 text-[11px] font-medium text-white/55"