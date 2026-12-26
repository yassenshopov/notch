import { useCallback, useEffect, useState } from "react"
import { fetchOperationalHealth, type OperationalHealthSnapshot } from "../lib/integration-health"
import { hasElectronBridge } from "../lib/platform/electron-bridge"

export function useOperationalHealth(poll: boolean) {
  const [snapshot, setSnapshot] = useState<OperationalHealthSnapshot | null>(null)
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    if (!hasElectronBridge()) {
      setSnapshot(null)
      return null
    }
    setLoading(true)
    try {
      const next = await fetchOperationalHealth()
      setSnapshot(next)
      return next
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!poll) return
    void refresh()
    const id = window.setInterval(() => void refresh(), 5 * 60_000)
    return () => window.clearInterval(id)
  }, [poll, refresh])

  return { snapshot, loading, refresh }
}