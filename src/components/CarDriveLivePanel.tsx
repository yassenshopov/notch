import { Gauge, MapPin, Radio } from "lucide-react"
import { useDriveLive } from "../hooks/useDriveLive"
import { cn } from "../lib/utils"

type Props = {
  className?: string
}

function formatCoord(v: number | undefined) {
  if (v == null || !Number.isFinite(v)) return "—"
  return v.toFixed(5)
}

function formatElapsed(sec: number) {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return m > 0 ? `${m}:${String(s).padStart(2, "0")}` : `${s}s`
}

export function CarDriveLivePanel({ className }: Props) {
  const { active, latest, sampleCount, elapsedSec, phase } = useDriveLive()

  const fmt = (v: number | null | undefined, digits = 0) =>
    v == null || !Number.isFinite(v) ? "—" : digits ? v.toFixed(digits) : `${Math.round(v)}`

  if (!active) return null

  const hasGps = latest?.lat != null && latest?.lng != null

  return (
    <section
      className={cn(
        "rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3 dark:border-emerald-400/20 dark:bg-emerald-500/[0.08]",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-40" />
            <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
          </span>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-800/80 dark:text-emerald-200/90">
            Recording drive{phase ? ` · ${phase.replace(/_/g, " ")}` : ""}
          </p>
        </div>
        <p className="text-[11px] tabular-nums text-black/45 dark:text-white/45">
          {formatElapsed(elapsedSec)} · {sampleCount} samples
        </p>
      </div>

      {latest ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <LiveStat label="Speed" value={fmt(latest.speed_kmh)} unit="km/h" />
          <LiveStat label="RPM" value={fmt(latest.rpm)} unit="" />
          <LiveStat label="Coolant" value={fmt(latest.coolant_c)} unit="°C" />
          <LiveStat label="Load" value={fmt(latest.load_pct, 1)} unit="%" />
          <LiveStat label="STFT" value={fmt(latest.stft_pct, 1)} unit="%" />
          <LiveStat label="Voltage" value={fmt(latest.voltage_v, 2)} unit="V" />
          <LiveStat
            label="Throttle"
            value={latest.throttle_pct != null ? latest.throttle_pct.toFixed(1) : "—"}
            unit={latest.throttle_pct != null ? "%" : ""}
          />
          <LiveStat label="t (log)" value={latest.t_s.toFixed(1)} unit="s" />
        </div>
      ) : (
        <p className="mt-3 text-[12px] text-black/45 dark:text-white/45">Waiting for first OBD sample…</p>
      )}

      <div className="mt-3 rounded-lg border border-black/[0.06] bg-black/[0.03] px-2.5 py-2 dark:border-white/10 dark:bg-white/[0.04]">
        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-black/40 dark:text-white/40">
          <MapPin className="size-3.5" strokeWidth={2} />
          GPS
        </div>
        {hasGps ? (
          <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] tabular-nums">
            <dt className="text-black/45 dark:text-white/45">Latitude</dt>
            <dd className="text-right font-medium">{formatCoord(latest?.lat)}</dd>
            <dt className="text-black/45 dark:text-white/45">Longitude</dt>
            <dd className="text-right font-medium">{formatCoord(latest?.lng)}</dd>
            {latest?.accuracy_m != null ? (
              <>
                <dt className="text-black/45 dark:text-white/45">Accuracy</dt>
                <dd className="text-right font-medium">±{Math.round(latest.accuracy_m)} m</dd>
              </>
            ) : null}
          </dl>
        ) : (
          <p className="mt-1.5 text-[11px] text-black/45 dark:text-white/45">Acquiring GPS fix…</p>
        )}
      </div>

      <p className="mt-2 flex items-start gap-1.5 text-[10px] leading-relaxed text-black/40 dark:text-white/40">
        <Radio className="mt-0.5 size-3 shrink-0" strokeWidth={2} />
        Adaptive PID polling (fast/medium/slow tiers). Missing readings show as —, never as zero.
      </p>
    </section>
  )
}

function LiveStat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="rounded-lg bg-black/[0.04] px-2.5 py-2 dark:bg-white/[0.06]">
      <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-black/40 dark:text-white/40">
        {label === "Speed" ? <Gauge className="size-3" strokeWidth={2} /> : null}
        {label}
      </p>
      <p className="text-[15px] font-semibold tabular-nums">
        {value}
        {unit ? <span className="ml-0.5 text-[11px] font-normal text-black/45 dark:text-white/45">{unit}</span> : null}
      </p>
    </div>
  )
}
