import { SignIn, SignUp, useAuth } from "../lib/clerk-ui"
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { isClerkConfigured } from "../lib/clerk-config"
import { cn } from "../lib/utils"

type ClerkMobileAuthView = "sign-in" | "sign-up"

type ClerkMobileAuthContextValue = {
  openSignIn: () => void
  openSignUp: () => void
}

const ClerkMobileAuthContext = createContext<ClerkMobileAuthContextValue | null>(null)

export function useClerkMobileAuth(): ClerkMobileAuthContextValue | null {
  return useContext(ClerkMobileAuthContext)
}

function authRedirectUrl() {
  if (typeof window === "undefined") return "/"
  return window.location.href.split("#")[0] + (window.location.hash || "#/mobile/overview")
}

function ClerkMobileAuthOverlay({
  view,
  onClose,
}: {
  view: ClerkMobileAuthView
  onClose: () => void
}) {
  const redirect = authRedirectUrl()

  return (
    <div className="fixed inset-0 z-[200] flex flex-col bg-[#0a0a0a] text-white">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <p className="text-[14px] font-semibold">{view === "sign-in" ? "Sign in" : "Create account"}</p>
        <button
          type="button"
          className="rounded-lg border border-white/15 px-3 py-1.5 text-[12px] font-medium text-white/80"
          onClick={onClose}
        >
          Close
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto flex max-w-md justify-center">
          {view === "sign-in" ? (
            <SignIn
              routing="hash"
              forceRedirectUrl={redirect}
              fallbackRedirectUrl={redirect}
              signUpUrl="#sign-up"
            />
          ) : (
            <SignUp
              routing="hash"
              forceRedirectUrl={redirect}
              fallbackRedirectUrl={redirect}
              signInUrl="#sign-in"
            />
          )}
        </div>
      </div>
    </div>
  )
}

export function ClerkMobileAuthProvider({ children }: { children: ReactNode }) {
  const { isSignedIn, isLoaded } = useAuth()
  const [view, setView] = useState<ClerkMobileAuthView | null>(null)

  const openSignIn = useCallback(() => setView("sign-in"), [])
  const openSignUp = useCallback(() => setView("sign-up"), [])

  useEffect(() => {
    if (isLoaded && isSignedIn) setView(null)
  }, [isLoaded, isSignedIn])

  const value = useMemo(() => ({ openSignIn, openSignUp }), [openSignIn, openSignUp])

  return (
    <ClerkMobileAuthContext.Provider value={value}>
      {children}
      {view && isClerkConfigured() ? (
        <ClerkMobileAuthOverlay view={view} onClose={() => setView(null)} />
      ) : null}
    </ClerkMobileAuthContext.Provider>
  )
}

export function ClerkConfigBanner({ className }: { className?: string }) {
  if (isClerkConfigured()) return null
  return (
    <p className={cn("text-[11px] leading-relaxed text-amber-200/90", className)}>
      Clerk is not in this build — set <span className="font-mono">VITE_CLERK_PUBLISHABLE_KEY</span> in{" "}
      <span className="font-mono">.env</span>, then <span className="font-mono">npm run build:android</span>.
    </p>
  )
}