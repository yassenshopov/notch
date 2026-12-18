import type { ClockFormat } from "../../config/settings"
import { useCalendarColorContext } from "../../context/CalendarColorContext"
import { eventDisplayColor } from "../../lib/calendar-colors"
import { textColorOnSolidCalendarColor } from "../../lib/google-calendar-colors"
import { isOptimisticCalendarEventId } from "../../lib/calendar"
import type { TimedBlockLayout } from "../../lib/calendar-views"
import { timedBlockStyle } from "../../lib/calendar-views"
import { CalendarEventPeopleAvatars } from "./CalendarEventPeopleAvatars"
import { cn, formatClock } from "../../lib/utils"

type Props = {
  layout: TimedBlockLayout
  clockFormat: ClockFormat
  selected?: boolean
  onSelect: () => void
  onContextMenu?: (clientX: number, clientY: number) => void
  /** Day view can show time range under title when tall enough */
  showTimeRange?: boolean
}

export function TimedEventBlock({
  layout,
  clockFormat,
  selected,
  onSelect,
  onContextMenu,
  showTimeRange,
}: Props) {
  const { event, heightPx } = layout
  const pending = isOptimisticCalendarEventId(event.id)
  const { overrides, calendarColorsById } = useCalendarColorContext()
  const color = eventDisplayColor(event, overrides, calendarColorsById)
  const textColor = textColorOnSolidCalendarColor(color)
  const pos = timedBlockStyle(layout)
  const timeLabel = `${formatClock(event.start, clockFormat)} – ${formatClock(event.end, clockFormat)}`
  const title = `${event.summary}\n${timeLabel}`

  const h = heightPx
  const showTitle = h >= 18
  const showTime = showTimeRange && h >= 44
  const titleLines = h >= 52 ? Math.min(4, Math.floor((h - (showTime ? 22 : 8)) / 12)) : 1

  return (
    <button
      type="button"
      onClick={onSelect}
      onContextMenu={(e) => {
        if (!onContextMenu) return
        e.preventDefault()
        e.stopPropagation()
        onContextMenu(e.clientX, e.clientY)
      }}
      title={title}
      className={cn(
        "absolute z-10 box-border flex min-w-0 flex-col items-stretch justify-start overflow-hidden rounded-none border-0 px-1 py-0.5 text-left",
        selected && "z-20 brightness-[0.92] dark:brightness-110",
        pending && "opacity-70",
      )}
      style={{
        ...pos,
        backgroundColor: color,
        color: textColor,
      }}
    >
      {showTime ? (
        <span className="block truncate text-[9px] font-medium leading-none tabular-nums opacity-75">
          {timeLabel}
        </span>
      ) : null}
      {showTitle ? (
        <span
          className={cn(
            "flex min-w-0 gap-1 font-semibold leading-[1.15]",
            titleLines === 1 ? "items-center text-[10px]" : "items-start text-[10px]",
          )}
        >
          <CalendarEventPeopleAvatars
            event={event}
            size="xs"
            className={cn("shrink-0", titleLines > 1 && "mt-[1px]")}
          />
          <span
            className={cn("min-w-0 flex-1", titleLines === 1 && "truncate")}
            style={
              titleLines > 1
                ? {
                    display: "-webkit-box",
                    WebkitLineClamp: titleLines,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }
                : undefined
            }
          >
            {event.summary}
          </span>
        </span>
      ) : (
        <span className="block size-full min-w-0" aria-hidden />
      )}
    </button>
  )
}
