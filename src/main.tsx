import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import App from "./App"
import { hydrateSettings } from "./config/settings-store"
import { initAndroidShell } from "./lib/platform/mobile-shell"
import { clerkPublishableKey } from "./lib/clerk-config"
import { ClerkRoot } from "./components/ClerkRoot"
import { ClerkSupabaseBridge } from "./lib/clerk-supabase"
import { PeopleProvider } from "./context/PeopleContext"
import "./index.css"

async function boot() {
  await hydrateSettings()
  await initAndroidShell()
  const publishableKey = clerkPublishableKey()
  const app = <App />

  const tree = publishableKey ? (
    <ClerkRoot publishableKey={publishableKey}>
      <ClerkSupabaseBridge />
      <PeopleProvider>{app}</PeopleProvider>
    </ClerkRoot>
  ) : (
    <PeopleProvider>{app}</PeopleProvider>
  )

  createRoot(document.getElementById("root")!).render(<StrictMode>{tree}</StrictMode>)
}

void boot()