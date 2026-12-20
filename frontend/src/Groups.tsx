import { MemberSafety } from './Privacy'
import { feedback } from './controls'
import { useEffect, useRef, useState } from 'react'
import {
  Check,
  Copy,
  Flame,
  Leaf,
  MountainSnow,
  Share2,
  Skull,
  Sunrise,
  Trees,
  UsersRound,
  UserRoundPlus,
  Waves,
} from 'lucide-react'
import {
  ApiError,
  groupApi,
  native,
  sendInvitation,
  type Account,
  type Group,
  type Invite,
  type Member,
} from './api'

const symbols = {
  summit: MountainSnow,
  sunrise: Sunrise,
  trees: Trees,
  waves: Waves,
  flame: Flame,
  leaf: Leaf,
}
export function Emblem({ name, label }: { name: string; label: string }) {
  const Icon =
    name === 'skull'
      ? Skull
      : (symbols[name as keyof typeof symbols] ?? MountainSnow)
  return (
    <span
      role="img"
      aria-label={name === 'skull' ? 'Former member' : label}
      className={'badge ' + name}
    >
      <Icon aria-hidden size={30} strokeWidth={1.8} />
    </span>
  )
}

type Actions = {
  busy: boolean
  run: (action: () => Promise<Account | null>) => Promise<void>
  back: () => void
}
export function GroupForm({
  group,
  join = false,
  busy,
  run,
  back,
}: { group?: Group; join?: boolean } & Actions) {
  const [emblem, choose] = useState(group?.emblem ?? 'summit')
  const [catalogue, setCatalogue] = useState<Record<string, string>>({})
  const [attempt, retry] = useState(0)
  const [failed, fail] = useState(false)
  useEffect(() => {
    if (join) return
    let valid = true
    groupApi
      .catalogue()
      .then(({ emblems }) => {
        if (valid) setCatalogue(emblems)
      })
      .catch(() => {
        if (valid) fail(true)
      })
    return () => {
      valid = false
    }
  }, [join, attempt])
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        if (join) return void run(() => groupApi.join(String(form.get('code'))))
        const identity = { name: String(form.get('groupName')).trim(), emblem }
        void run(() =>
          group ? groupApi.update(group, identity) : groupApi.create(identity),
        )
      }}
    >
      <h1>{join ? 'Join a group' : group ? 'Edit group' : 'Create a group'}</h1>
      {join ? (
        <>
          <p>Enter the single-use code shared by the group owner.</p>
          <label>
            Invitation code
            <input
              className="font-mono uppercase"
              name="code"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              required
              maxLength={32}
              placeholder="XXXXX-XXXXX-XXXXX-XXXXX"
            />
          </label>
        </>
      ) : (
        <>
          <label>
            Group name
            <input
              required
              maxLength={60}
              name="groupName"
              placeholder="Sunday crew"
              defaultValue={group?.name}
            />
          </label>
          <fieldset>
            <legend>Choose an emblem</legend>
            {failed ? (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  fail(false)
                  retry(attempt + 1)
                }}
              >
                Retry loading emblems
              </button>
            ) : Object.keys(catalogue).length === 0 ? (
              <p role="status">Loading emblems…</p>
            ) : (
              <div className="grid grid-cols-3 gap-2 my-3">
                {Object.entries(catalogue).map(([key, title]) => (
                  <button
                    key={key}
                    type="button"
                    className="option"
                    aria-label={title}
                    aria-pressed={key === emblem}
                    onClick={() => {
                      feedback()
                      choose(key)
                    }}
                  >
                    <Emblem name={key} label={title} />
                    {title}
                    {key === emblem && <Check size={16} aria-hidden />}
                  </button>
                ))}
              </div>
            )}
          </fieldset>
          {!group && (
            <small>
              Group weeks follow{' '}
              {Intl.DateTimeFormat().resolvedOptions().timeZone} time.
            </small>
          )}
        </>
      )}
      <button
        type="submit"
        className="primary"
        disabled={busy || (!join && !catalogue[emblem])}
      >
        {join ? 'Join group' : group ? 'Save changes' : 'Create group'}
      </button>
      <button className="w-full" disabled={busy} type="button" onClick={back}>
        Cancel
      </button>
    </form>
  )
}

export function GroupHeader({
  group,
  onInvite,
}: {
  group: Group
  onInvite: () => void
}) {
  return (
    <div className="group-heading">
      <Emblem
        name={group.emblem}
        label={group.emblem === 'trees' ? 'Forest' : group.emblem}
      />
      <div>
        <h2>{group.name}</h2>
        <span>
          {group.count} {group.count === 1 ? 'member' : 'members'} ·{' '}
          {group.owner ? 'Owner' : 'Member'}
        </span>
      </div>
      {group.owner && (
        <button className="invite-shortcut" onClick={onInvite}>
          <UserRoundPlus size={17} />
          Invite
        </button>
      )}
    </div>
  )
}

type SettingsProps = {
  group: Group
  invitations: boolean
  code: string | null
  onInvitation: (invite: (Invite & { code: string }) | null) => void
  refresh: () => void
  onError: (e: unknown) => void
}
export function GroupSettings({
  group,
  invitations,
  code,
  onInvitation,
  refresh,
  onError,
}: SettingsProps) {
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const [members, list] = useState<Member[]>([])
  const [page, setPage] = useState(1)
  const [last, total] = useState(1)
  const [message, tell] = useState('')
  const [pending, wait] = useState(false)
  const [attempt, retry] = useState(0)
  const [loadError, failed] = useState(false)
  useEffect(() => {
    if (invitations) return
    let valid = true
    groupApi
      .members(group, page)
      .then(({ data, meta }) => {
        if (valid) {
          list(data)
          total(meta.last_page)
          failed(false)
        }
      })
      .catch((e) => {
        if (valid) {
          failed(true)
          if (e instanceof ApiError && [401, 403, 409].includes(e.status))
            onError(e)
        }
      })
    return () => {
      valid = false
    }
  }, [group, page, onError, invitations, attempt])
  const invite = group.invitation
  async function manage(revoke: boolean) {
    wait(true)
    tell('')
    try {
      if (revoke && invite) {
        await groupApi.revoke(group, invite.id)
        onInvitation(null)
        tell('Invitation revoked.')
      } else {
        onInvitation(await groupApi.invite(group))
        if (invite) tell('Invitation replaced.')
      }
      if (mounted.current) await refresh()
    } catch (e) {
      if (mounted.current) onError(e)
    } finally {
      wait(false)
    }
  }
  async function share(copy: boolean) {
    if (!code) return
    try {
      await sendInvitation(code, copy)
      if (copy) tell('Code copied.')
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError'))
        tell('Select the code above to copy it manually.')
    }
  }
  return (
    <>
      {!invitations && (
        <>
          <div className="flex items-center justify-between">
            <h1>Members</h1>
            <button
              className="text-sm"
              onClick={() => {
                retry((n) => n + 1)
                setPage(1)
                refresh()
              }}
            >
              Refresh
            </button>
          </div>
          {loadError ? (
            <p role="alert">Couldn’t load members. Tap Refresh.</p>
          ) : members.length === 0 ? (
            <p role="status">Loading members…</p>
          ) : (
            members.map((m) => (
              <MemberSafety
                key={m.period}
                group={group}
                member={m}
                refresh={refresh}
              />
            ))
          )}
          {last > 1 && (
            <div className="flex justify-between">
              <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              <button disabled={page >= last} onClick={() => setPage(page + 1)}>
                Next
              </button>
            </div>
          )}
        </>
      )}
      {invitations && group.owner && (
        <>
          <h1>Invitations</h1>
          <section className="invites">
            {invite ? (
              <>
                {code ? (
                  <>
                    <output data-testid="invite" className="code">
                      {code}
                    </output>
                    <div className="flex justify-around">
                      <button onClick={() => share(true)}>
                        <Copy size={17} />
                        Copy code
                      </button>
                      {(native || typeof navigator.share === 'function') && (
                        <button onClick={() => share(false)}>
                          <Share2 size={17} />
                          Share
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <p>Create a new invitation to get a code on this device.</p>
                )}
                <small>
                  Single use · Expires{' '}
                  {new Date(invite.expires_at).toLocaleString()}
                </small>
                <p>A new code replaces the current one.</p>
                <button
                  disabled={pending}
                  className="primary"
                  onClick={() => manage(false)}
                >
                  Create new invitation
                </button>
                <button
                  disabled={pending}
                  className="secondary"
                  onClick={() => manage(true)}
                >
                  Revoke invitation
                </button>
              </>
            ) : (
              <>
                <p>One person can use this code within 48 hours.</p>
                <button
                  disabled={pending}
                  className="primary"
                  onClick={() => manage(false)}
                >
                  <UsersRound size={20} />
                  Create invitation
                </button>
              </>
            )}
            <span role="status">
              {code || message === 'Invitation revoked.' ? message : ''}
            </span>
          </section>
        </>
      )}
    </>
  )
}
