import { afterEach, expect, test, vi } from 'vitest'
import { isToken, newToken } from './token'

afterEach(() => vi.restoreAllMocks())

test('has the shape that the API asks for', () => {
  for (let i = 0; i < 200; i++) {
    const token = newToken()
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(isToken(token)).toBe(true)
  }
})

test('is another one every time', () => {
  expect(new Set(Array.from({ length: 200 }, newToken)).size).toBe(200)
})

test('carries all 32 bytes, in the alphabet that is safe in an address', () => {
  vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => {
    if (array instanceof Uint8Array) array.fill(0xfb)
    return array
  })
  const token = newToken()
  expect(token).toMatch(/^[-_A-Za-z0-9]{43}$/)
  expect([...Buffer.from(token, 'base64url')]).toEqual(Array(32).fill(0xfb))
})

test.each(['', 'nada', 'koKc79UbeQhK…', 'a'.repeat(42), 'a'.repeat(44), `${'a'.repeat(42)}=`, `${'a'.repeat(42)}é`])(
  'a link with "%s" cannot be right',
  (text) => {
    expect(isToken(text)).toBe(false)
  },
)
