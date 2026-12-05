export function clerkPublishableKey(): string {
  return import.meta.env.VITE_CLERK_PUBLISHABLE_KEY?.trim() ?? ""
}

export function isClerkConfigured(): boolean {
  return Boolean(clerkPublishableKey())
}