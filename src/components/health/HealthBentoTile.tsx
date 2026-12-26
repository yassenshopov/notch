import type { ReactNode } from "react"
import { cn } from "../../lib/utils"

const tileClass =
  "rounded-2xl border border-black/[0.07] bg-black/[0.02] dark:border-white/10 dark:bg-white/[0.03]"

export function HealthBentoTile({
  children,
  className,
  padding = true,
}: {
  children: ReactNode
  className?: string
  padding?: boolean
}) {
  return (
    <div className={cn(tileClass, padding && "p-4", "min-h-0", className)}>{children}</div>
  )
}

export function HealthBentoStat({ label, value }: { label: string; value: string }) {
  return (
    <HealthBentoTile className="flex flex-col justify-center p-3.5">
      <p className="text-[9px] font-semibold uppercase tracking-wide text-black/40 dark:text-white/40">
        {label}
      </p>
      <p className="mt-1 text-[18px] font-semibold tabular-nums leading-none tracking-tight">
        {value}
      </p>
    </HealthBentoTile>
  )
}