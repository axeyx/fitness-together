import { PublicLinks } from './PublicLinks'
import { createPortal } from 'react-dom'
import { CloseButton } from './CloseButton'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  Ban,
  ChevronRight,
  Download,
  Ellipsis,
  Flag,
  Trash2,
  UserRound,
} from 'lucide-react'
import {
  ApiError,
  exportJournal,
  withdrawConsent,
  forget,
  request,
  type Account,
  type Group,
  type Member,
} from './api'

const message = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'Could not finish. Check your connection and try again.'

type Blocks = {
  data: { id: number; created_at: string }[]
  current_page: number
  last_page: number
}
export function Privacy({
  account,
  busy,
  remove,
  edit,
}: {
  account: Account
  busy: boolean
  remove: (action: () => Promise<Account | null>) => void
  edit: () => void
}) {
  const [pending, setPending] = useState(false)
  const [error, warn] = useState('')
  const [confirm, ask] = useState(false)
  const [withdrawing, withdraw] = useState(false)
  const [blocks, setBlocks] = useState<Blocks>()
  async function perform(action: () => Promise<void>) {
    setPending(true)
    warn('')
    try {
      await action()
    } catch (e) {
      warn(message(e))
    } finally {
      setPending(false)
    }
  }
  async function load(page = 1) {
    setBlocks(await request<Blocks>('/me/blocks?page=' + page))
  }
  const disabled = busy || pending
  return (
    <>
      <h1>Privacy</h1>
      <PublicLinks />
      <p>
        Signed in as <strong>{account.display_name || 'Apple user'}</strong>
      </p>
      <div className="links privacy-actions">
        {account.consent?.fitness && (
          <button disabled={disabled} onClick={edit}>
            <UserRound />
            Edit Display Name <ChevronRight />
          </button>
        )}
        <button disabled={disabled} onClick={() => perform(exportJournal)}>
          <Download />
          Export my activities <ChevronRight />
        </button>
        <button
          disabled={disabled}
          aria-expanded={!!blocks}
          onClick={() =>
            blocks ? setBlocks(undefined) : perform(() => load())
          }
        >
          <Ban />
          Blocked members <ChevronRight />
        </button>
      </div>
      {blocks && (
        <section className="panel">
          <h3>Blocked members</h3>
          {!blocks.data.length && <p>No blocked members.</p>}
          {blocks.data.map((b) => (
            <div key={b.id} className="member">
              Blocked {new Date(b.created_at).toLocaleString()}
              <button
                className="danger"
                disabled={disabled}
                onClick={() =>
                  perform(async () => {
                    await request('/me/blocks/' + b.id, 'DELETE')
                    await load()
                  })
                }
              >
                Unblock
              </button>
            </div>
          ))}
          {blocks.current_page > 1 && (
            <button
              disabled={disabled}
              onClick={() => perform(() => load(blocks.current_page - 1))}
            >
              Previous
            </button>
          )}
          {blocks.current_page < blocks.last_page && (
            <button
              disabled={disabled}
              onClick={() => perform(() => load(blocks.current_page + 1))}
            >
              Next
            </button>
          )}
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      {!confirm &&
        account.consent?.fitness &&
        (withdrawing ? (
          <div className="panel">
            <h3>Withdraw fitness consent?</h3>
            <p>
              This permanently erases all your activities across every
              group. You leave your group and shared progress is recalculated.
              Ownership passes to the next member or the empty group is
              archived. Your account stays open.
            </p>
            <button
              className="secondary danger"
              disabled={disabled}
              onClick={() => remove(() => withdrawConsent(account))}
            >
              Withdraw and erase activities
            </button>
            <button
              className="w-full"
              disabled={disabled}
              onClick={() => withdraw(false)}
            >
              Cancel withdrawal
            </button>
          </div>
        ) : (
          <button
            className="secondary danger"
            disabled={disabled}
            onClick={() => withdraw(true)}
          >
            Withdraw fitness consent
          </button>
        ))}
      {!withdrawing && (
        <DeleteAccount
          disabled={disabled}
          remove={remove}
          confirm={confirm}
          ask={ask}
        />
      )}
    </>
  )
}

export function DeleteAccount({
  disabled,
  remove,
  confirm,
  ask,
}: {
  disabled: boolean
  remove: (action: () => Promise<null>) => void
  confirm: boolean
  ask: (value: boolean) => void
}) {
  return confirm ? (
    <div className="panel">
      <h3>Delete your account permanently?</h3>
      <p>
        All your activities and memberships will be erased across all
        groups. Shared progress may decrease. Ownership passes to the next
        member or the group is archived. This can’t be undone.
      </p>
      <button
        className="secondary danger"
        disabled={disabled}
        onClick={() =>
          remove(async () => {
            await request('/me', 'DELETE', { confirm: 'DELETE' })
            await forget().catch(() => {})
            return null
          })
        }
      >
        Permanently delete account
      </button>
      <button className="w-full" disabled={disabled} onClick={() => ask(false)}>
        Keep my account
      </button>
    </div>
  ) : (
    <button
      className="secondary danger"
      disabled={disabled}
      onClick={() => ask(true)}
    >
      <Trash2 size={18} />
      Delete account
    </button>
  )
}

type Target = {
  period: number
  member?: number
  activity?: number
  group?: true
}
type Step = 'menu' | 'block' | 'report' | 'sent'

function SafetySheet({
  target,
  name,
  initial,
  owner,
  close,
  refresh,
}: {
  target: Target
  name: string
  initial: Step
  owner?: boolean
  close: () => void
  refresh?: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [step, go] = useState(initial)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const [reason, choose] = useState(target.group ? 'name' : 'offensive')
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  const blocking = step === 'block'
  async function submit() {
    wait(true)
    warn('')
    const { period, ...subject } = target
    try {
      if (blocking) {
        await request('/group/' + period + '/blocks', 'POST', {
          member: target.member,
          confirm: 'LEAVE',
        })
        await refresh?.()
        close()
      } else {
        await request('/group/' + period + '/reports', 'POST', {
          ...subject,
          reason,
        })
        go('sent')
      }
    } catch (e) {
      warn(message(e))
    } finally {
      wait(false)
    }
  }
  const label = target.group ? 'group' : target.activity ? 'activity' : 'member'
  const title =
    step === 'menu'
      ? name
      : step === 'sent'
        ? 'Report received'
        : blocking
          ? 'Block ' + name + '?'
          : 'Report ' + label
  return createPortal(
    <dialog
      ref={ref}
      className="sports-sheet safety-sheet glass"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div>
        <div className="row">
          <h2 aria-live="polite">{title}</h2>
          {!busy && <CloseButton onClick={close} />}
        </div>
        {step === 'menu' ? (
          <>
            <button className="sport-choice" onClick={() => go('report')}>
              <Flag size={20} />
              Report member
              <ChevronRight />
            </button>
            <button className="sport-choice danger" onClick={() => go('block')}>
              <Ban size={20} />
              Block member
              <ChevronRight />
            </button>
          </>
        ) : step === 'sent' ? (
          <>
            <p role="status">Report sent for private review.</p>
            <button className="primary" onClick={close}>
              Done
            </button>
          </>
        ) : (
          <>
            {blocking ? (
              <p>
                You’ll leave this group immediately. Neither of you can join a
                group containing the other. Your previous activities stay under
                an alias.{' '}
                {owner
                  ? 'Ownership will pass to the longest-serving remaining member.'
                  : ''}
              </p>
            ) : (
              <>
                <p>
                  Only support can see your report
                  {target.activity ? '' : ' about ' + name}.
                </p>
                <label>
                  Report reason
                  <select
                    value={reason}
                    onChange={(e) => choose(e.target.value)}
                  >
                    {target.group ? (
                      <option value="name">Inappropriate group name</option>
                    ) : (
                      <option value="offensive">Offensive content</option>
                    )}
                    <option value="abuse">Harassment or threats</option>
                    <option value="spam">Spam</option>
                    <option value="other">Other</option>
                  </select>
                </label>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <button
              className={blocking ? 'secondary danger' : 'primary'}
              disabled={busy}
              onClick={submit}
            >
              {blocking ? 'Block and leave group' : 'Send report'}
            </button>
            <button className="w-full" disabled={busy} onClick={close}>
              Cancel
            </button>
          </>
        )}
      </div>
    </dialog>,
    document.body,
  )
}

export function Report({
  period,
  activity,
  setOverlay,
}: {
  period: number
  activity: number
  setOverlay: (mode: 'sheet' | null) => void
}) {
  const [open, show] = useState(false)
  useLayoutEffect(() => {
    if (!open) return
    setOverlay('sheet')
    return () => setOverlay(null)
  }, [open, setOverlay])
  return (
    <>
      <button onClick={() => show(true)}>
        <Flag size={16} />
        Report activity
      </button>
      {open && (
        <SafetySheet
          target={{ period, activity }}
          name="Activity"
          initial="report"
          close={() => show(false)}
        />
      )}
    </>
  )
}

export function GroupReport({ group }: { group: Group }) {
  const [open, show] = useState(false)
  return (
    <>
      <button onClick={() => show(true)}>
        <Flag />
        Report group
        <ChevronRight />
      </button>
      {open && (
        <SafetySheet
          target={{ period: group.membership_id, group: true }}
          name={group.name}
          initial="report"
          close={() => show(false)}
        />
      )}
    </>
  )
}

export function MemberSafety({
  member,
  group,
  refresh,
}: {
  member: Member
  group: Group
  refresh: () => void
}) {
  const [step, go] = useState<Step | null>(null)
  return (
    <>
      <div className="member">
        <strong>
          {member.name}
          {member.self ? ' (you)' : ''}
        </strong>
        <span>{member.role === 'owner' ? 'Owner' : 'Member'}</span>
        {!member.self && (
          <button
            aria-label={'Safety options for ' + member.name}
            aria-haspopup="dialog"
            onClick={() => go('menu')}
          >
            <Ellipsis size={20} />
          </button>
        )}
      </div>
      {step && (
        <SafetySheet
          initial={step}
          target={{ period: group.membership_id, member: member.period }}
          name={member.name}
          owner={group.owner}
          refresh={refresh}
          close={() => go(null)}
        />
      )}
    </>
  )
}
