import { attachDatabasePool } from '@vercel/functions'
import { createApp } from './app.ts'
import { connect } from './db/client.ts'
import { readEnv } from './env.ts'

const env = readEnv({
  BETTER_AUTH_URL: `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`,
  ...process.env,
})
const { db, pool } = connect(env.databaseUrl)
// Closes idle connections before Vercel puts the function to sleep.
attachDatabasePool(pool)

export default createApp(db, env.auth)
