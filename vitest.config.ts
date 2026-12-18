import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

const coverage = {
  provider: "v8" as const,
  all: false,
  reporter: ["text", "json-summary"] as const,
  thresholds: {
    lines: 55,
    functions: 50,
    branches: 45,
    statements: 55,
  },
}

export default defineConfig({
  plugins: [react()],
  test: {
    projects: [
      {
        test: {
          name: "unit",
          environment: "node",
          setupFiles: ["./tests/setup.ts"],
          include: ["tests/unit/**/*.test.ts", "tests/electron/**/*.test.ts"],
          coverage,
        },
      },
      {
        test: {
          name: "dom",
          environment: "jsdom",
          setupFiles: ["./tests/setup.ts"],
          include: ["tests/hooks/**/*.test.{ts,tsx}"],
        },
      },
    ],
  },
})