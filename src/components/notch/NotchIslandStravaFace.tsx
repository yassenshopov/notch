import { Icon } from "@iconify/react"
import { lazy, Suspense } from "react"
import type { StravaStatus } from "../../lib/strava"

const StravaActivityCalendar = lazy(() =>
  import("../StravaActivityCalendar").then((m) => ({ default: m.StravaActivityCalendar })),
)

type Props = {
  status: StravaStatus
}

export function NotchIslandStravaFace({ status }: Props) {
  const hasCalendar = status.calendarActivities.length > 0 || Boolean(status.calendar)
  return (
    <>
      {hasCalendar ? (
        <Suspense
          fallback={<Icon icon="simple-icons:strava" className="size-3.5 opacity-75" aria-hidden />}
        >
          <StravaActivityCalendar
            activities={status.calendarActivities}
            calendar={status.calendar}
            variant="mini"
          />
        </Suspense>
      ) : (
        <Icon icon="simple-icons:strava" className="size-3.5 opacity-75" aria-hidden />
      )}
      <span className="text-[11px] font-semibold tabular-nums leading-none opacity-80">
        {status.streak?.weeks ?? 0}
      </span>
    </>
  )
}