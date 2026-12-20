import path from "node:path"
import { defineConfig, mergeConfig } from "vitest/config"
import viteConfig from "./vite.config"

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

const testAliases = {
  resolve: {
    alias: [
      { find: /^three$/, replacement: path.resolve("src/mobile-stubs/three-shim.ts") },
      {
        find: /^three\/addons\//,
        replacement: path.resolve("src/mobile-stubs/three-addon-shim.ts"),
      },
      {
        find: path.resolve("src/lib/apartment-scene.ts"),
        replacement: path.resolve("src/mobile-stubs/apartment-scene-stub.ts"),
      },
      {
        find: path.resolve("src/lib/car-scene.ts"),
        replacement: path.resolve("src/mobile-stubs/car-scene-stub.ts"),
      },
      {
        find: path.resolve("src/lib/car-glb-model.ts"),
        replacement: path.resolve("src/mobile-stubs/car-glb-model-stub.ts"),
      },
      {
        find: path.resolve("src/lib/car-model-loader.ts"),
        replacement: path.resolve("src/mobile-stubs/car-model-loader-stub.ts"),
      },
    ],
  },
}

export default mergeConfig(
  mergeConfig(viteConfig, testAliases),
  defineConfig({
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
            include: ["tests/hooks/**/*.test.{ts,tsx}", "tests/dom/**/*.test.{ts,tsx}"],
          },
        },
        {
          test: {
            name: "components",
            environment: "jsdom",
            setupFiles: ["./tests/setup.ts", "./tests/components/setup.ts"],
            include: ["tests/components/**/*.test.{ts,tsx}"],
            testTimeout: 30_000,
            hookTimeout: 30_000,
          },
        },
      ],
    },
  }),
)