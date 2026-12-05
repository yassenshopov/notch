import { useEffect, useState } from "react"
import { getDriveLiveState, subscribeDriveLive, type DriveLiveState } from "../lib/car-mobile-drive"

export function useDriveLive(): DriveLiveState {
  const [live, setLive] = useState(getDriveLiveState)

  useEffect(() => subscribeDriveLive(setLive), [])

  useEffect(() => {
    if (!live.active) return
    const id = setInterval(() => setLive(getDriveLiveState()), 1000)
    return () => clearInterval(id)
  }, [live.active])

  return live
}