import type { ReactNode } from "react"
import { navigateToPersonPage } from "../../lib/person-page-navigation"
import { cn } from "../../lib/utils"

type Props = {
  personId: string | null | undefined
  children: ReactNode
  className?: string
  stopPropagation?: boolean
  ariaLabel?: string
}

export function PersonPageLink({
  personId,
  children,
  className,
  stopPropagation,
  ariaLabel,
}: Props) {
  if (!personId) {
    return <span className={className}>{children}</span>
  }

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex max-w-full items-center rounded-md transition-colors",
        "hover:bg-black/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/25",
        "dark:hover:bg-white/10 dark:focus-visible:outline-white/30",
        className,
      )}
      onClick={(e) => {
        if (stopPropagation) {
          e.preventDefault()
          e.stopPropagation()
        }
        navigateToPersonPage(personId)
      }}
    >
      {children}
    </button>
  )
}