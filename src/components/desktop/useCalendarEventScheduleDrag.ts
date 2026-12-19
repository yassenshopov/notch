import { useCallback, useEffect, useRef, useState } from "react"
import type { CalendarEvent } from "../../lib/calendar"
import {
  applySchedulePatch,
  convertEventToAllDay,
  convertEventToTimed,
  moveEventToDay,
  moveTimedEvent,
  resizeTimedEventEnd,
  schedulesEquivalent,
  type CalendarEventSchedulePatch,
} from "../../lib/calendar-schedule"
import {
  clampGridMinutes,
  minutesFromGridOffsetY,
  minutesFromMidnight,
} from "../../lib/calendar-views"
import { resolveCalendarDropTarget, type CalendarDropTarget } from "./calendar-drop-target"

export type CalendarScheduleDragPreview = {
  eventId: string
  snapshot: CalendarEvent
}

type DragKind = "move" | "resize"

type ActiveDrag = {
  pointerId: number
  kind: DragKind
  event: CalendarEvent
  originPatch: CalendarEventSchedulePatch
  anchorY: number
  grabOffsetMin: number
  moved: boolean
  resizeDayKey?: string
  resizeGridEl?: HTMLElement
}

type Options = {
  enabled: boolean
  onCommit: (event: CalendarEvent, patch: CalendarEventSchedulePatch) => void
}

function patchForTarget(
  drag: ActiveDrag,
  target: CalendarDropTarget,
): CalendarEventSchedulePatch | null {
  if (drag.kind === "resize") {
    if (target.zone !== "time" || target.startMin == null) return null
    return resizeTimedEventEnd(drag.event, target.dayKey, target.startMin)
  }

  if (target.zone === "all-day") {
    return drag.event.allDay
      ? moveEventToDay(drag.event, target.dayKey)
      : convertEventToAllDay(drag.event, target.dayKey)
  }

  if (target.startMin == null) return null
  if (drag.event.allDay) {
    return convertEventToTimed(drag.event, target.dayKey, target.startMin)
  }
  return moveTimedEvent(drag.event, target.dayKey, target.startMin - drag.grabOffsetMin)
}

function resolveDragTarget(
  drag: ActiveDrag,
  clientX: number,
  clientY: number,
): CalendarDropTarget | null {
  if (drag.kind === "resize" && drag.resizeGridEl && drag.resizeDayKey) {
    const rect = drag.resizeGridEl.getBoundingClientRect()
    const startMin = clampGridMinutes(
      minutesFromGridOffsetY(clientY - rect.top, rect.height),
    )
    return { dayKey: drag.resizeDayKey, zone: "time", startMin }
  }
  return resolveCalendarDropTarget(clientX, clientY)
}

export function useCalendarEventScheduleDrag({ enabled, onCommit }: Options) {
  const dragRef = useRef<ActiveDrag | null>(null)
  const [preview, setPreview] = useState<CalendarScheduleDragPreview | null>(null)
  const movedRef = useRef(false)

  const finishDrag = useCallback(
    (drag: ActiveDrag, target: CalendarDropTarget | null) => {
      let patch: CalendarEventSchedulePatch | null = null
      if (drag.moved && target) {
        patch = patchForTarget(drag, target)
      }

      setPreview(null)
      dragRef.current = null

      if (!patch || schedulesEquivalent(patch, drag.originPatch)) return
      onCommit(drag.event, patch)
    },
    [onCommit],
  )

  const updatePreview = useCallback((drag: ActiveDrag, target: CalendarDropTarget | null) => {
    if (!drag.moved || !target) {
      setPreview(null)
      return
    }
    const patch = patchForTarget(drag, target)
    if (!patch) {
      setPreview(null)
      return
    }
    setPreview({
      eventId: drag.event.id,
      snapshot: applySchedulePatch(drag.event, patch),
    })
  }, [])

  useEffect(() => {
    if (!enabled) return

    const onMove = (e: PointerEvent) => {
      const drag = dragRef.current
      if (!drag || drag.pointerId !== e.pointerId) return
      if (Math.abs(e.clientY - drag.anchorY) > 3 || Math.abs(e.movementX) > 3) {
        drag.moved = true
        movedRef.current = true
      }
      updatePreview(drag, resolveDragTarget(drag, e.clientX, e.clientY))
    }

    const onUp = (e: PointerEvent) => {
      const drag = dragRef.current
      if (!drag || drag.pointerId !== e.pointerId) return
      finishDrag(drag, resolveDragTarget(drag, e.clientX, e.clientY))
    }

    const onCancel = (e: PointerEvent) => {
      const drag = dragRef.current
      if (!drag || drag.pointerId !== e.pointerId) return
      dragRef.current = null
      setPreview(null)
    }

    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onCancel)
    return () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onCancel)
    }
  }, [enabled, finishDrag, updatePreview])

  const startMove = useCallback(
    (event: CalendarEvent, e: React.PointerEvent, _originDayKey: string) => {
      if (!enabled || e.button !== 0) return
      e.preventDefault()
      e.stopPropagation()
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      movedRef.current = false

      let grabOffsetMin = 0
      const timeCol = e.currentTarget.closest('[data-calendar-drop="time"]')
      if (timeCol instanceof HTMLElement && !event.allDay) {
        const timeRect = timeCol.getBoundingClientRect()
        const atMin = minutesFromGridOffsetY(e.clientY - timeRect.top, timeRect.height)
        grabOffsetMin = atMin - minutesFromMidnight(event.start)
      }

      dragRef.current = {
        pointerId: e.pointerId,
        kind: "move",
        event,
        originPatch: {
          start: event.start,
          end: event.end,
          allDay: event.allDay,
        },
        anchorY: e.clientY,
        grabOffsetMin,
        moved: false,
      }
    },
    [enabled],
  )

  const startResize = useCallback(
    (event: CalendarEvent, e: React.PointerEvent) => {
      if (!enabled || e.button !== 0 || event.allDay) return
      e.preventDefault()
      e.stopPropagation()
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      movedRef.current = false

      const dayNode = e.currentTarget.closest("[data-calendar-day]")
      const timeGrid = e.currentTarget.closest('[data-calendar-drop="time"]')
      const resizeDayKey =
        dayNode instanceof HTMLElement ? dayNode.dataset.calendarDay?.trim() : undefined
      const resizeGridEl = timeGrid instanceof HTMLElement ? timeGrid : undefined

      dragRef.current = {
        pointerId: e.pointerId,
        kind: "resize",
        event,
        originPatch: {
          start: event.start,
          end: event.end,
          allDay: event.allDay,
        },
        anchorY: e.clientY,
        grabOffsetMin: 0,
        moved: false,
        resizeDayKey: resizeDayKey || undefined,
        resizeGridEl,
      }
    },
    [enabled],
  )

  const consumeClickIfDragged = useCallback(() => {
    if (movedRef.current) {
      movedRef.current = false
      return true
    }
    return false
  }, [])

  return {
    preview,
    startMove,
    startResize,
    consumeClickIfDragged,
    isDragging: preview != null,
  }
}