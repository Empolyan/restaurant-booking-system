import { describe, expect, it } from 'vitest'
import { clockAt, formatDate, formatTime, nowOn, weekdayNumber } from './time'

describe('the time in the restaurant', () => {
  it('does not depend on where the visitor is', () => {
    expect(clockAt(new Date('2026-12-26T20:52:00Z'))).toEqual({ date: '2026-12-26', minutes: 1252 })
    // In summer Lisbon is an hour ahead, and the new day has begun there.
    expect(clockAt(new Date('2027-07-01T23:10:00Z'))).toEqual({ date: '2027-07-02', minutes: 10 })
    expect(formatTime('2027-07-01T19:30:00Z', 'pt-PT')).toBe('20:30')
  })

  it('is over on past days and has not begun on coming ones', () => {
    const clock = { date: '2026-12-26', minutes: 1252 }
    expect(nowOn('2026-12-26', clock)).toBe(1252)
    expect(nowOn('2026-12-25', clock)).toBe(Infinity)
    expect(nowOn('2027-01-01', clock)).toBe(-Infinity)
  })
})

describe('dates', () => {
  it('counts weekdays as the rules do', () => {
    expect(weekdayNumber('2026-12-28')).toBe(1)
    expect(weekdayNumber('2026-12-27')).toBe(7)
  })

  it('names the year only when it is another one', () => {
    expect(formatDate('2026-12-28', 'pt-PT', '2026')).toBe('segunda, 28 de dezembro')
    expect(formatDate('2027-01-02', 'pt-PT', '2026')).toBe('sábado, 2 de janeiro de 2027')
  })
})
