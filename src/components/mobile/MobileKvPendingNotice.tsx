import { cn } from "../../lib/utils"

type Props = {
  integration: string
  className?: string
}

/** Shown when mobile is signed in but desktop has not mirrored KV yet. */
export function MobileKvPendingNotice({ integration, className }: Props) {
  return (
    <div
      className={cn(
        "rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-3 text-left text-[12px] leading-relaxed text-white/75",
        className,
      )}
    >
      <p className="font-semibold text-white/90">Waiting for desktop sync</p>
      <p className="mt-1.5 text-white/55">
        No {integration} snapshot in Supabase yet. Open Notch on your PC while signed in with the
        same account, let it refresh {integration}, then pull down here to reload.
      </p>
    </div>
  )
}