import { drizzle, type NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import pg from 'pg'

export function connect(connectionString: string) {
  const pool = new pg.Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 5000,
    // Vercel keeps the function awake, and counts the time, until the last one is closed.
    idleTimeoutMillis: 1000,
  })
  // Without a listener, a dropped idle connection would crash the process.
  pool.on('error', () => console.error('Idle database connection lost'))
  return { db: drizzle(pool), pool, close: () => pool.end() }
}

/** The connection pool or an open transaction. */
export type Database = PgDatabase<NodePgQueryResultHKT>
