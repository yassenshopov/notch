import { readdirSync, readFileSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"
import { LIB_COVERAGE_ALLOWLIST } from "./lib-coverage-allowlist"

const REPO_ROOT = join(import.meta.dirname, "../..")
const LIB_DIR = join(REPO_ROOT, "src/lib")
const TESTS_DIR = join(REPO_ROOT, "tests")

const IMPORT_RE =
  /from\s+["'](?:\.\.\/)+src\/lib\/([^"']+)["']|from\s+["']@\/lib\/([^"']+)["']/g

function walkTsFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkTsFiles(full))
    else if (entry.name.endsWith(".ts")) out.push(full)
  }
  return out
}

function libModulesOnDisk(): string[] {
  return walkTsFiles(LIB_DIR).map((abs) => relative(LIB_DIR, abs).replace(/\\/g, "/"))
}

function modulesReferencedByTests(): Set<string> {
  const referenced = new Set<string>()
  const testRoots = ["unit", "hooks", "electron", "dom", "fixtures"]
  for (const root of testRoots) {
    const dir = join(TESTS_DIR, root)
    let files: string[] = []
    try {
      files = walkTsFiles(dir)
    } catch {
      continue
    }
    for (const file of files) {
      if (file.endsWith("lib-coverage-allowlist.ts") || file.endsWith("lib-coverage.test.ts")) {
        continue
      }
      const text = readFileSync(file, "utf8")
      for (const match of text.matchAll(IMPORT_RE)) {
        const mod = (match[1] ?? match[2])!.replace(/\.ts$/, "")
        referenced.add(mod.endsWith(".tsx") ? mod : `${mod}.ts`.replace(/\.ts\.ts$/, ".ts"))
        referenced.add(mod.includes(".") ? mod : `${mod}.ts`)
      }
      // Also match imports without .ts suffix in path
      const bare = [...text.matchAll(/from\s+["'](?:\.\.\/)+src\/lib\/([^"']+)["']/g)]
      for (const m of bare) {
        let mod = m[1]!
        if (!mod.endsWith(".ts")) mod = `${mod}.ts`
        referenced.add(mod)
      }
    }
  }
  return referenced
}

describe("lib module coverage manifest", () => {
  it("every src/lib module is imported by a test or explicitly allowlisted", () => {
    const onDisk = libModulesOnDisk()
    const referenced = modulesReferencedByTests()
    const missing: string[] = []

    for (const mod of onDisk) {
      if (LIB_COVERAGE_ALLOWLIST.has(mod)) continue
      const withoutExt = mod.replace(/\.ts$/, "")
      const hit =
        referenced.has(mod) ||
        referenced.has(withoutExt) ||
        referenced.has(`${withoutExt}/index.ts`)
      if (!hit) missing.push(mod)
    }

    expect(
      missing.sort(),
      `Add tests that import these modules, or allowlist with justification:\n${missing.join("\n")}`,
    ).toEqual([])
  })

  it("allowlist entries correspond to real files", () => {
    const onDisk = new Set(libModulesOnDisk())
    const stale = [...LIB_COVERAGE_ALLOWLIST].filter((m) => !onDisk.has(m))
    expect(stale, `Remove stale allowlist entries: ${stale.join(", ")}`).toEqual([])
  })
})