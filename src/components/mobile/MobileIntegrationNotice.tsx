import { cn } from "../../lib/utils"
import { electronBridgeUnavailableMessage } from "../../lib/platform/electron-bridge"
import { isClerkSupabaseConfigured } from "../../lib/clerk-supabase"

type Props = {
  integration: string
  title?: string
  className?: string
  children?: import("react").ReactNode
}

export function MobileIntegrationNotice({ integration, title, className, children }: Props) {
  const supabase = isClerkSupabaseConfigured()
  return (
    <div
      className={cn(
        "rounded-xl border border-amber-500/25 bg-amber-500/[0.07] px-3.5 py-3 text-[12px] leading-relaxed text-amber-100/90",
        className,
      )}
    >
      <p className="font-semibold text-amber-50">{title ?? `${integration} on Android`}</p>
      <p className="mt-1.5 text-amber-100/80">
        {children ?? electronBridgeUnavailableMessage(integration)}
      </p>
      {supabase ? (
        <p className="mt-2 text-[11px] text-amber-100/65">
          Sign in with the same Clerk account as desktop. {integration} data syncs through Supabase
          while Notch runs on your PC. OAuth and SSH still connect on desktop.
        </p>
      ) : null}
    </div>
  )
}