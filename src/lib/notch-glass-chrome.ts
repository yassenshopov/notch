import type { CSSProperties } from "react"

export function notchUsesGlassSurface(_albumThemed: boolean) {
  return false
}

/** Opaque shell fill (no frosted glass). */
export function notchShellFill(
  _dark: boolean,
  _albumThemed: boolean,
  solidFill: string,
): string {
  return solidFill
}

/** Unused while glass surface is off; kept for a stable API. */
export function notchShellGlassExtras(_dark: boolean): CSSProperties {
  return {}
}