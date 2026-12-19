/**
 * Integration hooks start from idle snapshots (`configured: false`). Avoid flashing
 * setup UI until the first status fetch has finished.
 */
export function shouldShowIntegrationSetup(
  configured: boolean,
  loading?: boolean,
): boolean {
  return !configured && loading !== true
}

/** Desktop skeleton while loading and we do not yet have data worth rendering. */
export function shouldShowIntegrationBootSkeleton(
  desktop: boolean,
  loading: boolean | undefined,
  hasDisplayData: boolean,
): boolean {
  return desktop && loading === true && !hasDisplayData
}