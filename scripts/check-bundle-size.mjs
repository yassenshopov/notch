import fs from "node:fs"
import path from "node:path"

const DIST = path.resolve("dist/assets")
const MAX_THREE_KB = 720
/** Minified main entry — keep headroom under prior ~1812 kB baseline after splits */
const MAX_INDEX_KB = 1650
const MAX_CLERK_KB = 580

let failed = false

function checkMax(name, pattern, maxKb) {
  const files = fs.readdirSync(DIST).filter((f) => pattern.test(f))
  for (const file of files) {
    const kb = fs.statSync(path.join(DIST, file)).size / 1024
    if (kb > maxKb) {
      console.error(`[bundle] ${file} is ${kb.toFixed(0)} kB (limit ${maxKb} kB)`)
      failed = true
    }
  }
  if (files.length) {
    console.info(`[bundle] ${name} within limit (${files.length} chunk(s))`)
  }
}

checkMax("three", /^three-.*\.js$/, MAX_THREE_KB)
checkMax("index entry", /^index-.*\.js$/, MAX_INDEX_KB)
checkMax("clerk-supabase", /^clerk-supabase-.*\.js$/, MAX_CLERK_KB)

if (failed) process.exit(1)
console.info("[bundle] size checks passed")