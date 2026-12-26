/**
 * Bring hosted Postgres in sync with everything the Notch app expects:
 * - electron/db.cjs migrations (v1–v9)
 * - docs/supabase-people.sql
 * - docs/supabase-health.sql
 * - docs/supabase-clerk-rls.sql
 *
 * Usage: node scripts/apply-all-supabase.mjs
 */
import { spawn } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

function run(script) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(root, "scripts", script)], {
      cwd: root,
      stdio: "inherit",
      env: process.env,
    })
    child.on("error", reject)
    child.on("exit", (code) => {
      if (code === 0) resolve()
      else reject(new Error(`${script} exited with ${code}`))
    })
  })
}

await run("run-migrations-and-rls.mjs")
await run("apply-supabase-people.mjs")
await run("apply-supabase-health.mjs")
await run("verify-db-schema.mjs")
console.log("All Supabase / Postgres schema steps finished.")