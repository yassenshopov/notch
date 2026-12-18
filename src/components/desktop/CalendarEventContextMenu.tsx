import { Trash2 } from "lucide-react"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import type { CalendarEvent } from "../../lib/calendar"
import { cn } from "../../lib/utils"

type Props = {
  event: CalendarEvent | null
  position: { x: number; y: number } | null
  onClose: () => void
  onDelete: (event: CalendarEvent) => void
}

export function CalendarEventContextMenu({ event, position, onClose, onDelete }: Props) {
  const menuRef = useRef<HTMLDivElement>(null)
  const [menuStyle, setMenuStyle] = useState<{ top: number; left: number } | null>(null)

  const placeMenu = useCallback(() => {
    const menu = menuRef.current
    if (!menu || !position) return
    const pad = 8
    const rect = menu.getBoundingClientRect()
    const maxLeft = window.innerWidth - rect.width - pad
    const maxTop = window.innerHeight - rect.height - pad
    setMenuStyle({
      left: Math.min(Math.max(pad, position.x), maxLeft),
      top: Math.min(Math.max(pad, position.y), maxTop),
    })
  }, [position])

  useLayoutEffect(() => {
    if (!event || !position) return
    placeMenu()
  }, [event, position, placeMenu])

  useEffect(() => {
    if (!event) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    const onPointer = (e: MouseEvent) => {
      const t = e.target as Node
      if (menuRef.current?.contains(t)) return
      onClose()
    }
    window.addEventListener("keydown", onKey)
    window.addEventListener("mousedown", onPointer)
    window.addEventListener("contextmenu", onPointer)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("mousedown", onPointer)
      window.removeEventListener("contextmenu", onPointer)
    }
  }, [event, onClose])

  if (!event || !position || typeof document === "undefined") return null

  return createPortal(
    <div
      ref={menuRef}
      className="fixed z-[228] min-w-[11rem] overflow-hidden rounded-xl border border-black/10 bg-[#f7f7f5] py-1 shadow-lg dark:border-white/15 dark:bg-[#1e1e1e]"
      style={{
        top: menuStyle?.top ?? position.y,
        left: menuStyle?.left ?? position.x,
      }}
      role="menu"
      aria-label="Event actions"
    >
      <button
        type="button"
        role="menuitem"
        className={cn(
          "flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/15",
        )}
        onClick={() => {
          onDelete(event)
          onClose()
        }}
      >
        <Trash2 className="size-4 shrink-0" aria-hidden />
        Delete event
      </button>
    </div>,
    document.body,
  )
}