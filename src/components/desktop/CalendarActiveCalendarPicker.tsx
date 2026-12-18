import { ChevronDown } from "lucide-react"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import type { CalendarSource } from "../../lib/calendar"
import { cn } from "../../lib/utils"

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
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [menuStyle, setMenuStyle] = useState<{ top: number; left: number; width: number } | null>(
    null,
  )

  const close = useCallback(() => setOpen(false), [])

  const placeMenu = useCallback(() => {
    const btn = triggerRef.current
    if (!btn) return
    const rect = btn.getBoundingClientRect()
    setMenuStyle({
      top: rect.bottom + 6,
      left: rect.left,
      width: rect.width,
    })
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    placeMenu()
  }, [open, placeMenu, calendars.length])

  useEffect(() => {
    if (!open) return
    const onScroll = () => placeMenu()
    window.addEventListener("resize", placeMenu)
    window.addEventListener("scroll", onScroll, true)
    return () => {
      window.removeEventListener("resize", placeMenu)
      window.removeEventListener("scroll", onScroll, true)
    }
  }, [open, placeMenu])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close()
    }
    const onPointer = (e: MouseEvent) => {
      const t = e.target as Node
      if (triggerRef.current?.contains(t) || menuRef.current?.contains(t)) return
      close()
    }
    window.addEventListener("keydown", onKey)
    window.addEventListener("mousedown", onPointer)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("mousedown", onPointer)
    }
  }, [open, close])

  if (!selected || calendars.length === 0) return null

  const triggerClass = cn(
    "flex w-full items-center justify-between gap-2 text-left text-[13px] font-medium transition-colors",
    variant === "field" &&
      "rounded-xl border border-black/10 bg-white/70 px-3 py-2 text-black/80 hover:bg-white dark:border-white/15 dark:bg-white/5 dark:text-white/85 dark:hover:bg-white/[0.08]",
    variant === "inline" &&
      "-mx-1 rounded-lg px-1 py-0.5 text-black/80 hover:bg-black/[0.04] dark:text-white/85 dark:hover:bg-white/[0.06]",
    open && variant === "field" && "ring-1 ring-black/15 dark:ring-white/20",
    open && variant === "inline" && "bg-black/[0.04] dark:bg-white/[0.06]",
    disabled && "pointer-events-none opacity-60",
    className,
  )

  const menu =
    open && menuStyle && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            className="z-[230] overflow-hidden rounded-xl border border-black/10 bg-[#f7f7f5] py-1 shadow-lg dark:border-white/15 dark:bg-[#1e1e1e]"
            style={{
              position: "fixed",
              top: menuStyle.top,
              left: menuStyle.left,
              width: menuStyle.width,
            }}
            role="listbox"
            aria-label="Calendar"
          >
            {calendars.map((cal) => {
              const active = cal.id === selected.id
              return (
                <button
                  key={cal.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onChange(cal.id)
                    close()
                  }}
                  className={cn(
                    "flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06]",
                    active && "bg-black/[0.04] dark:bg-white/[0.06]",
                  )}
                >
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: cal.color }}
                    aria-hidden
                  />
                  <span className="min-w-0 truncate">{cal.summary}</span>
                </button>
              )
            })}
          </div>,
          document.body,
        )
      : null

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        className={triggerClass}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        disabled={disabled || calendars.length <= 1}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            className="size-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: selected.color }}
            aria-hidden
          />
          <span className="truncate">{selected.summary}</span>
        </span>
        {calendars.length > 1 ? (
          <ChevronDown
            className={cn("size-4 shrink-0 text-black/40 transition-transform dark:text-white/40", open && "rotate-180")}
            aria-hidden
          />
        ) : null}
      </button>
      {menu}
    </div>
  )
}