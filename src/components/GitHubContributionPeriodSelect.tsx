import { ChevronDown } from "lucide-react"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import type { GitHubHeroPeriod } from "../lib/github-hero-period"
import { cn } from "../lib/utils"

type Props = {
  value: GitHubHeroPeriod
  yearOptions: number[]
  currentYear: number
  onChange: (period: GitHubHeroPeriod) => void
  className?: string
}

type PeriodOption = { value: GitHubHeroPeriod; label: string }

function serializePeriod(period: GitHubHeroPeriod) {
  if (period === "all") return "all"
  if (period === "rolling") return "rolling"
  return String(period)
}

function buildOptions(yearOptions: number[]): PeriodOption[] {
  return [
    { value: "rolling", label: "Last 52 weeks" },
    ...yearOptions.map((y) => ({ value: y as GitHubHeroPeriod, label: String(y) })),
    { value: "all", label: "All time" },
  ]
}

export function GitHubContributionPeriodSelect({
  value,
  yearOptions,
  onChange,
  className,
}: Props) {
  const options = buildOptions(yearOptions)
  const selected = options.find((o) => serializePeriod(o.value) === serializePeriod(value))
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
      width: Math.max(rect.width, 148),
    })
  }, [])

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

  const triggerClass = cn(
    "inline-flex max-w-full items-center justify-between gap-2 truncate rounded-lg border border-black/10 bg-black/[0.03] px-2.5 py-1.5 text-[12px] font-medium text-black/70 transition-colors hover:bg-black/[0.05] dark:border-white/12 dark:bg-white/[0.06] dark:text-white/80 dark:hover:bg-white/[0.09]",
    open && "ring-1 ring-black/15 dark:ring-white/20",
    className,
  )

  const menu =
    open && menuStyle && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label="Contribution period"
            className="fixed z-[2000] overflow-hidden rounded-xl border border-black/10 bg-[#f7f7f5] py-1 shadow-lg shadow-black/10 dark:border-white/12 dark:bg-[#161616] dark:shadow-black/40"
            style={{
              top: menuStyle.top,
              left: menuStyle.left,
              width: menuStyle.width,
            }}
          >
            {options.map((opt) => {
              const active = serializePeriod(opt.value) === serializePeriod(value)
              return (
                <button
                  key={serializePeriod(opt.value)}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={cn(
                    "flex w-full px-2.5 py-1.5 text-left text-[12px] font-medium transition-colors",
                    active
                      ? "bg-[#0969da] text-white"
                      : "text-black/75 hover:bg-black/5 dark:text-white/85 dark:hover:bg-white/[0.08]",
                  )}
                  onClick={(e) => {
                    e.stopPropagation()
                    onChange(opt.value)
                    close()
                  }}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>,
          document.body,
        )
      : null

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Contribution period"
        className={triggerClass}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
      >
        <span className="truncate">{selected?.label ?? "Period"}</span>
        <ChevronDown
          className={cn("size-3.5 shrink-0 opacity-60 transition-transform", open && "rotate-180")}
          strokeWidth={2}
        />
      </button>
      {menu}
    </>
  )
}