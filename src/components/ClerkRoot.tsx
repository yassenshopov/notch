import { ClerkProvider as ElectronClerkProvider } from "@clerk/electron/react"
import { useEffect, type ReactNode } from "react"
import { useAuth, ClerkProvider as WebClerkProvider } from "../lib/clerk-ui"
import { isElectronNotch } from "../lib/platform/runtime"

type Props = {
  publishableKey: string
  children: ReactNode
}

function ClerkElectronDiagnostics() {
  const { isLoaded } = useAuth()

  useEffect(() => {
    if (!isElectronNotch()) return
    const timer = window.setTimeout(() => {
      if (!isLoaded) {
        console.error(
          "[notch] Clerk auth stuck loading. In Clerk Dashboard → API keys, add allowed origin notch://app (and http://127.0.0.1:5173 for dev). See docs/clerk-supabase.md.",
        )
      }
    }, 12_000)
    return () => window.clearTimeout(timer)
  }, [isLoaded])

  return null
}

const ELECTRON_REDIRECT_PROTOCOLS = ["notch:", "http:", "https:"]

export function ClerkRoot({ publishableKey, children }: Props) {
  if (isElectronNotch()) {
    return (
      <ElectronClerkProvider
        publishableKey={publishableKey}
        afterSignOutUrl="/"
        allowedRedirectProtocols={ELECTRON_REDIRECT_PROTOCOLS}
      >
        <ClerkElectronDiagnostics />
        {children}
      </ElectronClerkProvider>
    )
  }

  return (
    <WebClerkProvider publishableKey={publishableKey} afterSignOutUrl="/">
      {children}
    </WebClerkProvider>
  )
}