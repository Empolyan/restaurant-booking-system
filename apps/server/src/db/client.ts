import { setTimeout as pause } from 'node:timers/promises'
import { sql } from 'drizzle-orm'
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

/**
 * Waits until the database answers. It sleeps when nobody visits, and now and then a
 * connection gets stuck. The site asks again by itself, but a deployment and the nightly
 * reset have nobody who does. Gives up after 23 seconds, before Vercel ends the function.
 */
export async function wake(db: Database) {
  for (let triesLeft = 3; ; triesLeft--) {
    try {
      return await db.execute(sql`select 1`)
    } catch (error) {
      if (triesLeft === 0) throw error
      console.error('The database did not answer, trying again')
      await pause(1000)
    }
  }
}

/** The connection pool or an open transaction. */
export type Database = PgDatabase<NodePgQueryResultHKT>
