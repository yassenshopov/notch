import { useRef, useState } from "react"
import {
  CALENDAR_DEFAULT_DURATION_MIN,
  CALENDAR_SNAP_MINUTES,
  clampGridMinutes,
  minutesFromGridOffsetY,
  timeSelectionStyle,
} from "../../lib/calendar-views"

export type CalendarTimeDraft = {
  dayKey: string
  startMin: number
  endMin: number
}

type Props = {
  dayKey: string
  gridHeight: number
  onCommit: (draft: CalendarTimeDraft) => void
}

export function CalendarTimeGridInteraction({ dayKey, gridHeight, onCommit }: Props) {
  const surfaceRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{
    pointerId: number
    anchorMin: number
    currentMin: number
    moved: boolean
  } | null>(null)
  const [preview, setPreview] = useState<{ startMin: number; endMin: number } | null>(null)

  const yToMinutes = (clientY: number) => {
    const el = surfaceRef.current
    if (!el) return clampGridMinutes(0)
    const rect = el.getBoundingClientRect()
    return minutesFromGridOffsetY(clientY - rect.top)
  }

  const finishDrag = () => {
    const drag = dragRef.current
    dragRef.current = null
    setPreview(null)
    if (!drag) return

    let startMin = Math.min(drag.anchorMin, drag.currentMin)
    let endMin = Math.max(drag.anchorMin, drag.currentMin)

    if (!drag.moved || endMin - startMin < CALENDAR_SNAP_MINUTES) {
      endMin = clampGridMinutes(startMin + CALENDAR_DEFAULT_DURATION_MIN)
      if (endMin <= startMin) {
        startMin = clampGridMinutes(endMin - CALENDAR_DEFAULT_DURATION_MIN)
      }
    }

    onCommit({ dayKey, startMin, endMin })
  }

  return (
    <div
      ref={surfaceRef}
      className="absolute inset-0 z-[5] cursor-crosshair touch-none select-none"
      style={{ height: gridHeight }}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        const anchorMin = yToMinutes(e.clientY)
        dragRef.current = {
          pointerId: e.pointerId,
          anchorMin,
          currentMin: anchorMin,
          moved: false,
        }
        setPreview({ startMin: anchorMin, endMin: anchorMin + CALENDAR_DEFAULT_DURATION_MIN })
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const drag = dragRef.current
        if (!drag || drag.pointerId !== e.pointerId) return
        const next = yToMinutes(e.clientY)
        if (Math.abs(next - drag.anchorMin) >= CALENDAR_SNAP_MINUTES / 2) {
          drag.moved = true
        }
        drag.currentMin = next
        setPreview({
          startMin: Math.min(drag.anchorMin, drag.currentMin),
          endMin: Math.max(drag.anchorMin, drag.currentMin),
        })
      }}
      onPointerUp={(e) => {
        const drag = dragRef.current
        if (!drag || drag.pointerId !== e.pointerId) return
        e.currentTarget.releasePointerCapture(e.pointerId)
        finishDrag()
      }}
      onPointerCancel={(e) => {
        const drag = dragRef.current
        if (!drag || drag.pointerId !== e.pointerId) return
        e.currentTarget.releasePointerCapture(e.pointerId)
        dragRef.current = null
        setPreview(null)
      }}
    >
      {preview ? (
        <div
          className="pointer-events-none absolute inset-x-1 rounded-md border border-[#1a73e8]/70 bg-[#1a73e8]/15 dark:border-[#8ab4f8]/80 dark:bg-[#8ab4f8]/20"
          style={timeSelectionStyle(preview.startMin, preview.endMin)}
          aria-hidden
        />
      ) : null}
    </div>
  )
}