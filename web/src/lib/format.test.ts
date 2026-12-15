import { expect, test } from 'vitest'
import { absoluteDate, absoluteTime, clockTime, dayMonth, dayTime, monthYear, relativeTime } from './format'

// A local time, so the test reads the same in every time zone.
const at = new Date(2026, 2, 4, 17, 5, 9).toISOString()

test('writes dates with the day before the month and a 24-hour clock', () => {
  expect(absoluteTime(at)).toBe('4 Mar 2026, 17:05:09')
  expect(absoluteTime(at, { seconds: false })).toBe('4 Mar 2026, 17:05')
  expect(clockTime(at)).toBe('17:05:09')
  expect(clockTime(at, { seconds: false })).toBe('17:05')
  expect(dayTime(at)).toBe('4 Mar, 17:05')
  expect(dayMonth(at)).toBe('04 Mar')
  expect(monthYear(at)).toBe('March 2026')
  expect(absoluteDate('2034-04-30', 'UTC')).toBe('30 Apr 2034')
  expect(relativeTime(at, new Date(2026, 5, 1).getTime())).toBe('4 Mar 2026')
})

test('writes recent times without abbreviation stops', () => {
  const now = new Date(at).getTime()
  expect(relativeTime(new Date(now - 3 * 60_000).toISOString(), now)).toBe('3 min ago')
  expect(relativeTime(new Date(now - 2 * 3_600_000).toISOString(), now)).toBe('2 hr ago')
})
