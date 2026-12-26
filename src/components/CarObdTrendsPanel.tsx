import type { CarObdSnapshot } from "../lib/car-mock"
import session from "../data/mazda6-obd-session.json"
import { useClockFormat } from "../config/settings-store"
import { cn, formatClock, formatShortDate } from "../lib/utils"

type Props = {
  obd: CarObdSnapshot
}

export function CarObdTrendsPanel({ obd }: Props) {
  const clockFormat = useClockFormat()
  const timeline = obd.scanTimeline ?? []
  const snapshotTable = session.mode01Snapshot as { pid: string; name: string; value: string }[]

  if (timeline.length === 0 && snapshotTable.length === 0) return null

  return (
    <div className="space-y-4">
      {timeline.length > 0 ? (
        <section className={cn(cardShell, "overflow-hidden")}>
          <SectionHeader title="Session timeline" subtitle="OBD captures · 27 Nov 2026" />
          <div className="max-h-48 overflow-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="sticky top-0 bg-black/[0.03] dark:bg-white/[0.04]">
                <tr className="text-[10px] uppercase tracking-wide text-black/40 dark:text-white/40">
                  <th className="px-3 py-1.5 font-semibold">Time (UTC)</th>
                  <th className="px-3 py-1.5 font-semibold">Event</th>
                  <th className="px-3 py-1.5 font-semibold">Artifact</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {timeline.map((ev) => (
                  <tr key={`${ev.capturedAt}-${ev.artifact}`} className="border-t border-black/[0.04] dark:border-white/[0.06]">
                    <td className="px-3 py-1.5 text-black/60 dark:text-white/65">
                      {formatClock(ev.capturedAt, clockFormat)}
                    </td>
                    <td className="px-3 py-1.5 text-black/80 dark:text-white/85">{ev.kind}</td>
                    <td className="px-3 py-1.5 font-mono text-[10px] text-black/45 dark:text-white/45">{ev.artifact}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {snapshotTable.length > 0 ? (
        <section className={cn(cardShell, "overflow-hidden")}>
          <SectionHeader
            title="Mode 01 snapshot"
            subtitle={`Last scan · ${obd.lastScanAt ? formatShortDate(obd.lastScanAt) : "—"}`}
          />
          <table className="w-full text-left text-[11px]">
            <thead>
              <tr className="border-b border-black/[0.06] text-[10px] uppercase tracking-wide text-black/40 dark:border-white/8 dark:text-white/40">
                <th className="px-3 py-1.5 font-semibold">PID</th>
                <th className="px-3 py-1.5 font-semibold">Name</th>
                <th className="px-3 py-1.5 text-right font-semibold">Decoded</th>
              </tr>
            </thead>
            <tbody>
              {snapshotTable.map((row) => (
                <tr key={row.pid} className="border-t border-black/[0.04] dark:border-white/[0.06]">
                  <td className="px-3 py-1.5 font-mono text-[10px]">{row.pid}</td>
                  <td className="px-3 py-1.5">{row.name}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{row.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
    </div>
  )
}

const cardShell =
  "rounded-xl border border-black/[0.06] bg-black/[0.02] dark:border-white/8 dark:bg-white/[0.02]"

function SectionHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="border-b border-black/[0.06] px-3 py-2 dark:border-white/8">
      <p className="text-[12px] font-semibold">{title}</p>
      <p className="text-[10px] text-black/45 dark:text-white/45">{subtitle}</p>
    </div>
  )
}