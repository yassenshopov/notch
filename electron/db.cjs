const { Pool } = require("pg")

const MIGRATIONS = [
  {
    version: 1,
    statements: [
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      `CREATE TABLE IF NOT EXISTS strava_athlete_sync (
        athlete_id TEXT PRIMARY KEY,
        synced_at BIGINT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      `CREATE TABLE IF NOT EXISTS strava_activities (
        athlete_id TEXT NOT NULL,
        activity_id TEXT NOT NULL,
        payload JSONB NOT NULL,
        start_date TIMESTAMPTZ,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (athlete_id, activity_id)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_strava_activities_athlete_start
        ON strava_activities (athlete_id, start_date DESC)`,
      `CREATE TABLE IF NOT EXISTS strava_heatmap_cache (
        athlete_id TEXT PRIMARY KEY,
        payload JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
    ],
  },
  {
    version: 2,
    statements: [
      `CREATE TABLE IF NOT EXISTS github_account_sync (
        login TEXT PRIMARY KEY,
        synced_at BIGINT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
      `CREATE TABLE IF NOT EXISTS github_snapshots (
        login TEXT NOT NULL,
        kind TEXT NOT NULL,
        payload JSONB NOT NULL,
        synced_at BIGINT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (login, kind)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_github_snapshots_login_kind
        ON github_snapshots (login, kind)`,
    ],
  },
  {
    version: 3,
    statements: [
      `CREATE TABLE IF NOT EXISTS strava_status_snapshot (
        athlete_id TEXT PRIMARY KEY,
        payload JSONB NOT NULL,
        synced_at BIGINT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
    ],
  },
  {
    version: 4,
    statements: [
      `CREATE TABLE IF NOT EXISTS app_kv_snapshots (
        namespace TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'default',
        payload JSONB NOT NULL,
        synced_at BIGINT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (namespace, kind)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_app_kv_snapshots_namespace
        ON app_kv_snapshots (namespace)`,
    ],
  },
  {
    version: 5,
    statements: [
      `CREATE TABLE IF NOT EXISTS spotify_import_runs (
        id SERIAL PRIMARY KEY,
        source_path TEXT NOT NULL,
        started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        finished_at TIMESTAMPTZ,
        files_processed INTEGER NOT NULL DEFAULT 0,
        rows_read INTEGER NOT NULL DEFAULT 0,
        rows_inserted INTEGER NOT NULL DEFAULT 0,
        rows_skipped INTEGER NOT NULL DEFAULT 0,
        error TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS spotify_streams (
        id BIGSERIAL PRIMARY KEY,
        played_at TIMESTAMPTZ NOT NULL,
        ms_played INTEGER NOT NULL DEFAULT 0,
        platform TEXT,
        conn_country TEXT,
        track_uri TEXT,
        track_id TEXT,
        track_name TEXT,
        artist_name TEXT,
        album_name TEXT,
        content_kind TEXT NOT NULL DEFAULT 'audio',
        episode_uri TEXT,
        episode_name TEXT,
        show_name TEXT,
        skipped BOOLEAN,
        shuffle BOOLEAN,
        reason_start TEXT,
        reason_end TEXT,
        source_file TEXT NOT NULL,
        row_hash TEXT NOT NULL UNIQUE
      )`,
      `CREATE INDEX IF NOT EXISTS idx_spotify_streams_played_at
        ON spotify_streams (played_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_spotify_streams_track_id
        ON spotify_streams (track_id)`,
      `CREATE INDEX IF NOT EXISTS idx_spotify_streams_artist
        ON spotify_streams (artist_name)`,
    ],
  },
  {
    version: 6,
    statements: [
      `ALTER TABLE spotify_streams
        ADD COLUMN IF NOT EXISTS source_type TEXT NOT NULL DEFAULT 'export'`,
      `CREATE INDEX IF NOT EXISTS idx_spotify_streams_source_type
        ON spotify_streams (source_type)`,
    ],
  },
  {
    version: 7,
    statements: [
      `CREATE TABLE IF NOT EXISTS car_vehicle_trips (
        vehicle_id TEXT NOT NULL,
        trip_id TEXT NOT NULL,
        payload JSONB NOT NULL,
        started_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (vehicle_id, trip_id)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_car_vehicle_trips_started
        ON car_vehicle_trips (vehicle_id, started_at DESC)`,
      `CREATE TABLE IF NOT EXISTS car_obd_sessions (
        vehicle_id TEXT NOT NULL,
        session_id TEXT NOT NULL,
        payload JSONB NOT NULL,
        captured_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (vehicle_id, session_id)
      )`,
    ],
  },
  {
    version: 8,
    statements: [
      `ALTER TABLE app_kv_snapshots
        ADD COLUMN IF NOT EXISTS clerk_user_id TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE app_kv_snapshots DROP CONSTRAINT IF EXISTS app_kv_snapshots_pkey`,
      `ALTER TABLE app_kv_snapshots
        ADD CONSTRAINT app_kv_snapshots_pkey
        PRIMARY KEY (clerk_user_id, namespace, kind)`,
    ],
  },
  {
    version: 9,
    statements: [
      `ALTER TABLE car_vehicle_trips
        ADD COLUMN IF NOT EXISTS clerk_user_id TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE car_vehicle_trips DROP CONSTRAINT IF EXISTS car_vehicle_trips_pkey`,
      `ALTER TABLE car_vehicle_trips
        ADD CONSTRAINT car_vehicle_trips_pkey
        PRIMARY KEY (clerk_user_id, vehicle_id, trip_id)`,
    ],
  },
]

let sql = null
let queryPool = null
let initPromise = null
let lastInitError = null
let lastInitAt = null

function attachPoolErrorHandler(p) {
  p.on("error", (err) => {
    const message = err instanceof Error ? err.message : String(err)
    console.error("[notch] database pool error:", message)
  })
}

function poolSsl(connectionString) {
  const cs = String(connectionString || "")
  if (/sslmode=require/i.test(cs) || /supabase\.co/i.test(cs)) {
    return { rejectUnauthorized: false }
  }
  return undefined
}

const DB_CONNECT_TIMEOUT_MS = 10_000

function poolOptions(connectionString, max = 5) {
  const opts = {
    connectionString: String(connectionString || "").trim(),
    max,
    connectionTimeoutMillis: DB_CONNECT_TIMEOUT_MS,
  }
  const ssl = poolSsl(connectionString)
  if (ssl) opts.ssl = ssl
  return opts
}

async function connectWithTimeout(pool, label = "database") {
  let timer
  try {
    return await Promise.race([
      pool.connect(),
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} connection timed out after ${DB_CONNECT_TIMEOUT_MS}ms`)),
          DB_CONNECT_TIMEOUT_MS,
        )
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

function createPool() {
  const p = new Pool(poolOptions(directConnectionString(), 2))
  attachPoolErrorHandler(p)
  return p
}

function getQueryPool() {
  if (!isConfigured()) return null
  if (!queryPool) {
    queryPool = new Pool(poolOptions(pooledConnectionString(), 6))
    attachPoolErrorHandler(queryPool)
  }
  return queryPool
}

/** Tagged-template SQL over node-pg (Supabase, Neon, any Postgres). */
function createSql(pool) {
  return async function sql(strings, ...values) {
    let text = ""
    const params = []
    for (let i = 0; i < strings.length; i++) {
      text += strings[i]
      if (i < values.length) {
        params.push(values[i])
        text += `$${params.length}`
      }
    }
    const res = await pool.query(text, params)
    return res.rows
  }
}

async function withPgClient(fn) {
  if (!isConfigured()) return null
  const p = createPool()
  let client
  try {
    client = await connectWithTimeout(p)
    return await fn(client)
  } finally {
    if (client) client.release()
    await p.end().catch(() => {})
  }
}

function pooledConnectionString() {
  return String(
    process.env.DATABASE_URL || process.env.SUPABASE_DATABASE_URL || "",
  ).trim()
}

function directConnectionString() {
  const direct = String(
    process.env.DATABASE_URL_UNPOOLED ||
      process.env.SUPABASE_DATABASE_URL_UNPOOLED ||
      "",
  ).trim()
  return direct || pooledConnectionString()
}

function isConfigured() {
  return Boolean(pooledConnectionString())
}

function getSql() {
  if (!isConfigured()) return null
  if (!sql) {
    const pool = getQueryPool()
    if (!pool) return null
    sql = createSql(pool)
  }
  return sql
}

async function migrateWithPool() {
  const migrationPool = createPool()
  const client = await connectWithTimeout(migrationPool, "migration")
  try {
    let applied = []
    try {
      const res = await client.query(
        "SELECT version FROM schema_migrations ORDER BY version",
      )
      applied = res.rows || []
    } catch {
      applied = []
    }
    const appliedSet = new Set(applied.map((row) => Number(row.version)))

    for (const migration of MIGRATIONS) {
      if (appliedSet.has(migration.version)) continue
      for (const statement of migration.statements) {
        await client.query(statement)
      }
      await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [
        migration.version,
      ])
    }
  } finally {
    client.release()
    await migrationPool.end()
  }
}

async function migrate() {
  if (!isConfigured()) {
    return { configured: false, ok: true, migrated: false }
  }

  await migrateWithPool()

  lastInitAt = Date.now()
  lastInitError = null
  return { configured: true, ok: true, migrated: true }
}

function init() {
  if (!isConfigured()) {
    return Promise.resolve({ configured: false, ok: true })
  }
  if (!initPromise) {
    initPromise = migrate().catch((err) => {
      initPromise = null
      lastInitError = err instanceof Error ? err.message : String(err)
      console.error("[notch] database init failed:", lastInitError)
      return { configured: true, ok: false, error: lastInitError }
    })
  }
  return initPromise
}

async function ensureReady() {
  if (!isConfigured()) return false
  const result = await init()
  return Boolean(result?.ok)
}

function status() {
  return {
    configured: isConfigured(),
    ready: Boolean(isConfigured() && initPromise && !lastInitError),
    lastError: lastInitError,
    lastInitAt,
    provider: pooledConnectionString().includes("supabase.co")
      ? "supabase"
      : "postgres",
  }
}

module.exports = {
  isConfigured,
  init,
  ensureReady,
  status,
  getSql,
  withPgClient,
}