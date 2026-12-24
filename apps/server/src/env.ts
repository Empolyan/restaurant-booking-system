import { z } from 'zod'

/** Everything from the environment that the API needs. Throws when something is missing. */
export function readEnv(source: NodeJS.ProcessEnv) {
  const env = z
    .object({
      DATABASE_URL: z.string().min(1),
      PORT: z.coerce.number().default(8887),
      /** The address of the site as people see it in the browser. */
      BETTER_AUTH_URL: z.url({ protocol: /^https?$/ }).transform((url) => new URL(url)),
      BETTER_AUTH_SECRET: z.string().min(32),
      /** Vercel sends it with every scheduled call. */
      CRON_SECRET: z.string().min(32),
      NODE_ENV: z.string().optional(),
    })
    .parse(source)

  const { hostname, protocol, origin } = env.BETTER_AUTH_URL
  const local = hostname === 'localhost'
  const production = env.NODE_ENV === 'production' || !local

  if (!local && protocol !== 'https:') throw new Error('BETTER_AUTH_URL must use https')
  for (const name of ['BETTER_AUTH_SECRET', 'CRON_SECRET'] as const) {
    if (production && env[name].startsWith('local-')) {
      throw new Error(`${name} is the public one from .env.example. Generate your own.`)
    }
  }

  return {
    databaseUrl: env.DATABASE_URL,
    port: env.PORT,
    auth: {
      origin,
      secret: env.BETTER_AUTH_SECRET,
      cronSecret: env.CRON_SECRET,
      limitAttempts: production,
    },
  }
}
