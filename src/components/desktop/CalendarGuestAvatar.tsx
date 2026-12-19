import { useState } from "react"
import {
  calendarGuestAvatarUrl,
  calendarGuestInitials,
} from "../../lib/calendar-guest-avatar"
import { cn } from "../../lib/utils"

type Props = {
  email: string
  name?: string | null
  imageUrl?: string | null
  className?: string
}

export function CalendarGuestAvatar({ email, name, imageUrl, className }: Props) {
  const [useInitials, setUseInitials] = useState(false)
  const remoteUrl = imageUrl?.trim() || calendarGuestAvatarUrl(email)
  const initials = calendarGuestInitials(name, email)
  const showPhoto = remoteUrl && !useInitials

  return (
    <span
      className={cn(
        "relative size-8 shrink-0 overflow-hidden rounded-full bg-black/[0.06] text-[11px] font-semibold uppercase leading-none tracking-tight text-black/55 dark:bg-white/[0.08] dark:text-white/55",
        showPhoto ? "inline-block" : "inline-flex items-center justify-center",
        className,
      )}
      aria-hidden
    >
      {showPhoto ? (
        <img
          src={remoteUrl}
          alt=""
          className="block size-full object-cover"
          referrerPolicy="no-referrer"
          onError={() => setUseInitials(true)}
        />
      ) : (
        initials
      )}
    </span>
  )
}