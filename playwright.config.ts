import path from "node:path"
import { defineConfig, devices } from "@playwright/test"

const isCi = Boolean(process.env.CI)
const port = isCi ? 4173 : 5173
const baseURL = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: path.join(import.meta.dirname, "e2e"),
  outputDir: path.join(import.meta.dirname, "test-results", "playwright"),
  fullyParallel: true,
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  workers: isCi ? 2 : undefined,
  reporter: isCi ? "github" : "list",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "mobile-chrome",
      use: { ...devices["Pixel 7"] },
    },
  ],
  webServer: {
    command: isCi
      ? "npm run preview -- --host 127.0.0.1 --port 4173 --strictPort"
      : "npm run dev:web",
    url: baseURL,
    reuseExistingServer: !isCi,
    timeout: 120_000,
  },
})