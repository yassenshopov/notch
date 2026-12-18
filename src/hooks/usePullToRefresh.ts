import { useEffect, useRef, useState } from "react"
import { isMobileNotch } from "../lib/platform/runtime"

type Options = {
  onRefresh: () => Promise<void> | void
  enabled?: boolean
  thresholdPx?: number
}

export function usePullToRefresh({
  onRefresh,
  enabled = true,
  thresholdPx = 72,
}: Options) {
  const [pullPx, setPullPx] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const startY = useRef(0)
  const pulling = useRef(false)
  const pullPxRef = useRef(0)

  useEffect(() => {
    pullPxRef.current = pullPx
  }, [pullPx])

  useEffect(() => {
    if (!enabled || !isMobileNotch()) return

    const onTouchStart = (e: TouchEvent) => {
      if (refreshing) return
      const scroller = document.querySelector<HTMLElement>(".notch-mobile-pull-root")
      if (!scroller || scroller.scrollTop > 4) return
      startY.current = e.touches[0]?.clientY ?? 0
      pulling.current = true
    }

    const onTouchMove = (e: TouchEvent) => {
      if (!pulling.current || refreshing) return
      const y = e.touches[0]?.clientY ?? 0
      const delta = Math.max(0, y - startY.current)
      if (delta > 0) setPullPx(Math.min(delta * 0.45, thresholdPx * 1.35))
    }

    const finish = async () => {
      if (!pulling.current) return
      pulling.current = false
      const shouldRefresh = pullPxRef.current >= thresholdPx
      setPullPx(0)
      if (!shouldRefresh || refreshing) return
      setRefreshing(true)
      try {
        await onRefresh()
      } finally {
        setRefreshing(false)
      }
    }

    window.addEventListener("touchstart", onTouchStart, { passive: true })
    window.addEventListener("touchmove", onTouchMove, { passive: true })
    window.addEventListener("touchend", () => void finish())
    window.addEventListener("touchcancel", () => void finish())
    return () => {
      window.removeEventListener("touchstart", onTouchStart)
      window.removeEventListener("touchmove", onTouchMove)
      window.removeEventListener("touchend", () => void finish())
      window.removeEventListener("touchcancel", () => void finish())
    }
  }, [enabled, onRefresh, refreshing, thresholdPx])

  return { pullPx, refreshing, thresholdPx }
}