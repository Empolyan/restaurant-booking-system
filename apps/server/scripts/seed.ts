import { z } from 'zod'
import { connect, wake } from '../src/db/client.ts'
import { seedTables } from '../src/db/setup.ts'

const { DATABASE_URL } = z.object({ DATABASE_URL: z.string().min(1) }).parse(process.env)
const { db, close } = connect(DATABASE_URL)
try {
  await wake(db)
  await seedTables(db)
  console.log('Tables seeded')
} finally {
  await close()
}
