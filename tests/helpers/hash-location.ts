/** Set `window.location.hash` for route parser tests (jsdom). */
export function setLocationHash(hash: string) {
  window.location.hash = hash.startsWith("#") ? hash : `#${hash}`
}

export function clearLocationHash() {
  window.location.hash = ""
}