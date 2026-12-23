import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'

export function connect(connectionString: string) {
  const pool = new pg.Pool({ connectionString, max: 5, connectionTimeoutMillis: 5000 })
  // Without a listener, a dropped idle connection would crash the process.
  pool.on('error', () => console.error('Idle database connection lost'))
  return { db: drizzle(pool), close: () => pool.end() }
}

export type Database = ReturnType<typeof connect>['db']
