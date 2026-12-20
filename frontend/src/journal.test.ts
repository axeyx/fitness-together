import { it, expect } from 'vitest'
import {
  awardAmount,
  compact,
  elapsed,
  clock,
  pace,
  move,
  toMeters,
  localTime,
} from './journal'
it('converts exact km inputs without losing meters', () => {
  expect(toMeters('0,001')).toBe(1)
  expect(toMeters('4.019')).toBe(4019)
  expect(toMeters('500')).toBe(500000)
  for (const value of ['0', '-1', '10000.001', '0.0001', '1e2'])
    expect(() => toMeters(value)).toThrow()
})
it('rounds pace once and carries seconds into minutes', () => {
  expect(pace(5000, 1499)).toBe('5:00')
  expect(clock(3605)).toBe('60:05')
  expect(localTime(new Date(2026, 1, 3, 14, 5, 9))).toBe('2026-02-03T14:05:09')
})
it('preserves values when reordering exercises and sets', () => {
  const rows = [{ reps: 10 }, { reps: 12 }]
  expect(move(rows, 1, -1)).toEqual([rows[1], rows[0]])
  expect(rows[0].reps).toBe(10)
})

it('formats large totals and long sessions', () => {
  expect([1234, 1500000, 2500000000].map(compact)).toEqual([
    '1.23K',
    '1.5M',
    '2.5B',
  ])
  expect(elapsed(3665)).toBe('1h 1:05 min')
})

it('displays exact achievement distances and dance time without rounding up', () => {
  expect(awardAmount('hiking', 5500)).toBe((5.5).toLocaleString() + ' km')
  expect(awardAmount('hiking_ascent', 500)).toBe('500 m')
  expect(awardAmount('high_ground', 500)).toBe('500 m')
  expect(awardAmount('walking', 999)).toBe((0.999).toLocaleString() + ' km')
  expect(awardAmount('running', 5000)).toBe('5 km')
  expect(awardAmount('dancing', 3599)).toBe('59m 59s')
  expect(awardAmount('dancing', 3600)).toBe('1h')
  expect(awardAmount('dancing', 0)).toBe('0h')
})
