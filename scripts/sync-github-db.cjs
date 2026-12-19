const path = require("path")
require("dotenv").config({ path: path.join(__dirname, "../.env") })
require("../electron/process-guards.cjs")

const { app } = require("electron")
require("../electron/process-guards.cjs").hardenAgainstElectronDialog()
const { alignNotchUserData } = require("../electron/notch-user-data.cjs")
alignNotchUserData()

const db = require("../electron/db.cjs")
const github = require("../electron/github.cjs")

async function syncWeeklyRepoStacks(insights) {
  const weeklyRolling = await github.weeklyRepoStack({ force: true })
  const weeklyAll = await github.weeklyRepoStack({ force: true, allTime: true })

  const years = [
    ...new Set([
      new Date().getFullYear(),
      ...(insights.years ?? []).map((row) => row.year),
    ]),
  ].sort((a, b) => b - a)

  const weeklyByYear = {}
  for (const year of years) {
    weeklyByYear[year] = await github.weeklyRepoStack({ force: true, year })
  }

  return { weeklyRolling, weeklyAll, weeklyByYear }
}

app
  .whenReady()
  .then(async () => {
    await db.init()

    if (!process.env.GITHUB_TOKEN?.trim() && !process.env.GH_TOKEN?.trim()) {
      console.error("[sync-github-db] missing GITHUB_TOKEN in .env")
      app.exit(1)
      return
    }

    const [status, insights, inbox] = await Promise.all([
      github.status({ force: true }),
      github.activityInsights({ force: true }),
      github.notificationsInbox({ force: true }),
    ])

    const { weeklyRolling, weeklyAll, weeklyByYear } = await syncWeeklyRepoStacks(insights)

    let snapshotCount = 0
    let weeklyStackKinds = 0
    if (db.isConfigured() && status.login) {
      const sql = db.getSql()
      if (sql) {
        const rows = await sql`
          SELECT COUNT(*)::int AS n
          FROM github_snapshots
          WHERE login = ${status.login}
        `
        snapshotCount = rows?.[0]?.n ?? 0
        const stackRows = await sql`
          SELECT kind
          FROM github_snapshots
          WHERE login = ${status.login} AND kind LIKE 'weekly_repo_stack%'
        `
        weeklyStackKinds = stackRows?.length ?? 0
      }
    }

    console.log(
      JSON.stringify(
        {
          login: status.login,
          connected: status.connected,
          contributionsTotal: status.contributions?.total ?? null,
          insightYears: insights.years?.length ?? 0,
          weeklyWeeks: weeklyRolling.weeks?.length ?? 0,
          weeklyAllWeeks: weeklyAll.weeks?.length ?? 0,
          weeklyYearStacks: Object.fromEntries(
            Object.entries(weeklyByYear).map(([year, stack]) => [year, stack.weeks?.length ?? 0]),
          ),
          weeklyStackDbKinds: weeklyStackKinds,
          notifications: inbox.items?.length ?? 0,
          dbSnapshots: snapshotCount,
        },
        null,
        2,
      ),
    )

    app.exit(status.connected ? 0 : 1)
  })
  .catch((err) => {
    console.error(err)
    app.exit(1)
  })