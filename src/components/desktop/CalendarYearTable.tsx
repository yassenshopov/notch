import type { CalendarEvent } from "../../lib/calendar"
import {
  YEAR_TABLE_DAY_COLUMNS,
  eventsForDay,
  type CalendarYearMonthRow,
} from "../../lib/calendar-views"
import { useCalendarColorContext } from "../../context/CalendarColorContext"
import { eventDisplayColor } from "../../lib/calendar-colors"
import { cn } from "../../lib/utils"

type Props = {
  months: CalendarYearMonthRow[]
  events: CalendarEvent[]
  selected: string
  onSelectDay: (dayKey: string) => void
}

const dayCol =
  "grid w-full min-w-0 grid-cols-[3.25rem_repeat(31,minmax(0,1fr))] border-b border-black/6 dark:border-white/8"

export function CalendarYearTable({ months, events, selected, onSelectDay }: Props) {
  const { overrides, calendarColorsById, resolvedCalendarColorsById } =
    useCalendarColorContext()
  return (
    <div className="notch-scroll w-full overflow-x-auto">
      <div className={cn(dayCol, "sticky top-0 z-20 bg-white/95 backdrop-blur-sm dark:bg-[#141414]/95")}>
        <div className="border-r border-black/8 py-1.5 pr-2 text-right text-[10px] font-semibold uppercase tracking-wide text-black/40 dark:border-white/10 dark:text-white/40">
          {" "}
        </div>
        {Array.from({ length: YEAR_TABLE_DAY_COLUMNS }, (_, i) => (
          <div
            key={`head-${i + 1}`}
            className="border-r border-black/5 py-1.5 text-center text-[9px] font-semibold tabular-nums text-black/45 last:border-r-0 dark:border-white/5 dark:text-white/45"
          >
            {i + 1}
          </div>
        ))}
      </div>
      {months.map((row, rowIdx) => (
        <div
          key={row.monthIndex}
          className={cn(dayCol, rowIdx === months.length - 1 && "border-b-0")}
        >
          <div className="sticky left-0 z-10 border-r border-black/8 bg-white/95 py-1 pr-2 text-right text-[11px] font-semibold text-black/55 backdrop-blur-sm dark:border-white/10 dark:bg-[#141414]/95 dark:text-white/55">
            {row.label}
          </div>
          {row.days.map((cell) => (
            <YearDayCell
              key={`${row.monthIndex}-${cell.dom}`}
              cell={cell}
              events={events}
              overrides={overrides}
              calendarColorsById={calendarColorsById}
              resolvedCalendarColorsById={resolvedCalendarColorsById}
              selected={cell.date === selected}
              onSelectDay={onSelectDay}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

function YearDayCell({
  cell,
  events,
  overrides,
  calendarColorsById,
  resolvedCalendarColorsById,
  selected,
  onSelectDay,
}: {
  cell: CalendarYearMonthRow["days"][number]
  events: CalendarEvent[]
  overrides: Record<string, string>
  calendarColorsById: Record<string, string>
  resolvedCalendarColorsById: Record<string, string>
  selected: boolean
  onSelectDay: (dayKey: string) => void
}) {
  if (!cell.inMonth || !cell.date) {
    return (
      <div
        className="border-r border-black/4 bg-black/[0.03] last:border-r-0 dark:border-white/5 dark:bg-white/[0.02]"
        aria-hidden
      />
    )
  }

  const dayEvents = eventsForDay(events, cell.date)
  const title =
    dayEvents.length === 0
      ? cell.date
      : `${cell.date}\n${dayEvents.map((e) => e.summary).join("\n")}`

  return (
    <button
      type="button"
      title={title}
      aria-label={
        dayEvents.length
          ? `${cell.date}, ${dayEvents.length} event${dayEvents.length === 1 ? "" : "s"}`
          : cell.date
      }
      onClick={() => onSelectDay(cell.date!)}
      className={cn(
        "relative flex min-h-[1.75rem] flex-col items-center justify-end border-r border-black/6 p-0.5 last:border-r-0 dark:border-white/8",
        "hover:bg-black/[0.04] dark:hover:bg-white/[0.06]",
        selected && "bg-[#4285f4]/12 ring-1 ring-inset ring-[#4285f4]/35",
        cell.isToday && !selected && "bg-[#4285f4]/8",
      )}
    >
      {dayEvents.length > 0 ? (
        <div className="flex max-w-full flex-wrap justify-center gap-px">
          {dayEvents.slice(0, 3).map((event) => (
            <span
              key={event.id}
              className="size-1.5 shrink-0 rounded-full"
              style={{
                backgroundColor: eventDisplayColor(
                  event,
                  overrides,
                  calendarColorsById,
                  resolvedCalendarColorsById,
                ),
              }}
            />
          ))}
          {dayEvents.length > 3 ? (
            <span className="text-[8px] font-bold leading-none text-black/45 dark:text-white/45">
              +
            </span>
          ) : null}
        </div>
      ) : null}
      {cell.isToday ? (
        <span className="absolute right-0.5 top-0.5 size-1 rounded-full bg-[#4285f4]" aria-hidden />
      ) : null}
    </button>
  )
}