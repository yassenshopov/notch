import { useEffect, useState, type ComponentType } from "react"
import { loadCountryFlagComponent } from "../lib/country-flag-loader"
import { cn } from "../lib/utils"

type Props = {
  code: string
  className?: string
  title?: string
}

/** ISO 3166-1 alpha-2 country flag (SVG, not emoji). Loaded per country code. */
export function CountryFlag({ code, className, title }: Props) {
  const upper = code.trim().toUpperCase()
  const [Flag, setFlag] = useState<ComponentType<{ className?: string }> | null>(null)

  useEffect(() => {
    let cancelled = false
    setFlag(null)
    void loadCountryFlagComponent(upper).then((component) => {
      if (!cancelled) setFlag(() => component)
    })
    return () => {
      cancelled = true
    }
  }, [upper])

  if (!Flag || typeof Flag !== "function") return null

  const flag = (
    <Flag
      className={cn(
        "inline-block shrink-0 rounded-[2px] shadow-sm ring-1 ring-black/10 dark:ring-white/15",
        className,
      )}
    />
  )

  if (!title) return flag
  return (
    <span className="inline-flex" role="img" aria-label={title}>
      {flag}
    </span>
  )
}