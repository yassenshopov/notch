import { ClerkProvider } from "@clerk/react"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import App from "./App"
import { hydrateSettings } from "./config/settings-store"
import { clerkPublishableKey } from "./lib/clerk-config"
import { ClerkSupabaseBridge } from "./lib/clerk-supabase"
import "./index.css"

async function boot() {
  await hydrateSettings()
  const publishableKey = clerkPublishableKey()
  const app = <App />

  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      {publishableKey ? (
        <ClerkProvider publishableKey={publishableKey} afterSignOutUrl="/">
          <ClerkSupabaseBridge />
          {app}
        </ClerkProvider>
      ) : (
        app
      )}
    </StrictMode>,
  )
}

void boot()