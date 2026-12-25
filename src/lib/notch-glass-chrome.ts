import type { CSSProperties } from "react"

export function notchUsesGlassSurface(albumThemed: boolean) {
  return !albumThemed
}

/** Fill for the shell; album art keeps a solid tint, otherwise frosted glass. */
export function notchShellFill(
  dark: boolean,
  albumThemed: boolean,
  solidFill: string,
): string {
  if (albumThemed) return solidFill
  return dark ? "rgba(20, 20, 22, 0.58)" : "rgba(255, 255, 255, 0.52)"
}

/** Backdrop, hairline border, and tight elevation (avoid wide-spread shadows). */
export function notchShellGlassExtras(dark: boolean): CSSProperties {
  return {
    backdropFilter: "blur(22px) saturate(1.4)",
    WebkitBackdropFilter: "blur(22px) saturate(1.4)",
    border: dark
      ? "1px solid rgba(255, 255, 255, 0.14)"
      : "1px solid rgba(255, 255, 255, 0.68)",
    boxShadow: dark
      ? "0 1px 2px rgba(0,0,0,0.5), 0 3px 10px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.09)"
      : "0 1px 2px rgba(0,0,0,0.07), 0 3px 10px rgba(0,0,0,0.05), inset 0 1px 0 rgba(255,255,255,0.82)",
  }
}