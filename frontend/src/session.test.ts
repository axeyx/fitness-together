import { beforeEach, afterEach, expect, it, vi } from 'vitest'

const bridge = vi.hoisted(() => ({
  addListener: vi.fn(),
  send: vi.fn(),
  checkAge: vi.fn(),
  authorize: vi.fn(),
  read: vi.fn(),
  write: vi.fn(),
  clear: vi.fn(),
}))
vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => 'ios' },
  registerPlugin: () => bridge,
}))
import {
  restore,
  grantConsent,
  checkAge,
  signIn,
  watchApple,
  logout,
  forget,
  sendInvitation,
} from './api'
const fetcher = vi.fn()
const account = { id: 1, display_name: null, group: null }
beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('VITE_API_BASE_URL', 'https://example.invalid/api/v1')
  vi.stubGlobal('fetch', fetcher)
})
afterEach(async () => {
  await forget()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('asks for Apple credentials with the server nonce and stores only the app token', async () => {
  bridge.authorize.mockResolvedValue({
    user: 'local-subject',
    identity_token: 'identity',
    authorization_code: 'code',
    display_name: 'Unexpected name',
  })
  fetcher
    .mockResolvedValueOnce(Response.json({ nonce: 'challenge' }))
    .mockResolvedValueOnce(
      Response.json({ data: account, token: 'app-session' }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
  expect(await signIn()).toEqual(account)
  expect(bridge.authorize).toHaveBeenCalledWith({ nonce: 'challenge' })
  expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({
    nonce: 'challenge',
    identity_token: 'identity',
    authorization_code: 'code',
  })
  expect(bridge.write).toHaveBeenCalledWith({
    origin: 'https://example.invalid',
    token: 'app-session',
    user: 'local-subject',
  })
  await logout()
  expect(fetcher.mock.calls[2][1].headers.Authorization).toBe(
    'Bearer app-session',
  )
  expect(bridge.clear).toHaveBeenCalled()
})

it('opens signed out without contacting Apple and handles a restored session', async () => {
  expect(await restore()).toBeNull()
  expect(fetcher).not.toHaveBeenCalled()
  bridge.read.mockResolvedValue({ token: 'saved', state: 'authorized' })
  fetcher
    .mockResolvedValueOnce(Response.json({ status: 'ok' }))
    .mockResolvedValueOnce(Response.json({ data: account }))
  expect(await restore()).toEqual(account)
  expect(fetcher.mock.calls[1][1].headers.Authorization).toBe('Bearer saved')
})
it('keeps the session on network failure and clears on expiry', async () => {
  bridge.read.mockResolvedValue({ token: 'saved', state: 'authorized' })
  fetcher.mockRejectedValueOnce(new Error('offline'))
  await expect(restore()).rejects.toThrow('offline')
  expect(bridge.clear).not.toHaveBeenCalled()
  fetcher
    .mockResolvedValueOnce(Response.json({ status: 'ok' }))
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
  await expect(restore()).resolves.toBeNull()
  expect(bridge.authorize).not.toHaveBeenCalled()
  expect(bridge.clear).toHaveBeenCalled()
})

it('hands only the invite code and requested action to the iOS share bridge', async () => {
  const code = '00000-11111-22222-33333'
  for (const copy of [true, false]) {
    await sendInvitation(code, copy)
    expect(bridge.send).toHaveBeenLastCalledWith({ code, copy })
  }
  expect(fetcher).not.toHaveBeenCalled()
  expect(bridge.write).not.toHaveBeenCalled()
})

it('scopes native token lookup and removal to the configured API origin', async () => {
  for (const origin of [
    'https://example.invalid:18773',
    'https://movetogether.axeyx.com',
  ]) {
    vi.stubEnv('VITE_API_BASE_URL', origin + '/api/v1')
    expect(await restore()).toBeNull()
    expect(bridge.read).toHaveBeenLastCalledWith({ origin })
    await forget()
    expect(bridge.clear).toHaveBeenLastCalledWith({ origin })
  }
  expect(fetcher).not.toHaveBeenCalled()
})

it('only submits a positive age result and keeps Apple range data off the API', async () => {
  const first = {
    ...account,
    consent: { terms: false, fitness: false, revision: 0 },
  }
  for (const status of ['underage', 'unsupported', 'declined', 'unknown']) {
    bridge.checkAge.mockResolvedValueOnce({ status })
    await expect(
      grantConsent(first, true, true, await checkAge()),
    ).rejects.toThrow()
  }
  bridge.checkAge.mockRejectedValueOnce(new Error())
  await expect(
    grantConsent(first, true, true, await checkAge()),
  ).rejects.toThrow()
  await expect(grantConsent(first, true, true)).rejects.toThrow()
  expect(fetcher).not.toHaveBeenCalled()
  bridge.checkAge.mockResolvedValueOnce({ status: 'eligible' })
  fetcher.mockResolvedValueOnce(Response.json({ data: account }))
  await grantConsent(first, true, true, await checkAge())
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({
    age_eligible: true,
    age_terms: true,
    fitness: true,
    revision: 0,
    version: '2026-12-20',
  })
})

it('requires separate affirmative choices before enabling the journal', async () => {
  const first = {
    ...account,
    consent: { terms: false, fitness: false, revision: 0 },
  }
  await expect(grantConsent(first, false, true, 'eligible')).rejects.toThrow()
  await expect(grantConsent(first, true, false, 'eligible')).rejects.toThrow()
  expect(fetcher).not.toHaveBeenCalled()
  fetcher.mockResolvedValueOnce(Response.json({ data: account }))
  await grantConsent(
    { ...first, consent: { terms: true, fitness: false, revision: 2 } },
    false,
    true,
  )
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({
    fitness: true,
    revision: 2,
    version: '2026-12-20',
  })
})

it.each(['revoked', 'legacy', 'unavailable'])(
  'locks a %s credential before loading the account',
  async (state) => {
    bridge.read.mockResolvedValue({ token: 'saved', state })
    fetcher.mockRejectedValue(new Error('offline'))
    await expect(restore()).resolves.toBeNull()
    expect(bridge.clear).toHaveBeenCalledOnce()
    expect(fetcher).toHaveBeenCalledOnce()
    expect(fetcher.mock.calls[0][0]).toBe(
      'https://example.invalid/api/v1/auth/session' +
        (state === 'revoked' ? 's' : ''),
    )
    expect(fetcher.mock.calls[0][1].method).toBe('DELETE')
  },
)

it('locks immediately on an Apple event and ignores an in-flight restore', async () => {
  vi.stubGlobal('document', new EventTarget())
  const lock = vi.fn()
  bridge.addListener.mockResolvedValue({ remove: vi.fn() })
  const stop = watchApple(lock)
  bridge.read.mockResolvedValue({ token: 'saved', state: 'authorized' })
  fetcher
    .mockResolvedValueOnce(Response.json({ status: 'ok' }))
    .mockImplementationOnce(() => {
      bridge.addListener.mock.calls[0][1]()
      return Promise.resolve(Response.json({ data: account }))
    })
    .mockRejectedValueOnce(new Error('offline'))
  await expect(restore()).resolves.toBeNull()
  expect(lock).toHaveBeenCalledWith(false)
  expect(bridge.clear).toHaveBeenCalled()
  expect(fetcher.mock.calls[2][0]).toMatch(/auth\/sessions$/)
  stop?.()
})

it('rechecks Apple when returning from the background and locks on revocation', async () => {
  vi.stubGlobal('document', new EventTarget())
  const lock = vi.fn()
  bridge.addListener.mockResolvedValue({ remove: vi.fn() })
  bridge.read
    .mockResolvedValueOnce({ token: 'saved', state: 'authorized' })
    .mockResolvedValueOnce({ token: 'saved', state: 'revoked' })
  fetcher
    .mockResolvedValueOnce(Response.json({ status: 'ok' }))
    .mockResolvedValueOnce(Response.json({ data: account }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
  const stop = watchApple(lock)
  await expect(restore()).resolves.toEqual(account)
  document.dispatchEvent(new Event('visibilitychange'))
  await vi.waitFor(() => expect(lock).toHaveBeenCalledWith(false))
  expect(bridge.clear).toHaveBeenCalledOnce()
  expect(fetcher.mock.calls[2][1].headers.Authorization).toBe('Bearer saved')
  stop?.()
})
