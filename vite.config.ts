import fs from "node:fs"
import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

const mobileBuild = process.env.NOTCH_ANDROID === "1"

/** leaflet.heat expects the global `L`; ensure it exists when that legacy script runs. */
function leafletHeatGlobalL() {
  return {
    name: "leaflet-heat-global-l",
    transform(code: string, id: string) {
      if (!id.includes("leaflet.heat")) return null
      return {
        code: `import L from "leaflet";\n(globalThis.L ??= L);\n${code}`,
        map: null,
      }
    },
  }
}

function mobileAssetStubs(isMobile: boolean) {
  const root = path.resolve(".")
  const stub = (rel: string) => path.join(root, rel)
  return {
    name: "mobile-asset-stubs",
    enforce: "pre" as const,
    resolveId(source: string, importer: string | undefined) {
      if (!isMobile) return null
      const norm = source.replace(/\\/g, "/")
      const imp = importer?.replace(/\\/g, "/") ?? ""
      if (imp.includes("NotchActivePanel")) {
        const lazyStubs: Record<string, string> = {
          "./ApartmentPanel": "src/components/mobile/stubs/apartment-stub.tsx",
          "./PacmanPanel": "src/components/mobile/stubs/pacman-stub.tsx",
        }
        if (lazyStubs[source]) return stub(lazyStubs[source])
      }
      if (imp.includes("CarPanel") && source === "./CarModelViewer") {
        return stub("src/components/mobile/stubs/car-model-stub.tsx")
      }
      if (norm.startsWith("three/addons/")) {
        return stub("src/mobile-stubs/three-addon-shim.ts")
      }
      if (norm === "three") {
        return stub("src/mobile-stubs/three-shim.ts")
      }
      if (norm.includes("lib/apartment-scene")) {
        return stub("src/mobile-stubs/apartment-scene-stub.ts")
      }
      if (norm.includes("lib/car-glb-model")) {
        return stub("src/mobile-stubs/car-glb-model-stub.ts")
      }
      if (norm.includes("lib/car-model-loader")) {
        return stub("src/mobile-stubs/car-model-loader-stub.ts")
      }
      if (norm.includes("lib/car-scene")) {
        return stub("src/mobile-stubs/car-scene-stub.ts")
      }
      return null
    },
  }
}

function notchBuildMeta(isMobile: boolean) {
  return {
    name: "notch-build-meta",
    closeBundle() {
      const outDir = path.resolve("dist")
      const pkg = JSON.parse(fs.readFileSync(path.resolve("package.json"), "utf8"))
      fs.writeFileSync(
        path.join(outDir, "build-meta.json"),
        JSON.stringify(
          {
            builtAt: new Date().toISOString(),
            version: pkg.version ?? "0.0.0",
            target: isMobile ? "android" : "default",
          },
          null,
          2,
        ),
      )
      if (isMobile) {
        const mobileHtml = path.join(outDir, "index.mobile.html")
        const indexHtml = path.join(outDir, "index.html")
        if (fs.existsSync(mobileHtml)) {
          fs.copyFileSync(mobileHtml, indexHtml)
        }
      }
    },
  }
}

export default defineConfig({
  /** Reuse NEXT_PUBLIC_* from .env (same values as VITE_SUPABASE_* for Capacitor builds). */
  envPrefix: ["VITE_", "NEXT_PUBLIC_"],
  define: {
    __NOTCH_MOBILE_BUILD__: JSON.stringify(mobileBuild),
  },
  plugins: [
    react(),
    tailwindcss(),
    leafletHeatGlobalL(),
    mobileAssetStubs(mobileBuild),
    notchBuildMeta(mobileBuild),
  ],
  resolve: {
    dedupe: ["@clerk/react", "@clerk/shared", "react", "react-dom"],
    alias: [
      {
        find: "@notch/vehicle",
        replacement: path.resolve("capacitor-plugins/notch-vehicle/src/index.ts"),
      },
      ...(mobileBuild
        ? [
            {
              find: path.resolve("src/components/ApartmentPanel.tsx"),
              replacement: path.resolve("src/components/mobile/stubs/apartment-stub.tsx"),
            },
            {
              find: path.resolve("src/components/PacmanPanel.tsx"),
              replacement: path.resolve("src/components/mobile/stubs/pacman-stub.tsx"),
            },
            {
              find: path.resolve("src/components/CarModelViewer.tsx"),
              replacement: path.resolve("src/components/mobile/stubs/car-model-stub.tsx"),
            },
          ]
        : []),
    ],
  },
  base: "./",
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: mobileBuild ? path.resolve("index.mobile.html") : path.resolve("index.html"),
      output: {
        manualChunks(id) {
          if (mobileBuild) return undefined
          if (!id.includes("node_modules")) return undefined
          if (id.includes("@react-three")) return "react-three"
          if (id.includes("three/examples") || id.includes("three/addons")) {
            return "three-addons"
          }
          if (id.includes("three")) return "three"
          if (id.includes("/leaflet/") || id.includes("leaflet.heat")) return "leaflet"
          if (id.includes("motion")) return "motion"
          if (id.includes("lucide-react")) return "icons"
          return undefined
        },
      },
    },
  },
})
