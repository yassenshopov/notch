import { useEffect, useMemo, useRef, useState } from "react"
import { Layers, Pause, Play, RotateCcw } from "lucide-react"
import L from "leaflet"
import "leaflet.heat"
import { CircleMarker, MapContainer, Polyline, useMap } from "react-leaflet"
import type { LatLngExpression } from "leaflet"
import type { CarTrip } from "../lib/car-mock"
import { tripMapPath } from "../lib/car-sofia-routes"
import {
  CAR_MAP_BASEMAPS,
  CAR_MAP_OVERLAY_DEFAULTS,
  carMapBasemapTilesForSelection,
  type CarMapBasemapId,
  type CarMapOverlayToggles,
} from "../lib/car-map-basemaps"
import {
  buildCarSpeedRoutePoints,
  buildSpeedColoredSegmentsFromPath,
  heatPointsFromSpeedRoute,
  speedToColor,
} from "../lib/car-trip-speed-route"
import { useCarTripMapPlayback, type CarTripMapPlaybackController } from "../hooks/useCarTripMapPlayback"
import { useStravaMapTiles } from "../hooks/useStravaMapTiles"
import { stravaLeafletInteraction } from "../lib/strava-map-tiles"
import { cn } from "../lib/utils"
import { CarMapBasemapLayer } from "./CarMapBasemapLayer"
import { CarTripPlaybackVehicleMarker } from "./CarTripPlaybackVehicleMarker"
import { StravaLeafletResize } from "./StravaLeafletResize"

type Props = {
  trip: CarTrip
  className?: string
  height?: number
  fillHeight?: boolean
  /** Basemap + overlay UI on the map (fullscreen chrome supplies its own). */
  floatingChrome?: boolean
  playbackController?: CarTripMapPlaybackController
}

function FitRouteBounds({ positions }: { positions: LatLngExpression[] }) {
  const map = useMap()
  const fittedFor = useRef<string | null>(null)

  useEffect(() => {
    if (positions.length < 2) return
    const key = `${positions.length}|${String(positions[0])}|${String(positions[positions.length - 1])}`
    if (fittedFor.current === key) return
    fittedFor.current = key
    const bounds = L.latLngBounds(positions)
    map.fitBounds(bounds, { padding: [32, 32], maxZoom: 16 })
  }, [map, positions])

  return null
}

function SpeedHeatLayer({ points, visible }: { points: [number, number, number][]; visible: boolean }) {
  const map = useMap()

  useEffect(() => {
    if (!visible || points.length < 2) return
    const layer = L.heatLayer(points, {
      radius: 20,
      blur: 16,
      maxZoom: 17,
      minOpacity: 0.35,
      max: 1,
      gradient: {
        0.1: "#3b82f6",
        0.35: "#22c55e",
        0.55: "#eab308",
        0.75: "#f97316",
        1: "#ef4444",
      },
    })
    layer.addTo(map)
    return () => {
      map.removeLayer(layer)
    }
  }, [map, points, visible])

  return null
}

function formatPlaybackClock(totalSeconds: number) {
  const s = Math.max(0, Math.round(totalSeconds))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${String(r).padStart(2, "0")}`
}

export function CarTripMapAdvanced({
  trip,
  className,
  height = 400,
  fillHeight = false,
  floatingChrome = true,
  playbackController,
}: Props) {
  const defaultTiles = useStravaMapTiles()
  const [basemap, setBasemap] = useState<CarMapBasemapId>("light")
  const [overlays, setOverlays] = useState<CarMapOverlayToggles>(CAR_MAP_OVERLAY_DEFAULTS)
  const [layerOpen, setLayerOpen] = useState(false)

  const mapTile = useMemo(
    () => carMapBasemapTilesForSelection(basemap, defaultTiles),
    [basemap, defaultTiles],
  )

  const path = useMemo(() => tripMapPath(trip), [trip])
  const samples = trip.telemetry ?? []

  const speedPoints = useMemo(
    () => (path.length >= 2 && samples.length > 0 ? buildCarSpeedRoutePoints(path, samples) : []),
    [path, samples],
  )

  const maxSpeed =
    trip.peakSpeedKmh ??
    Math.max(
      10,
      ...samples.map((s) => s.speed_kmh).filter((v): v is number => v != null),
      50,
    )
  const speedSegments = useMemo(
    () =>
      samples.length > 0
        ? buildSpeedColoredSegmentsFromPath(path, samples, maxSpeed)
        : [],
    [path, samples, maxSpeed],
  )

  const routeForPlayback = useMemo(
    () => path.map(([lat, lng]) => ({ lat, lng })),
    [path],
  )

  const internalPlayback = useCarTripMapPlayback(routeForPlayback, samples)
  const playback = playbackController ?? internalPlayback
  const canPlayback = routeForPlayback.length >= 2

  const traveledLatLng = useMemo(
    () => playback.traveledPositions.map((p) => [p.lat, p.lng] as LatLngExpression),
    [playback.traveledPositions],
  )

  const markerLatLng = playback.markerPosition
    ? ([playback.markerPosition.lat, playback.markerPosition.lng] as LatLngExpression)
    : null

  const heatPoints = useMemo(() => heatPointsFromSpeedRoute(speedPoints), [speedPoints])
  const center = (path[0] ?? [42.67, 23.32]) as LatLngExpression
  const interaction = stravaLeafletInteraction(true)
  const shellStyle = fillHeight ? undefined : { height }

  const toggleOverlay = (key: keyof CarMapOverlayToggles) => {
    setOverlays((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  if (path.length < 2) {
    return (
      <div
        className={cn(
          "flex items-center justify-center rounded-xl border border-black/8 bg-black/[0.03] text-[11px] text-black/35 dark:border-white/10 dark:bg-white/[0.03] dark:text-white/35",
          fillHeight && "h-full min-h-[200px]",
          className,
        )}
        style={shellStyle}
      >
        No route geometry for this journey
      </div>
    )
  }

  return (
    <div
      className={cn(
        "car-trip-map-advanced strava-osm-map strava-osm-map--interactive strava-osm-map--playback relative overflow-hidden rounded-xl border border-black/8 dark:border-white/10",
        fillHeight && "h-full min-h-[240px]",
        basemap === "satellite" && "[&_.leaflet-container]:saturate-110",
        basemap !== "satellite" && basemap !== "voyager" && "[&_.leaflet-container]:saturate-[1.02]",
        className,
      )}
      style={shellStyle}
    >
      <MapContainer
        center={center}
        zoom={14}
        className="size-full"
        style={{ height: "100%", width: "100%" }}
        attributionControl={false}
        {...interaction}
      >
        <CarMapBasemapLayer key={`${basemap}-${mapTile.url}`} url={mapTile.url} subdomains={mapTile.subdomains} />
        <StravaLeafletResize />
        <FitRouteBounds positions={path} />

        {overlays.dimGhostRoute ? (
          <Polyline
            positions={path}
            pathOptions={{ color: "#737373", weight: 5, opacity: 0.28, lineCap: "round", lineJoin: "round" }}
          />
        ) : null}

        {overlays.speedRoute && speedSegments.length > 0
          ? speedSegments.map((seg, i) => (
              <Polyline
                key={`spd-${i}`}
                positions={seg.positions}
                pathOptions={{
                  color: seg.color,
                  weight: 5,
                  opacity: 0.92,
                  lineCap: "round",
                  lineJoin: "round",
                }}
              />
            ))
          : overlays.speedRoute ? (
              <Polyline
                positions={path}
                pathOptions={{ color: "#0a0a0a", weight: 4, opacity: 0.88, lineCap: "round", lineJoin: "round" }}
              />
            ) : null}

        <SpeedHeatLayer points={heatPoints} visible={overlays.speedHeat} />

        {canPlayback ? (
          <>
            {traveledLatLng.length >= 2 ? (
              <Polyline
                positions={traveledLatLng}
                pathOptions={{ color: "#fff", weight: 3, opacity: 0.85, lineCap: "round" }}
              />
            ) : null}
            {markerLatLng ? (
              <CarTripPlaybackVehicleMarker
                position={markerLatLng}
                bearingDeg={playback.markerBearing}
                fillColor={speedToColor(playback.liveSample?.speed_kmh ?? 0, maxSpeed)}
              />
            ) : null}
          </>
        ) : null}

        {overlays.markers ? (
          <>
            <CircleMarker
              center={path[0]}
              radius={7}
              pathOptions={{ color: "#fff", weight: 2, fillColor: "#16a34a", fillOpacity: 1 }}
            />
            <CircleMarker
              center={path[path.length - 1]}
              radius={6}
              pathOptions={{ color: "#fff", weight: 2, fillColor: "#dc2626", fillOpacity: 1 }}
            />
          </>
        ) : null}
      </MapContainer>

      {floatingChrome ? (
        <>
          <div className="pointer-events-none absolute left-2 top-2 z-[500] flex flex-col gap-2">
            <div className="pointer-events-auto relative">
              <button
                type="button"
                className="car-trip-map-layer-btn"
                onClick={() => setLayerOpen((v) => !v)}
                aria-expanded={layerOpen}
                aria-label="Map layers"
              >
                <Layers className="size-3.5" aria-hidden />
                <span className="text-[11px] font-semibold">Layers</span>
              </button>
              {layerOpen ? (
                <div
                  className="car-trip-map-layer-panel mt-1.5 w-52 rounded-xl border border-black/10 bg-white/95 p-2 shadow-lg dark:border-white/12 dark:bg-[#1a1a1a]/95"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <p className="px-1 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-black/40 dark:text-white/40">
                    Basemap
                  </p>
                  <div className="grid grid-cols-2 gap-1">
                    {CAR_MAP_BASEMAPS.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setBasemap(b.id)}
                        className={cn(
                          "flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-[11px] font-medium",
                          basemap === b.id
                            ? "bg-black/8 text-black/85 dark:bg-white/12 dark:text-white/90"
                            : "text-black/55 hover:bg-black/[0.04] dark:text-white/55 dark:hover:bg-white/[0.06]",
                        )}
                      >
                        <span className="size-3 shrink-0 rounded-sm border border-black/10" style={{ background: b.swatch }} />
                        {b.label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 px-1 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-black/40 dark:text-white/40">
                    Overlays
                  </p>
                  <ul className="space-y-0.5 text-[11px]">
                    {(
                      [
                        ["speedRoute", "Speed-colored route"],
                        ["speedHeat", "Speed heatmap"],
                        ["markers", "Start / end"],
                        ["dimGhostRoute", "Dim full path"],
                      ] as const
                    ).map(([key, label]) => (
                      <li key={key}>
                        <label className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-black/[0.03] dark:hover:bg-white/[0.05]">
                          <input
                            type="checkbox"
                            checked={overlays[key]}
                            onChange={() => toggleOverlay(key)}
                            className="size-3.5 rounded border-black/20"
                          />
                          <span className="text-black/70 dark:text-white/75">{label}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
            <div className="pointer-events-auto rounded-lg border border-black/10 bg-white/92 px-2 py-1.5 shadow dark:border-white/12 dark:bg-[#1a1a1a]/92">
              <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-black/40 dark:text-white/40">Speed</p>
              <div
                className="mt-1 h-1.5 w-28 rounded-full"
                style={{
                  background: `linear-gradient(90deg, ${speedToColor(0, maxSpeed)}, ${speedToColor(maxSpeed * 0.5, maxSpeed)}, ${speedToColor(maxSpeed, maxSpeed)})`,
                }}
              />
              <div className="mt-0.5 flex justify-between text-[9px] tabular-nums text-black/45 dark:text-white/45">
                <span>0</span>
                <span>{Math.round(maxSpeed)} km/h</span>
              </div>
            </div>
          </div>
        </>
      ) : null}

      {canPlayback ? (
        <div
          className="strava-route-playback absolute inset-x-0 bottom-0 z-[500] flex items-center gap-2 border-t border-black/8 bg-gradient-to-t from-black/60 via-black/45 to-transparent px-2.5 pb-2 pt-6 dark:border-white/10"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="strava-route-playback__btn"
            onClick={playback.toggle}
            aria-label={playback.playing ? "Pause route playback" : "Play route playback"}
          >
            {playback.playing ? (
              <Pause className="size-3.5" aria-hidden />
            ) : (
              <Play className="size-3.5" aria-hidden />
            )}
          </button>
          <button
            type="button"
            className="strava-route-playback__btn"
            onClick={playback.reset}
            aria-label="Restart route playback"
          >
            <RotateCcw className="size-3.5" aria-hidden />
          </button>
          <button
            type="button"
            className="strava-route-playback__speed"
            onClick={playback.cycleSpeed}
            aria-label={`Playback speed ${playback.speed}x`}
          >
            {playback.speed}x
          </button>
          <input
            type="range"
            min={0}
            max={1000}
            value={Math.round(playback.progress * 1000)}
            onChange={(e) => playback.seek(Number(e.target.value) / 1000)}
            className="strava-route-playback__scrub min-w-0 flex-1"
            aria-label="Route playback progress"
          />
          <span className="shrink-0 text-[10px] font-medium tabular-nums text-white/90">
            {formatPlaybackClock(playback.elapsedSeconds)}
            {playback.durationMs > 0 ? ` / ${formatPlaybackClock(playback.durationMs / 1000)}` : null}
          </span>
        </div>
      ) : null}
    </div>
  )
}