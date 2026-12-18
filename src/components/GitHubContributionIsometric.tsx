import { motion } from "motion/react"
import { useMemo } from "react"
import type { GitHubContributionWeek } from "../lib/github"
import { buildIsoWeekColumns } from "../lib/github-contribution-columns"
import { contributionLevel, maxContributionCount } from "../lib/github"
import { heatmapLevelColor, resolveGitHubHeatmapPalette } from "../lib/github-heatmap-palettes"
import { cn } from "../lib/utils"
import { useTheme } from "../hooks/useTheme"
import { useSettings } from "../config/settings-store"

type Props = {
  weeks: GitHubContributionWeek[]
  weekLimit?: number
  className?: string
  heatmapPalette?: string
  maxHeight?: string
  highlightedDate?: string | null
  /** Shared max for pillar height & levels when comparing multiple calendars (e.g. all-time years). */
  scaleMaxCount?: number
}

const TILE_W = 11
const TILE_D = 7
const MAX_LIFT = 34
const ACTIVE_LIFT_MIN = 6
const HOVER_LIFT_BOOST = 9
const DIM_OPACITY = 0.2

const NOTCH_EASE = [0.32, 0.72, 0, 1] as const

const skylineFade = { duration: 0.48, ease: NOTCH_EASE }
const skylineLift = { type: "spring" as const, stiffness: 320, damping: 28, mass: 0.9 }
const skylineFill = { duration: 0.42, ease: NOTCH_EASE }

/** Opaque fills for monochrome rgba heatmap cells (2D graph uses alpha). */
const CLASSIC_ISO_LIGHT = ["#ebedf0", "#bdbdbd", "#8a8a8a", "#5a5a5a", "#333333"] as const
const CLASSIC_ISO_DARK = ["#21262d", "#3d444d", "#545d68", "#6e7681", "#8b949e"] as const

const ISO_TILE_LIGHT = "#ebedf0"
const ISO_TILE_DARK = "#21262d"

function footprintCenter(c: number, r: number) {
  return {
    x: (c - r) * (TILE_W / 2),
    y: (c + r) * (TILE_D / 2),
  }
}

function tileCorners(cx: number, cy: number) {
  return {
    north: { x: cx, y: cy - TILE_D / 2 },
    east: { x: cx + TILE_W / 2, y: cy },
    south: { x: cx, y: cy + TILE_D / 2 },
    west: { x: cx - TILE_W / 2, y: cy },
  }
}

function poly(points: { x: number; y: number }[]) {
  return points.map((p) => `${p.x},${p.y}`).join(" ")
}

function shadeHex(hex: string, amount: number) {
  const raw = hex.replace("#", "").slice(0, 6)
  if (raw.length !== 6) return hex
  const n = Number.parseInt(raw, 16)
  const r = Math.max(0, ((n >> 16) & 255) - amount)
  const g = Math.max(0, ((n >> 8) & 255) - amount)
  const b = Math.max(0, (n & 255) - amount)
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`
}

function lightenHex(hex: string, amount: number) {
  const raw = hex.replace("#", "").slice(0, 6)
  if (raw.length !== 6) return hex
  const n = Number.parseInt(raw, 16)
  const r = Math.min(255, ((n >> 16) & 255) + amount)
  const g = Math.min(255, ((n >> 8) & 255) + amount)
  const b = Math.min(255, (n & 255) + amount)
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`
}

function isoOpaqueTop(level: 0 | 1 | 2 | 3 | 4, paletteId: string, dark: boolean) {
  const raw = heatmapLevelColor(level, paletteId, dark)
  if (raw.startsWith("rgba")) {
    return (dark ? CLASSIC_ISO_DARK : CLASSIC_ISO_LIGHT)[level]
  }
  return raw
}

function isoPillarFills(level: 0 | 1 | 2 | 3 | 4, paletteId: string, dark: boolean, vivid = false) {
  const tile = dark ? ISO_TILE_DARK : ISO_TILE_LIGHT
  const levelForColor =
    vivid && level > 0 ? (Math.min(4, level + 1) as 0 | 1 | 2 | 3 | 4) : level
  if (level === 0) {
    const top = isoOpaqueTop(0, paletteId, dark)
    const vividTop = vivid ? lightenHex(top, dark ? 14 : 10) : top
    return { base: vividTop, top: vividTop, front: vividTop, side: vividTop }
  }
  const top = isoOpaqueTop(levelForColor, paletteId, dark)
  const vividTop = vivid ? lightenHex(top, dark ? 18 : 14) : top
  return {
    base: tile,
    top: vividTop,
    front: vivid ? lightenHex(shadeHex(vividTop, dark ? 22 : 32), 8) : shadeHex(top, dark ? 22 : 32),
    side: vivid ? lightenHex(shadeHex(vividTop, dark ? 12 : 18), 6) : shadeHex(top, dark ? 12 : 18),
  }
}

type PillarMeta = {
  date: string
  order: number
  count: number
  level: 0 | 1 | 2 | 3 | 4
  cx: number
  cy: number
  baseLift: number
}

function pillarFaces(cx: number, cy: number, lift: number) {
  const base = tileCorners(cx, cy)
  const baseFace = poly([base.north, base.east, base.south, base.west])
  if (lift <= 0) {
    return { baseFace, hasBody: false as const, topFace: "", frontFace: "", sideFace: "" }
  }
  const topCorners = tileCorners(cx, cy - lift)
  return {
    baseFace,
    hasBody: true as const,
    topFace: poly([topCorners.north, topCorners.east, topCorners.south, topCorners.west]),
    frontFace: poly([base.south, base.west, topCorners.west, topCorners.south]),
    sideFace: poly([base.east, base.south, topCorners.south, topCorners.east]),
  }
}

export function GitHubContributionIsometric({
  weeks,
  weekLimit,
  className,
  heatmapPalette,
  maxHeight = "min(46vh, 400px)",
  highlightedDate = null,
  scaleMaxCount,
}: Props) {
  const dark = useTheme()
  const settings = useSettings()
  const paletteId = heatmapPalette ?? resolveGitHubHeatmapPalette(settings.github.heatmapPalette)
  const dimOthers = Boolean(highlightedDate)

  const { pillars, viewBox } = useMemo(() => {
    const limit =
      weekLimit == null || !Number.isFinite(weekLimit)
        ? 53
        : Math.min(weekLimit, buildIsoWeekColumns(weeks, Number.POSITIVE_INFINITY).length)
    const columns = buildIsoWeekColumns(weeks, limit)
    const maxCount = Math.max(1, scaleMaxCount ?? maxContributionCount(weeks))
    const items: PillarMeta[] = []
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity

    const trackLift = (cx: number, cy: number, lift: number) => {
      const base = tileCorners(cx, cy)
      const topCorners = tileCorners(cx, cy - lift)
      for (const p of [
        base.north,
        base.east,
        base.south,
        base.west,
        topCorners.north,
        topCorners.east,
        topCorners.south,
        topCorners.west,
      ]) {
        minX = Math.min(minX, p.x)
        minY = Math.min(minY, p.y)
        maxX = Math.max(maxX, p.x)
        maxY = Math.max(maxY, p.y)
      }
    }

    for (let c = 0; c < columns.length; c += 1) {
      for (let r = 0; r < columns[c].length; r += 1) {
        const day = columns[c][r]
        const count = day?.count ?? 0
        const level = contributionLevel(count, maxCount)
        const baseLift =
          count > 0
            ? ACTIVE_LIFT_MIN + (count / Math.max(1, maxCount)) * MAX_LIFT
            : 0
        const { x: cx, y: cy } = footprintCenter(c, r)
        trackLift(cx, cy, baseLift + HOVER_LIFT_BOOST)
        items.push({
          date: day?.date || `${c}-${r}`,
          order: c + r,
          count,
          level,
          cx,
          cy,
          baseLift,
        })
      }
    }

    const pad = 12
    const vb =
      items.length && minX < Infinity
        ? `${minX - pad} ${minY - pad} ${maxX - minX + pad * 2} ${maxY - minY + pad * 2}`
        : "0 0 100 100"

    items.sort((a, b) => a.order - b.order)
    return { pillars: items, viewBox: vb }
  }, [weeks, weekLimit, scaleMaxCount])

  return (
    <div
      className={cn("flex w-full justify-center", className)}
      aria-label="Isometric contribution skyline"
      role="img"
    >
      <svg
        viewBox={viewBox}
        className="h-auto w-full max-w-[min(100%,920px)]"
        style={{ maxHeight }}
        preserveAspectRatio="xMidYMid meet"
      >
        {pillars.map((p) => {
          const active = Boolean(highlightedDate) && p.date === highlightedDate
          const opacity = !dimOthers ? 1 : active ? 1 : DIM_OPACITY
          const faces = pillarFaces(p.cx, p.cy, p.baseLift)
          const rest = isoPillarFills(p.level, paletteId, dark, false)
          const vivid = isoPillarFills(p.level, paletteId, dark, true)
          return (
            <motion.g
              key={p.date}
              animate={{ opacity }}
              transition={skylineFade}
              style={{ opacity }}
            >
              <motion.polygon
                points={faces.baseFace}
                animate={{ fill: active ? vivid.base : rest.base }}
                transition={skylineFill}
              />
              {faces.hasBody ? (
                <motion.g
                  animate={{ y: active ? -HOVER_LIFT_BOOST : 0 }}
                  transition={skylineLift}
                >
                  <motion.polygon
                    points={faces.frontFace}
                    animate={{ fill: active ? vivid.front : rest.front }}
                    transition={skylineFill}
                  />
                  <motion.polygon
                    points={faces.sideFace}
                    animate={{ fill: active ? vivid.side : rest.side }}
                    transition={skylineFill}
                  />
                  <motion.polygon
                    points={faces.topFace}
                    animate={{ fill: active ? vivid.top : rest.top }}
                    transition={skylineFill}
                  />
                </motion.g>
              ) : null}
            </motion.g>
          )
        })}
      </svg>
    </div>
  )
}