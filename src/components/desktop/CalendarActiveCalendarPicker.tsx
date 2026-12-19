import type { CalendarSource } from "../../lib/calendar"
import { cn } from "../../lib/utils"
import { DotListPicker } from "../DotListPicker"

type Props = {
  calendars: CalendarSource[]
  value: string
  onChange: (calendarId: string) => void
  className?: string
  variant?: "field" | "inline"
  disabled?: boolean
}

export function CalendarActiveCalendarPicker({
  calendars,
  value,
  onChange,
  className,
  variant = "field",
  disabled = false,
}: Props) {
  const selected = calendars.find((c) => c.id === value) ?? calendars[0] ?? null

  if (!selected || calendars.length === 0) return null

  const options = calendars.map((cal) => ({
    value: cal.id,
    label: cal.summary,
    dotColor: cal.color,
  }))

  return (
    <DotListPicker
      options={options}
      value={selected.id}
      onChange={onChange}
      ariaLabel="Calendar"
      variant={variant}
      disabled={disabled || calendars.length <= 1}
      className={cn(variant === "field" && "w-full", className)}
      showChevron={calendars.length > 1}
    />
  )
}