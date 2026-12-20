import { Capacitor, registerPlugin } from '@capacitor/core'

export type Account = {
  id: number
  display_name: string | null
  consent: {
    terms: boolean
    withdrawn?: boolean
    fitness: boolean
    revision: number
  }
  group: Group | null
}
export const native = Capacitor.getPlatform() === 'ios'
type SessionScope = { origin: string }
function sessionScope(): SessionScope {
  return {
    origin: new URL(endpoint(import.meta.env.VITE_API_BASE_URL, true)).origin,
  }
}
const session = registerPlugin<{
  checkAge(): Promise<{ status: AgeStatus }>
  read(scope: SessionScope): Promise<
    | {
        token: string
        state: 'authorized' | 'revoked' | 'legacy' | 'unavailable'
      }
    | undefined
  >
  addListener(
    event: 'appleRevoked',
    handler: () => void,
  ): Promise<{ remove(): Promise<void> }>
  write(data: SessionScope & { token: string; user: string }): Promise<void>
  clear(scope: SessionScope): Promise<void>
  shareExport(data: { json: string }): Promise<void>
  authorize(options: { nonce: string }): Promise<{
    user: string
    identity_token: string
    authorization_code: string
  }>
}>('JournalSession')

export class ApiError extends Error {
  constructor(
    readonly status: number,
    detail?: string,
  ) {
    super(
      detail ??
        (status === 401
          ? 'Your session ended. Sign in again.'
          : status === 422
            ? 'Check your display name.'
            : status === 403 || status === 409 || status === 404
              ? 'Your group changed. Refresh and try again.'
              : status === 429
                ? 'Please wait a minute before trying again.'
                : 'Unable to connect. Check your connection and try again.'),
    )
  }
}

export function endpoint(base: string | undefined, ios: boolean) {
  if (!base && !ios) return '/api/v1'
  if (!base || !/^https:\/\/[^/?#@]+\/api\/v1\/?$/.test(base))
    throw Error('Set an HTTPS API address for this build.')
  return base.replace(/\/$/, '')
}
let token: string | undefined
let generation = 0
export async function request<T>(
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<T> {
  const root = endpoint(import.meta.env.VITE_API_BASE_URL, native)
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (token) headers.Authorization = 'Bearer ' + token
  if (body) headers['Content-Type'] = 'application/json'
  const res = await fetch(root + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) {
    if (path.startsWith('/journal/')) {
      if (res.status === 422) {
        const data = await res.json().catch(() => ({}))
        throw new ApiError(
          422,
          Object.values<string[]>(data.errors ?? {})[0]?.[0] ??
            'Check your entry.',
        )
      }
      if (res.status === 409)
        throw new ApiError(
          409,
          'This record or membership changed. Reopen Activity before trying again.',
        )
      if (res.status === 413)
        throw new ApiError(413, 'This entry is too large.')
      if (res.status === 404)
        throw new ApiError(404, 'This entry is no longer available.')
    }
    if (res.status === 422 && path.startsWith('/group')) {
      const data = await res.json().catch(() => ({}))
      const message =
        path === '/group/join'
          ? (data.errors?.blocked_member?.[0] ??
            'This invite is invalid, expired or already used. Ask the owner for a new code.')
          : (Object.values<string[]>(data.errors ?? {})[0]?.[0] ??
            'Check the group details and try again.')
      throw new ApiError(422, message)
    }
    throw new ApiError(res.status)
  }
  return res.status === 204 ? (undefined as T) : res.json()
}

export async function exportJournal() {
  const json = JSON.stringify(await request('/me/export'), null, 2)
  if (native) return session.shareExport({ json })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([json], { type: 'application/json' }),
  )
  link.download = 'journal.json'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

async function invalidate(all: boolean) {
  // Capture the old bearer synchronously. Local locking never waits for the network.
  if (token)
    void request(all ? '/auth/sessions' : '/auth/session', 'DELETE').catch(
      () => {},
    )
  await forget()
}

export function watchApple(lock: (retry: boolean) => void) {
  if (!native) return
  const listener = session.addListener('appleRevoked', () => {
    lock(false)
    void invalidate(true).catch(() => lock(true))
  })
  async function resume() {
    if (document.hidden || !token) return
    const current = generation
    try {
      const saved = await session.read(sessionScope())
      if (
        current !== generation ||
        (saved?.state === 'authorized' && saved.token === token)
      )
        return
      lock(false)
      await invalidate(saved?.state === 'revoked')
    } catch {
      if (current === generation) {
        token = undefined
        lock(true)
      }
    }
  }
  document.addEventListener('visibilitychange', resume)
  return () => {
    document.removeEventListener('visibilitychange', resume)
    void listener.then((handle) => handle.remove())
  }
}

export async function restore() {
  const current = generation
  if (native) {
    const saved = await session.read(sessionScope())
    if (current !== generation) return null
    token = saved?.token
    if (saved && saved.state !== 'authorized') {
      await invalidate(saved.state === 'revoked')
      return null
    }
  }
  if (native && !token) return null
  await request('/health')
  try {
    const result = await request<{ data: Account }>('/me')
    return current === generation ? result.data : null
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 401)) throw e
    if (token) await forget()
    return null
  }
}
type AgeStatus =
  'eligible' | 'underage' | 'declined' | 'unsupported' | 'unavailable'

export async function checkAge(): Promise<AgeStatus> {
  try {
    const { status } = await session.checkAge()
    if (['eligible', 'underage', 'declined', 'unsupported'].includes(status))
      return status
  } catch {
    // A missing bridge or failed request must keep the journal locked.
  }
  return 'unavailable'
}

export async function grantConsent(
  account: Account,
  terms: boolean,
  fitness: boolean,
  age?: AgeStatus,
) {
  if ((!account.consent.terms && (!terms || age !== 'eligible')) || !fitness)
    throw Error('Confirm your choices first.')
  return (
    await request<{ data: Account }>('/me/consent', 'POST', {
      version: '2026-12-20',
      revision: account.consent.revision,
      ...(!account.consent.terms && { age_terms: terms, age_eligible: true }),
      fitness,
    })
  ).data
}
export async function withdrawConsent(account: Account) {
  return (
    await request<{ data: Account }>('/me/consent', 'DELETE', {
      confirm: 'WITHDRAW',
      revision: account.consent.revision,
    })
  ).data
}

export async function signIn() {
  const current = generation
  const { nonce } = await request<{ nonce: string }>('/auth/challenge', 'POST')
  const { user, identity_token, authorization_code } = await session.authorize({ nonce })
  if (current !== generation) return null
  const result = await request<{ token: string; data: Account }>(
    '/auth/apple',
    'POST',
    { identity_token, authorization_code, nonce },
  )
  token = result.token
  if (current !== generation) {
    await invalidate(false)
    return null
  }
  try {
    await session.write({ ...sessionScope(), token, user })
  } catch {
    await logout()
    throw Error('Unable to secure session')
  }
  return result.data
}
export async function saveName(name: string) {
  return (
    await request<{ data: Account }>('/me', 'PATCH', {
      display_name: name.trim(),
    })
  ).data
}
export async function forget() {
  generation++
  token = undefined
  if (native) await session.clear(sessionScope())
}
export async function logout() {
  try {
    await request<void>('/auth/session', 'DELETE')
  } finally {
    await forget()
  }
}

export type Invite = { id: number; expires_at: string }
export type Identity = { name: string; emblem: string }
export type Group = Identity & {
  revision: string
  membership_id: number
  joined_at: string
  timezone: string
  owner: boolean
  count: number
  invitation: Invite | null
}
export type Member = {
  period: number
  name: string
  role: 'owner' | 'member'
  self: boolean
}
export function normalizeCode(code: string) {
  return code.toUpperCase().replace(/[- ]/g, '')
}
export async function currentAccount() {
  return (await request<{ data: Account }>('/me')).data
}
const period = (group: Group) => '/group/' + group.membership_id
export const groupApi = {
  catalogue: () =>
    request<{ emblems: Record<string, string> }>('/group/catalogue'),
  create: async (identity: Identity) =>
    (
      await request<{ data: Account }>('/group', 'POST', {
        ...identity,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      })
    ).data,
  join: async (code: string) =>
    (
      await request<{ data: Account }>('/group/join', 'POST', {
        code: normalizeCode(code),
      })
    ).data,
  update: async (group: Group, identity: Identity) =>
    (await request<{ data: Account }>(period(group), 'PATCH', identity)).data,
  invite: (group: Group) =>
    request<Invite & { code: string }>(period(group) + '/invitations', 'POST'),
  revoke: (group: Group, id: number) =>
    request<void>(period(group) + '/invitations/' + id, 'DELETE'),
  leave: async (group: Group) =>
    (await request<{ data: Account }>(period(group), 'DELETE')).data,
  members: (group: Group, page: number) =>
    request<{ data: Member[]; meta: { last_page: number } }>(
      period(group) + '/members?page=' + page,
    ),
}

const invitation = registerPlugin<{
  send(options: { code: string; copy: boolean }): Promise<void>
}>('GroupInvitation')

export async function sendInvitation(code: string, copy: boolean) {
  if (native) return invitation.send({ code, copy })
  if (copy) return navigator.clipboard.writeText(code)
  return navigator.share({ text: code })
}
