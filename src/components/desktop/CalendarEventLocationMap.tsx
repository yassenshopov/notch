import { useEffect, useState } from "react"
import { MapPin } from "lucide-react"
import { cn } from "../../lib/utils"
import {
  openStreetMapStaticImageUrl,
  resolveLocationCoordinates,
} from "../../lib/calendar-location-map"

type Props = {
  location: string
  onOpenMaps: () => void
  className?: string
}

export function CalendarEventLocationMap({ location, onOpenMaps, className }: Props) {
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    setImageUrl(null)
    setFailed(false)
    setLoading(true)

    void (async () => {
      const coords = await resolveLocationCoordinates(location)
      if (cancelled) return
      if (!coords) {
        setLoading(false)
        return
      }
      setImageUrl(openStreetMapStaticImageUrl(coords.lat, coords.lon))
      setLoading(false)
    })()

    return () => {
      cancelled = true
    }
  }, [location])

  if (failed || (!loading && !imageUrl)) return null

  return (
    <button
      type="button"
      onClick={onOpenMaps}
      className={cn(
        "relative block w-full shrink-0 overflow-hidden border-b border-black/8 bg-black/5 dark:border-white/10 dark:bg-white/5",
        "aspect-[5/2] max-h-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1a73e8]",
        className,
      )}
      aria-label={`Open map for ${location}`}
    >
      {imageUrl ? (
        <img
          src={imageUrl}
          alt=""
          className="absolute inset-0 size-full object-cover"
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : loading ? (
        <div
          className="absolute inset-0 animate-pulse bg-gradient-to-br from-black/8 via-black/4 to-black/10 dark:from-white/10 dark:via-white/5 dark:to-white/12"
          aria-hidden
        />
      ) : null}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-gradient-to-t from-black/55 to-transparent px-4 pb-2.5 pt-8 text-left text-[11px] font-medium text-white/95">
        <MapPin className="size-3.5 shrink-0 opacity-90" aria-hidden />
        <span className="line-clamp-1">{location}</span>
      </span>
    </button>
  )
}