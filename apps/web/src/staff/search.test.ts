import { describe, expect, it } from 'vitest'
import { readReturn, readSearch } from './search'

describe('readSearch', () => {
  it('keeps what makes sense', () => {
    const search = { dia: '2028-02-29', vista: 'sala', momento: '20:30', mesa: 4, form: 'nova' }
    expect(readSearch(search)).toMatchObject(search)
  })

  // The router lets a key through that is only left out.
  it.each([
    ['dia', '2027-13-01'],
    ['dia', '2027-02-30'],
    ['dia', 20270310],
    ['vista', 'mapa'],
    ['momento', '25:00'],
    ['hora', '20:60'],
    ['mesa', 'x'],
    ['reserva', 1.5],
    ['form', 'outra'],
  ])('says that %s=%s is nothing', (key, value) => {
    expect(readSearch({ [key]: value })).toHaveProperty(key, undefined)
  })
})

describe('readReturn', () => {
  it('leads back into the dashboard', () => {
    for (const volta of ['/painel', '/painel?dia=2027-03-10&vista=sala']) {
      expect(readReturn({ volta })).toEqual({ volta })
    }
  })

  it.each([
    'https://example.com/login',
    '//example.com',
    '/\\example.com',
    '/painel.example.com',
    '/painel/../reservar',
    'javascript:alert(1)',
    7,
    undefined,
  ])('leads nowhere else, such as %s', (volta) => {
    expect(readReturn({ volta })).toHaveProperty('volta', undefined)
  })
})
