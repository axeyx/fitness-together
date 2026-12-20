import { describe, it, expect } from 'vitest'
import { duration, dayLabel } from './reports'
import { pace } from './journal'
describe('Report display', () => {
  it('keeps elapsed time past midnight and preserves seconds', () => {
    expect(duration(91802)).toBe('25h 30m 2s')
    expect(duration(0)).toBe('0s')
  })
  it('uses total seconds per kilometre for unequal runs', () => {
    expect(pace(1000 + 4000, 600 + 1800)).toBe('8:00')
  })
  it('keeps calendar labels independent of browser timezone', () => {
    expect(dayLabel('2025-01-01', 'year')).toBe('2025')
  })
})
