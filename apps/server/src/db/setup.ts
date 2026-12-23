import { fileURLToPath } from 'node:url'
import { sql } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { config } from '../config.ts'
import type { connect } from './client.ts'
import { tables } from './schema.ts'

type PooledDatabase = ReturnType<typeof connect>['db']

export function runMigrations(db: PooledDatabase) {
  const migrationsFolder = fileURLToPath(new URL('../../migrations', import.meta.url))
  return migrate(db, { migrationsFolder })
}

export async function seedTables(db: PooledDatabase) {
  await db
    .insert(tables)
    .values(config.tables)
    .onConflictDoUpdate({ target: tables.id, set: { seats: sql`excluded.seats` } })
}
