import { expect, test } from 'vitest'
import { absoluteTime, clockTime, formatDate, formatDateTime, relativeTime, toLocalInput } from './format'

// A local time, so the test reads the same in every time zone.
const at = new Date(2026, 2, 4, 17, 5, 9).toISOString()

test('writes dates with the day before the month and a 24-hour clock', () => {
  expect(absoluteTime(at)).toBe('4 Mar 2026, 17:05:09')
  expect(clockTime(at)).toBe('17:05:09')
  expect(relativeTime(at, new Date(2026, 5, 1).getTime())).toBe('4 Mar 2026')
})

test('formats log dates, calendar labels and UTC dates with the requested fields', () => {
  expect(formatDate(at, { day: '2-digit', month: 'short' })).toBe('04 Mar')
  expect(formatDate(at, { month: 'long', year: 'numeric' })).toBe('March 2026')
  expect(formatDate('2034-04-30', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })).toBe('30 Apr 2034')
  expect(formatDateTime(at, { hour: '2-digit', minute: '2-digit' })).toBe('17:05')
  expect(formatDateTime(at, { dateStyle: 'medium', timeStyle: 'short' })).toBe('4 Mar 2026, 17:05')
  expect(toLocalInput(new Date(at))).toBe('2026-03-04T17:05')
})

test('writes recent times without abbreviation stops', () => {
  const now = new Date(at).getTime()
  expect(relativeTime(new Date(now - 3 * 60_000).toISOString(), now)).toBe('3 min ago')
  expect(relativeTime(new Date(now - 2 * 3_600_000).toISOString(), now)).toBe('2 hr ago')
})
