import pg from 'pg'
import type { TestProject } from 'vitest/node'
import { saveDemoAccount, saveStaffAccount } from '../src/auth/accounts.ts'
import { connect } from '../src/db/client.ts'
import { runMigrations, seedTables } from '../src/db/setup.ts'
import { staffAccount } from './helpers.ts'

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string
  }
}

/** Creates an empty database next to the development one, which is never touched. */
export default async function setup(project: TestProject) {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required. Copy .env.example to .env.')
  }
  const url = new URL(process.env.DATABASE_URL)
  const admin = new pg.Client({ connectionString: url.href })
  url.pathname += '_test'
  const name = pg.escapeIdentifier(url.pathname.slice(1))

  await admin.connect()
  await admin.query(`drop database if exists ${name} with (force)`)
  await admin.query(`create database ${name}`)
  await admin.end()

  const { db, close } = connect(url.href)
  await runMigrations(db)
  await seedTables(db)
  await saveStaffAccount(db, staffAccount)
  await saveDemoAccount(db)
  await close()

  project.provide('databaseUrl', url.href)
}
