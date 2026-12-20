import { expect, it } from 'vitest'
import { endpoint, normalizeCode, ApiError } from './api'
it('limits relative endpoints to browser sessions', () => {
  expect(endpoint(undefined, false)).toBe('/api/v1')
  expect(endpoint('https://api.example.org/api/v1/', true)).toBe(
    'https://api.example.org/api/v1',
  )
  for (const url of [
    undefined,
    'http://api.example.org/api/v1',
    'https://user@host/api/v1',
    '/api/v1',
  ])
    expect(() => endpoint(url, true)).toThrow()
})
it('distinguishes expired, invalid and throttled requests', () => {
  expect(new ApiError(401).message).toContain('Sign in')
  expect(new ApiError(422).message).toContain('name')
  expect(new ApiError(429).message).toContain('wait')
})
it('accepts pasted, spaced or lowercase invitation codes', () => {
  expect(normalizeCode(' abcde-12345 f6789-01234 ')).toBe(
    'ABCDE12345F678901234',
  )
})
