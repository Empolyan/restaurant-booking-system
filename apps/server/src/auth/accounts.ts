import { randomUUID } from 'node:crypto'
import { hashPassword } from 'better-auth/crypto'
import { and, eq, ne } from 'drizzle-orm'
import type { Database } from '../db/client.ts'
import { accounts, sessions, users } from '../db/schema.ts'

/** Nobody can sign in with this address: the account has no password. */
export const demoEmail = 'demo@example.com'

/** Returns its id. */
export const saveDemoAccount = (db: Database) =>
  saveUser(db, { email: demoEmail, name: 'Demo', role: 'demo' })

/** Saves the one staff account. Another email replaces it, the same one gets the new password. */
export async function saveStaffAccount(
  db: Database,
  { email, name, password }: { email: string; name: string; password: string },
) {
  const passwordHash = await hashPassword(password)
  await db.transaction(async (tx) => {
    // better-auth looks for lowercase addresses.
    const userId = await saveUser(tx, { email: email.toLowerCase(), name, role: 'staff' })
    await tx.delete(users).where(and(eq(users.role, 'staff'), ne(users.id, userId)))
    // Whoever still uses the old password has to sign in again.
    await tx.delete(sessions).where(eq(sessions.userId, userId))
    await tx.delete(accounts).where(eq(accounts.userId, userId))
    await tx.insert(accounts).values({
      id: randomUUID(),
      userId,
      accountId: userId,
      providerId: 'credential',
      password: passwordHash,
    })
  })
}

type Profile = Pick<typeof users.$inferInsert, 'email' | 'name' | 'role'>

async function saveUser(db: Database, user: Profile) {
  const [saved] = await db
    .insert(users)
    .values({ id: randomUUID(), ...user })
    .onConflictDoUpdate({ target: users.email, set: { name: user.name, role: user.role } })
    .returning()
  if (!saved) throw new Error('The account was not returned')
  return saved.id
}
