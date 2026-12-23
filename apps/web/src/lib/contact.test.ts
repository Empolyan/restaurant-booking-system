import { expect, test } from 'vitest'
import { demoContact, wrongFields } from './contact'

test('the contact for the demonstration is complete', () => {
  expect(wrongFields(demoContact).size).toBe(0)
})

test.each([
  ['name', ''],
  ['name', '   '],
  ['name', '123'],
  ['email', 'ana'],
  ['email', 'ana@example'],
  ['email', 'ana maria@example.com'],
  ['phone', ''],
  ['phone', '12345'],
  ['phone', 'call me'],
] as const)('refuses the %s "%s"', (field, value) => {
  expect([...wrongFields({ ...demoContact, [field]: value })]).toEqual([field])
})

test.each([
  ['name', 'Zé'],
  ['email', ' ana@mail.example.com '],
  ['phone', '(900) 000 000'],
  ['phone', '900-000-000'],
] as const)('accepts the %s "%s"', (field, value) => {
  expect(wrongFields({ ...demoContact, [field]: value }).size).toBe(0)
})
