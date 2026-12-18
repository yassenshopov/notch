/** Display initials when a remote guest photo is unavailable. */
export function calendarGuestInitials(name: string | null | undefined, email: string) {
  const trimmed = name?.trim()
  if (trimmed) {
    const parts = trimmed.split(/\s+/).filter(Boolean)
    if (parts.length >= 2) {
      return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase()
    }
    return trimmed.slice(0, 2).toUpperCase()
  }
  const local = email.split("@")[0] ?? email
  return local.slice(0, 2).toUpperCase()
}

export function calendarGuestAvatarUrl(email: string) {
  const normalized = email.trim().toLowerCase()
  if (!normalized || !normalized.includes("@")) return null
  if (normalized.startsWith("notch-title:")) return null
  return `https://unavatar.io/${encodeURIComponent(normalized)}`
}