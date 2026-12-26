import { z } from 'zod'
import { connect, wake } from '../src/db/client.ts'
import { resetDemo } from '../src/demo.ts'

const { DATABASE_URL } = z.object({ DATABASE_URL: z.string().min(1) }).parse(process.env)
const { db, close } = connect(DATABASE_URL)
try {
  await wake(db)
  const created = await resetDemo(db, Temporal.Now.instant(), { visitorsToo: false })
  console.log(`${created} invented bookings created`)
} finally {
  await close()
}
