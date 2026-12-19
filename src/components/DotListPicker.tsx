import { Check, ChevronDown } from "lucide-react"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { cn } from "../lib/utils"

export type DotListOption = {
  value: string
  label: string
  /** `null` renders a neutral gray dot */
  dotColor: string | null
}

type Props = {
  options: DotListOption[]
  value: string
  onChange: (value: string) => void
  ariaLabel: string
  placeholder?: string
  variant?: "field" | "inline"
  disabled?: boolean
  className?: string
  minMenuWidthPx?: number
  /** Cap dropdown height; list scrolls when there are more items. */
  maxMenuHeightPx?: number
  showChevron?: boolean
}

function Dot({ color }: { color: string | null }) {
  return (
    <span
      className={cn(
        "size-2.5 shrink-0 rounded-full",
        color == null && "bg-black/22 dark:bg-white/28",
      )}
      style={color ? { backgroundColor: color } : undefined}
      aria-hidden
    />
  )
}

export function DotListPicker({
  options,
  value,
  onChange,
  ariaLabel,
  placeholder = "Choose…",
  variant = "field",
  disabled = false,
  className,
  minMenuWidthPx = 11 * 16,
  maxMenuHeightPx = 14 * 16,
  showChevron = true,
}: Props) {
  const selected = options.find((o) => o.value === value) ?? null
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [menuStyle, setMenuStyle] = useState<{
    top: number
    left: number
    width: number
    maxHeight: number
  } | null>(null)

  const close = useCallback(() => setOpen(false), [])

  const placeMenu = useCallback(() => {
    const btn = triggerRef.current
    if (!btn) return
    const rect = btn.getBoundingClientRect()
    const gap = 6
    const margin = 12
    const spaceBelow = window.innerHeight - rect.bottom - gap - margin
    const maxHeight = Math.min(maxMenuHeightPx, Math.max(120, spaceBelow))
    setMenuStyle({
      top: rect.bottom + gap,
      left: rect.left,
      width: Math.max(rect.width, minMenuWidthPx),
      maxHeight,
    })
  }, [minMenuWidthPx, maxMenuHeightPx])

  useLayoutEffect(() => {
    if (!open) return
    placeMenu()
  }, [open, placeMenu, options.length])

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

  const triggerLabel = selected?.label ?? placeholder
  const triggerDot = selected?.dotColor ?? null
  const empty = !selected

  const triggerClass = cn(
    "flex items-center justify-between gap-2 text-left text-[13px] font-medium transition-colors",
    variant === "field" &&
      "min-w-[11rem] rounded-xl border border-black/10 bg-white/70 px-3 py-2 text-black/80 hover:bg-white dark:border-white/15 dark:bg-white/5 dark:text-white/85 dark:hover:bg-white/[0.08]",
    variant === "inline" &&
      "-mx-1 rounded-lg px-1 py-0.5 text-black/80 hover:bg-black/[0.04] dark:text-white/85 dark:hover:bg-white/[0.06]",
    open && variant === "field" && "ring-1 ring-black/15 dark:ring-white/20",
    open && variant === "inline" && "bg-black/[0.04] dark:bg-white/[0.06]",
    disabled && "pointer-events-none opacity-60",
    empty && variant === "field" && "text-black/45 dark:text-white/45",
    className,
  )

  const menu =
    open && menuStyle && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            className="z-[230] flex flex-col overflow-hidden rounded-xl border border-black/10 bg-[#f7f7f5] dark:border-white/15 dark:bg-[#1e1e1e]"
            style={{
              position: "fixed",
              top: menuStyle.top,
              left: menuStyle.left,
              width: menuStyle.width,
              maxHeight: menuStyle.maxHeight,
            }}
            role="listbox"
            aria-label={ariaLabel}
          >
            <div className="notch-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain py-1">
            {options.map((opt) => {
              const active = opt.value === value
              return (
                <button
                  key={opt.value || "__empty"}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onChange(opt.value)
                    close()
                  }}
                  className={cn(
                    "flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06]",
                    active && "bg-black/[0.04] dark:bg-white/[0.06]",
                  )}
                >
                  <Dot color={opt.dotColor} />
                  <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                  {active ? (
                    <Check className="size-4 shrink-0 text-[#1a73e8] dark:text-[#8ab4f8]" aria-hidden />
                  ) : (
                    <span className="size-4 shrink-0" aria-hidden />
                  )}
                </button>
              )
            })}
            </div>
          </div>,
          document.body,
        )
      : null

  return (
    <div className="relative inline-flex max-w-full">
      <button
        ref={triggerRef}
        type="button"
        className={triggerClass}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => !disabled && setOpen((v) => !v)}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <Dot color={triggerDot} />
          <span className={cn("truncate", empty && "italic")}>{triggerLabel}</span>
        </span>
        {showChevron && options.length > 1 ? (
          <ChevronDown
            className={cn(
              "size-4 shrink-0 text-black/40 transition-transform dark:text-white/40",
              open && "rotate-180",
            )}
            aria-hidden
          />
        ) : null}
      </button>
      {menu}
    </div>
  )
}