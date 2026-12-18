import type { ComponentType } from "react"

export async function loadCountryFlagComponent(code: string) {
  const upper = code.trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(upper)) return null
  try {
    const mod = await import(`country-flag-icons/react/3x2/${upper}/index.js`)
    return (mod.default as ComponentType<{ className?: string }>) ?? null
  } catch {
    return null
  }
}