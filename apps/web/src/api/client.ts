import createClient from 'openapi-fetch'
import { patienceMs } from '../lib/patience'
import type { paths } from './schema'

export const api = createClient<paths>({
  baseUrl: '/',
  // Browsers wait for minutes on a server that says nothing.
  fetch: (request) => fetch(request, { signal: AbortSignal.timeout(patienceMs) }),
})
