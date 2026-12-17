import { Show, SignInButton, SignUpButton, UserButton, useAuth } from "../lib/clerk-ui"
import { ClerkConfigBanner, useClerkMobileAuth } from "../context/ClerkMobileAuthContext"
import { isClerkConfigured } from "../lib/clerk-config"
import { isMobileNotch } from "../lib/platform/runtime"
import { cn } from "../lib/utils"

type Props = {
  dark?: boolean
  compact?: boolean
  className?: string
}

const btnClass = (dark: boolean, secondary?: boolean) =>
  cn(
    "rounded-xl px-3 py-2 text-[12px] font-medium transition-colors",
    secondary
      ? dark
        ? "text-white/55 hover:bg-white/8 hover:text-white/85"
        : "text-black/55 hover:bg-black/6 hover:text-black/85"
      : dark
        ? "bg-white text-black hover:bg-white/90"
        : "bg-black text-white hover:bg-black/90",
  )

export function ClerkAuthControls(props: Props) {
  if (!isClerkConfigured()) {
    return (
      <div className={props.className}>
        <ClerkConfigBanner className={props.dark ? "text-amber-100/90" : undefined} />
      </div>
    )
  }
  return <ClerkAuthControlsLoaded {...props} />
}

function ClerkAuthControlsLoaded({ dark = false, compact = false, className }: Props) {
  const { isLoaded } = useAuth()
  const mobileAuth = useClerkMobileAuth()
  const useMobileSheet = isMobileNotch() && mobileAuth != null

  if (!isLoaded) {
    return (
      <div className={cn("flex items-center gap-2", className)}>
        <button type="button" disabled className={cn(btnClass(dark), "opacity-50")}>
          Auth…
        </button>
      </div>
    )
  }

  if (useMobileSheet) {
    return (
      <div className={cn("flex flex-wrap items-center gap-2", className)}>
        <Show when="signed-out">
          <button type="button" className={btnClass(dark)} onClick={mobileAuth.openSignIn}>
            Sign in
          </button>
          {!compact ? (
            <button type="button" className={btnClass(dark, true)} onClick={mobileAuth.openSignUp}>
              Sign up
            </button>
          ) : null}
        </Show>
        <Show when="signed-in">
          <UserButton
            appearance={{
              elements: {
                avatarBox: cn("size-8", compact && "size-7"),
              },
            }}
          />
        </Show>
      </div>
    )
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <Show when="signed-out">
        <SignInButton mode="modal">
          <button type="button" className={btnClass(dark)}>
            Sign in
          </button>
        </SignInButton>
        {!compact ? (
          <SignUpButton mode="modal">
            <button type="button" className={btnClass(dark, true)}>
              Sign up
            </button>
          </SignUpButton>
        ) : null}
      </Show>
      <Show when="signed-in">
        <UserButton
          appearance={{
            elements: {
              avatarBox: cn("size-8", compact && "size-7"),
            },
          }}
        />
      </Show>
    </div>
  )
}