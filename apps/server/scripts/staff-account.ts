import { z } from 'zod'
import { demoEmail, saveStaffAccount } from '../src/auth/accounts.ts'
import { connect } from '../src/db/client.ts'

const env = z
  .object({
    DATABASE_URL: z.string().min(1),
    STAFF_NAME: z.string().trim().min(1),
    STAFF_EMAIL: z.email().refine((email) => email.toLowerCase() !== demoEmail),
    STAFF_PASSWORD: z.string().min(12).max(128),
  })
  .parse(process.env)

const isLocal = ['localhost', '127.0.0.1'].includes(new URL(env.DATABASE_URL).hostname)
if (!isLocal && env.STAFF_PASSWORD.startsWith('local-')) {
  throw new Error('STAFF_PASSWORD is the public one from .env.example. Choose your own.')
}

const { db, close } = connect(env.DATABASE_URL)
try {
  await saveStaffAccount(db, {
    name: env.STAFF_NAME,
    email: env.STAFF_EMAIL,
    password: env.STAFF_PASSWORD,
  })
  console.log('Staff account saved')
} finally {
  await close()
}
