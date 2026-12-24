import { betterAuth } from 'better-auth/minimal'
import { APIError, createAuthEndpoint, formCsrfMiddleware } from 'better-auth/api'
import { setSessionCookie } from 'better-auth/cookies'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import type { BetterAuthPlugin, User } from 'better-auth'
import { config } from '../config.ts'
import type { Database } from '../db/client.ts'
import { accounts, rateLimits, sessions, userRole, users, verifications } from '../db/schema.ts'

export interface AuthSettings {
  /** Where the site and the API are served. No other origin can send changes. */
  origin: string
  secret: string
  /** What the daily reset has to send along. */
  cronSecret: string
  limitAttempts: boolean
}

/** Signs in to the shared demo account, which has no password. */
const demoSignIn = {
  id: 'demo-sign-in',
  endpoints: {
    signInDemo: createAuthEndpoint(
      '/sign-in/demo',
      { method: 'POST', use: [formCsrfMiddleware] },
      async (ctx) => {
        const user = await ctx.context.adapter.findOne<User>({
          model: 'user',
          where: [{ field: 'role', value: 'demo' }],
        })
        if (!user) throw new APIError('NOT_FOUND')
        const session = await ctx.context.internalAdapter.createSession(user.id)
        await setSessionCookie(ctx, { session, user })
        return ctx.json({ user })
      },
    ),
  },
} satisfies BetterAuthPlugin

export function createAuth(db: Database, { origin, secret, limitAttempts }: AuthSettings) {
  return betterAuth({
    baseURL: origin,
    secret,
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        user: users,
        session: sessions,
        account: accounts,
        verification: verifications,
        rateLimit: rateLimits,
      },
    }),
    emailAndPassword: { enabled: true, disableSignUp: true },
    user: {
      additionalFields: { role: { type: [...userRole.enumValues], required: true, input: false } },
    },
    databaseHooks: {
      session: {
        create: {
          // Nothing here needs to know who visits the demo.
          before: async (session) => ({ data: { ...session, ipAddress: null, userAgent: null } }),
        },
      },
    },
    rateLimit: {
      enabled: limitAttempts,
      // In memory, every serverless instance would count for itself.
      storage: 'database',
      customRules: { '/sign-in/*': config.signInLimit },
    },
    plugins: [demoSignIn],
    // Without this, better-auth trusts every origin while tests run.
    advanced: { disableOriginCheck: false },
    // Its messages can contain personal data. Unexpected errors go to the API's own handler.
    logger: { disabled: true },
    onAPIError: { throw: true },
  })
}

export type Auth = ReturnType<typeof createAuth>
