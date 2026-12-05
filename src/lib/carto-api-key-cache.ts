/** Renderer cache after main-process fetch (see useStravaMapTiles). */
let cachedCartoApiKey = ""

export function readCartoApiKey(): string {
  return import.meta.env.VITE_CARTO_API_KEY?.trim() || cachedCartoApiKey
}

export function writeCartoApiKeyCache(key: string) {
  cachedCartoApiKey = key.trim()
}