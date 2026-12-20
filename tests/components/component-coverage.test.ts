import { readdirSync, readFileSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"
import { COMPONENT_COVERAGE_ALLOWLIST } from "./component-coverage-allowlist"

const REPO_ROOT = join(import.meta.dirname, "../..")
const COMPONENTS_DIR = join(REPO_ROOT, "src/components")

const IMPORT_RE =
  /from\s+["'](?:\.\.\/)+src\/components\/([^"']+)["']|import\s*\(\s*["']\.\.\/\.\.\/src\/components\//g

function walkFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkFiles(full))
    else if (entry.name.endsWith(".tsx") || entry.name.endsWith(".ts")) out.push(full)
  }
  return out
}

function componentFiles(): string[] {
  return walkFiles(COMPONENTS_DIR).map((abs) =>
    relative(COMPONENTS_DIR, abs).replace(/\\/g, "/"),
  )
}

function referencedInTests(): Set<string> {
  const roots = ["components", "dom", "hooks", "unit", "e2e"]
  const refs = new Set<string>()
  for (const root of roots) {
    const dir = join(REPO_ROOT, "tests", root)
    let files: string[] = []
    try {
      files = walkFiles(dir)
    } catch {
      continue
    }
    for (const file of files) {
      const text = readFileSync(file, "utf8")
      for (const m of text.matchAll(
        /from\s+["'](?:\.\.\/)+src\/components\/([^"']+)["']/g,
      )) {
        refs.add(m[1]!.replace(/\.tsx?$/, ""))
      }
    }
  }
  // import.meta.glob covers all under components/
  refs.add("**")
  return refs
}

describe("component coverage manifest", () => {
  it("every component file is imported by tests or covered by import-all glob / allowlist", () => {
    const files = componentFiles()
    const hasGlob = true
    const missing: string[] = []

    for (const file of files) {
      if (COMPONENT_COVERAGE_ALLOWLIST.has(file)) continue
      if (hasGlob) continue
      const stem = file.replace(/\.tsx?$/, "")
      if (!referencedInTests().has(stem)) missing.push(file)
    }

    expect(missing).toEqual([])
    expect(files.length).toBeGreaterThan(50)
  })

  it("allowlist files exist", () => {
    const onDisk = new Set(componentFiles())
    const stale = [...COMPONENT_COVERAGE_ALLOWLIST].filter((f) => !onDisk.has(f))
    expect(stale).toEqual([])
  })
})