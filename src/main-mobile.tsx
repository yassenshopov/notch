import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import AppMobile from "./AppMobile"
import { hydrateSettings } from "./config/settings-store"
import { clerkPublishableKey } from "./lib/clerk-config"
import { ClerkRoot } from "./components/ClerkRoot"
import { ClerkSupabaseBridge } from "./lib/clerk-supabase"
import { initAndroidShell } from "./lib/platform/mobile-shell"
import "./index.css"

async function boot() {
  await hydrateSettings()
  await initAndroidShell()
  const publishableKey = clerkPublishableKey()
  const app = <AppMobile />

  const tree = publishableKey ? (
    <ClerkRoot publishableKey={publishableKey}>
      <ClerkSupabaseBridge />
      {app}
    </ClerkRoot>
  ) : (
    app
  )

  createRoot(document.getElementById("root")!).render(<StrictMode>{tree}</StrictMode>)
}

void boot()