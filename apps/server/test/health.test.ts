import { afterAll, expect, inject, test } from 'vitest'
import { createApp } from '../src/app.ts'
import { connect } from '../src/db/client.ts'
import { authSettings } from './helpers.ts'

const real = connect(inject('databaseUrl'))
const broken = connect('postgres://app:app@127.0.0.1:1/none')
afterAll(() => Promise.all([real.close(), broken.close()]))

test('reports ok when the database answers', async () => {
  const response = await createApp(real.db, authSettings).request('/api/health')
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ status: 'ok' })
})

test('reports unavailable when the database is down', async () => {
  const response = await createApp(broken.db, authSettings).request('/api/health')
  expect(response.status).toBe(503)
  expect(await response.json()).toEqual({ status: 'unavailable' })
})

test('answers unknown routes with JSON', async () => {
  const response = await createApp(real.db, authSettings).request('/api/nope')
  expect(response.status).toBe(404)
  expect(await response.json()).toEqual({ error: 'not_found' })
})
