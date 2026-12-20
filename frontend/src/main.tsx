import { Consent } from './Consent'
import { PublicLinks } from './PublicLinks'
import { Privacy, GroupReport } from './Privacy'
import { Timeline } from './Timeline'
import { lazy, Suspense } from 'react'
import { Collection } from './Goals'
import { WeeklyCard } from './Goals'
import { LevelCard } from './LevelCard'
import { Rewards, type Reward } from './Rewards'
import { useReport } from './reports'
import { journal, type Contributions, type Detail, sports } from './journal'
import { Ranking } from './Ranking'
import { watchVisible, changed } from './refresh'
import { Activities } from './Activities'
import { useCallback, useEffectEvent, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ChartNoAxesColumn,
  Compass,
  Layers,
  LockKeyhole,
  LogOut,
  Settings,
  UsersRound,
  ChevronRight,
  History,
  Trophy,
  Footprints,
  Info,
} from 'lucide-react'
import {
  ApiError,
  forget,
  logout,
  native,
  restore,
  saveName,
  signIn,
  type Account,
  currentAccount,
  watchApple,
  groupApi,
  type Group,
  type Invite,
} from './api'
import { GroupSettings, GroupForm } from './Groups'
import './style.css'

import { feedback, useNativeControls } from './controls'

const Statistics = lazy(() => import('./Statistics'))
const tabs = [
  ['Journey', Compass],
  ['Activity', Activity],
  ['Statistics', ChartNoAxesColumn],
  ['Collection', Layers],
] as const
function Journal({
  group,
  refresh,
  onInvite,
  onSettings,
}: {
  group: Group
  refresh: () => void
  onInvite: () => void
  onSettings: () => void
}) {
  const [active, setActive] = useState(0)
  const [overlay, setOverlay] = useState<'form' | 'sheet' | null>(null)
  const immersive = overlay === 'form'
  function select(index: number) {
    if (index !== active) feedback()
    go(null)
    if (index !== 0) {
      change(1)
      choose('week')
      browse(1)
    }
    if (index === 4) onSettings()
    else setActive(index)
    window.scrollTo(0, 0)
  }
  const [section, go] = useState<'Ranking' | 'Timeline' | null>(null)
  const [range, choose] = useState('week')
  const [page, change] = useState(1)
  const [history, browse] = useState(1)
  const [reward, notify] = useState<Reward>()
  const pending = useRef<Detail | undefined>(undefined)
  const prior = useRef<Contributions | undefined>(undefined)
  const previous = useRef<Contributions['progression'] | undefined>(undefined)
  const [read, ack] = useState({ journey: 0, collection: 0 })
  const [highlights, highlight] = useState<
    Contributions['updates']['new_keys']
  >([])
  const period = group.membership_id
  const {
    data: result,
    error,
    retry,
  } = useReport<Contributions>(
    period,
    'contributions?window=' + range + '&page=' + page + '&history=' + history,
    refresh,
  )
  const updates = result?.updates
  const latest = updates?.latest ?? 0
  const newJourney = !!updates?.unseen && latest > read.journey
  const newCollection = !!updates?.new_keys.length && latest > read.collection
  const nativeBar = useNativeControls(
    overlay ? -1 : active,
    select,
    newJourney,
    newCollection,
    !section,
    !!reward && !overlay,
  )
  const failedMark = useRef({ journey: 0, collection: 0 })
  const mark = useEffectEvent(
    (area: 'journey' | 'collection', through: number) => {
      if (
        !through ||
        read[area] >= through ||
        failedMark.current[area] === through
      )
        return
      ack((old) => ({ ...old, [area]: through }))
      void journal(period)
        .seen(area, through)
        .catch(() => {
          failedMark.current[area] = through
          ack((old) => (old[area] === through ? { ...old, [area]: 0 } : old))
        })
    },
  )
  const received = useEffectEvent((next: Contributions) => {
    const old = prior.current
    const u = next.updates
    if (!old || old.progression.lifetime_xp !== next.progression.lifetime_xp)
      previous.current = old?.progression
    prior.current = next
    if (
      old?.updates.latest === u.latest ||
      !u.unseen ||
      u.latest <= read.journey
    )
      return
    const entry = pending.current
    pending.current = undefined
    const delta = old
      ? next.progression.lifetime_xp - old.progression.lifetime_xp
      : u.delta
    if (delta <= 0) return
    notify({
      result: {
        ...next,
        updates: {
          ...u,
          recent: u.recent.filter(
            (e) => e.event_id > (old?.updates.latest ?? 0),
          ),
        },
      },
      previous: old?.progression,
      entry,
      away: !old,
      delta,
      level: old
        ? next.progression.level > old.progression.level
        : u.recent.some((e) => e.kind === 'level'),
    })
  })
  useEffect(() => {
    if (!result) return
    if (page > result.meta.last_page) change(result.meta.last_page)
    if (history > result.weekly.last_page) browse(result.weekly.last_page)
    received(result)
  }, [result, page, history])
  useEffect(() => {
    if (active === 3 && newCollection && updates) {
      highlight(updates.new_keys)
      mark('collection', latest)
    }
    if (active !== 3) highlight([])
    if (active === 0 && newJourney && !reward && !overlay)
      mark('journey', latest)
  }, [active, latest, newCollection, newJourney, updates, reward, overlay])
  function saved(a: Detail, created: boolean) {
    if (created) pending.current = a
    changed()
  }
  function dismiss() {
    notify(undefined)
  }
  function navigate(next: typeof section) {
    go(next)
    window.scrollTo(0, 0)
    feedback()
  }
  return (
    <>
      {!immersive && (
        <header className="journal-head flex items-center justify-between">
          {section ? (
            <button
              onClick={() => navigate(null)}
              aria-label="Back to overview"
            >
              <ArrowLeft size={20} />
              <h1>{section}</h1>
            </button>
          ) : (
            <h1 key={active}>{tabs[active][0]}</h1>
          )}
          {active === 0 && !section && !nativeBar && (
            <button
              className="glass"
              aria-label="Settings"
              onClick={() => select(4)}
            >
              <Settings size={21} />
            </button>
          )}
        </header>
      )}
      <div
        className={
          immersive
            ? 'immersive'
            : 'tab-page' +
              (active === 0 && !section ? ' overview' : '') +
              (nativeBar ? ' native-tabs' : '')
        }
        key={active}
      >
        {error && <button onClick={retry}>Retry loading progress</button>}
        {active === 0 ? (
          section === 'Timeline' ? (
            <Activities
              period={period}
              refresh={refresh}
              setOverlay={setOverlay}
              onSaved={saved}
            >
              {(open) => (
                <Timeline period={period} refresh={refresh} open={open} />
              )}
            </Activities>
          ) : section === 'Ranking' ? (
            <Ranking
              result={result}
              window={range}
              choose={choose}
              page={page}
              change={change}
            />
          ) : (
            <>
              {result ? (
                <>
                  <LevelCard
                    onInvite={onInvite}
                    group={group}
                    progress={result.progression}
                    previous={previous.current}
                  />
                  <div className="links shortcuts">
                    <button onClick={() => navigate('Ranking')}>
                      <Trophy />
                      Ranking
                      <ChevronRight />
                    </button>
                    <button onClick={() => navigate('Timeline')}>
                      <History />
                      Timeline
                      <ChevronRight />
                    </button>
                  </div>
                  <WeeklyCard
                    weekly={result.weekly}
                    page={history}
                    browse={browse}
                  />
                </>
              ) : (
                !error && <p role="status">Loading progress…</p>
              )}
            </>
          )
        ) : active === 1 ? (
          <Activities
            setOverlay={setOverlay}
            period={period}
            refresh={refresh}
            onSaved={saved}
          />
        ) : active === 3 ? (
          <Collection
            highlights={highlights}
            period={group.membership_id}
            refresh={refresh}
          />
        ) : (
          <Suspense fallback={<p role="status">Loading statistics…</p>}>
            <Statistics period={group.membership_id} refresh={refresh} />
          </Suspense>
        )}
      </div>
      {reward && !overlay && (
        <Rewards
          key={reward.result.updates.latest}
          reward={reward}
          close={dismiss}
        />
      )}
      {!overlay && !nativeBar && (
        <nav aria-label="Journal" className="glass">
          <span
            aria-hidden
            className="tab-selection"
            style={{ transform: 'translateX(' + active * 100 + '%)' }}
          />
          {tabs.map(([label, Icon], i) => (
            <button
              key={label}
              aria-current={i === active ? 'page' : undefined}
              onClick={() => select(i)}
            >
              <Icon size={22} strokeWidth={active === i ? 2.45 : 1.85} />
              {label}
              {((i === 0 && newJourney) || (i === 3 && newCollection)) && (
                <span className="tab-dot" aria-hidden />
              )}
            </button>
          ))}
        </nav>
      )}
    </>
  )
}

type Screen =
  | 'home'
  | 'create'
  | 'join'
  | 'privacy'
  | 'name'
  | 'settings'
  | 'members'
  | 'inviteShortcut'
  | 'invitations'
  | 'about'
  | 'edit'
  | 'leave'
function App() {
  const [account, set] = useState<Account | null>(null)
  const [screen, screenTo] = useState<Screen>('home')
  const [busy, working] = useState(true)
  const [error, warn] = useState('')
  const [retry, setRetry] = useState(false)
  const version = useRef(0)
  const configured = !native || Boolean(import.meta.env.VITE_API_BASE_URL)
  const unlocked =
    account?.consent?.terms === true && account.consent.fitness === true
  const group = unlocked ? account.group : null
  const [secret, setSecret] = useState<{
    membership: number
    id: number
    code: string
  } | null>(null)
  if (
    secret &&
    (secret.membership !== group?.membership_id ||
      secret.id !== group?.invitation?.id ||
      !group.owner)
  ) {
    setSecret(null)
  }
  function updateInvitation(invite: (Invite & { code: string }) | null) {
    if (!group) return
    const membership = group.membership_id
    setSecret(invite ? { membership, id: invite.id, code: invite.code } : null)
    // Keep the code out of the account object and update both entry points immediately.
    const invitation = invite
      ? { id: invite.id, expires_at: invite.expires_at }
      : null
    set((old) =>
      old?.group?.membership_id === membership && old.group.owner
        ? { ...old, group: { ...old.group, invitation } }
        : old,
    )
  }
  function go(target: Screen) {
    warn('')
    screenTo(target)
    window.scrollTo(0, 0)
  }
  const refresh = useCallback(
    async (background?: () => boolean) => {
      const n = ++version.current
      try {
        const updated = await currentAccount()
        if (n !== version.current || (background && !background())) return
        if (
          updated.group?.membership_id !== group?.membership_id ||
          updated.consent?.revision !== account?.consent?.revision
        )
          screenTo('home')
        set((old) =>
          JSON.stringify(old) === JSON.stringify(updated) ? old : updated,
        )
        if (!background) warn('')
      } catch (e) {
        if (n !== version.current || (background && !background())) return
        if (background && !(e instanceof ApiError && e.status === 401))
          return false
        if (e instanceof ApiError && e.status === 401)
          await forget().catch(() => {})
        set(null)
        screenTo('home')
        setRetry(true)
        warn('Please reconnect to check your session.')
      }
    },
    [group?.membership_id, account?.consent?.revision],
  )
  const onError = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && [401, 403, 404, 409].includes(e.status)) {
        void refresh()
      }
      warn(
        e instanceof ApiError
          ? e.message
          : 'Could not finish. Check your connection and try again.',
      )
    },
    [refresh],
  )
  async function run(action: () => Promise<Account | null>, loading = false) {
    const n = ++version.current
    working(true)
    warn('')
    setRetry(false)
    try {
      const next = await action()
      if (n === version.current) {
        set(next)
        go('home')
      }
    } catch (e) {
      if (n !== version.current) return
      if (e instanceof ApiError && e.status === 401) {
        set(null)
        screenTo('home')
        await forget().catch(() => {})
        warn(e.message)
      } else onError(e)
      setRetry(loading)
    } finally {
      working(false)
    }
  }
  const startup = useEffectEvent(() => run(restore, true))
  useEffect(
    () =>
      watchApple((retry) => {
        version.current++
        set(null)
        screenTo('home')
        setSecret(null)
        working(false)
        setRetry(retry)
        warn(retry ? 'Reconnect to verify your Apple sign-in.' : '')
      }),
    [],
  )
  useEffect(() => {
    if (configured) void startup()
    else working(false)
  }, [configured])
  useEffect(() => {
    if (!account?.id || busy) return
    return watchVisible(refresh, false, true)
  }, [account?.id, busy, refresh])
  const revision = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (revision.current && group?.revision !== revision.current) changed()
    revision.current = group?.revision
  }, [group?.revision])
  // Never mount a route (including settings) until the server confirms access.
  if (!account && (busy || retry)) {
    return (
      <main className="session-check" aria-busy={busy}>
        {busy ? (
          <div
            className="step-loader"
            role="status"
            aria-label="Opening Move Together"
          >
            {/* Leave room for the full stride and stroke inside the SVG. */}
            <Footprints aria-hidden size={80} viewBox="-3 -3 30 30" />
          </div>
        ) : (
          <>
            <p role="alert">{error || 'Reconnect to check your session.'}</p>
            <button className="primary" onClick={() => run(restore, true)}>
              Try again
            </button>
          </>
        )}
      </main>
    )
  }
  if (account && !unlocked) {
    return (
      <Consent
        key={account.id + ':' + account.consent?.revision}
        account={account}
        busy={busy}
        error={error}
        run={run}
      />
    )
  }
  const needsName =
    account &&
    screen !== 'privacy' &&
    (!account.display_name || screen === 'name')
  const back = () =>
    go(
      screen === 'name' && account?.display_name
        ? 'privacy'
        : group &&
            [
              'edit',
              'leave',
              'privacy',
              'members',
              'invitations',
              'name',
              'about',
            ].includes(screen)
          ? 'settings'
          : 'home',
    )
  return (
    <main
      aria-busy={busy}
      className={
        group && screen === 'home' && !needsName ? 'journal' : 'account'
      }
    >
      {group && screen === 'home' && !needsName ? (
        <Journal
          refresh={refresh}
          key={group.membership_id}
          group={group}
          onInvite={() => go('inviteShortcut')}
          onSettings={() => {
            go('settings')
            void refresh()
          }}
        />
      ) : (
        <>
          <header className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold">
              <img src="/move.svg" className="mark" alt="" />
              Move Together
            </div>
            {account && (
              <button
                className="glass account-back"
                disabled={busy}
                onClick={() => (screen === 'home' ? go('privacy') : back())}
              >
                {screen === 'home' ? (
                  <>
                    <Settings size={17} />
                    Privacy
                  </>
                ) : (
                  <>
                    <ArrowLeft size={17} />
                    Back
                  </>
                )}
              </button>
            )}
          </header>
          <section
            key={screen}
            className={
              screen === 'home' && !needsName ? 'welcome' : 'account-page'
            }
          >
            {needsName ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const name = new FormData(e.currentTarget).get('name')
                  void run(() => saveName(String(name)))
                }}
              >
                <h1>What should we call you?</h1>
                <p id="name-help">Your group will see this name. A nickname is fine.</p>
                <label htmlFor="name">Display Name</label>
                <input
                  id="name"
                  name="name"
                  defaultValue={account.display_name ?? ''}
                  required
                  maxLength={60}
                  aria-describedby="name-help"
                  autoComplete="off"
                />
                <button className="primary" disabled={busy}>
                  Save Display Name <ArrowRight size={19} />
                </button>
              </form>
            ) : account && screen === 'privacy' ? (
              <Privacy
                account={account}
                busy={busy}
                edit={() => go('name')}
                remove={run}
              />
            ) : group && screen === 'settings' ? (
              <>
                <h1>Settings</h1>
                <h3 className="settings-title">Account</h3>
                <div className="links">
                  <button onClick={() => go('privacy')}>
                    <LockKeyhole />
                    Privacy
                    <ChevronRight />
                  </button>
                </div>
                <h3 className="settings-title">Group</h3>
                <div className="links">
                  {group.owner ? (
                    <button aria-label="Edit group" onClick={() => go('edit')}>
                      <Settings />
                      {group.name}
                      <ChevronRight />
                    </button>
                  ) : (
                    <p>{group.name}</p>
                  )}
                  <button aria-label="Members" onClick={() => go('members')}>
                    <UsersRound />
                    Members <small>{group.count}</small>
                    <ChevronRight />
                  </button>
                  {!group.owner && <GroupReport group={group} />}
                  {group.owner && (
                    <button onClick={() => go('invitations')}>
                      <ArrowRight />
                      Invitations
                      <ChevronRight />
                    </button>
                  )}
                </div>
                <h3 className="settings-title">General</h3>
                <div className="links">
                  <button onClick={() => go('about')}>
                    <Info />
                    About
                    <ChevronRight />
                  </button>
                </div>
                <button className="danger w-full" onClick={() => go('leave')}>
                  Leave group
                </button>
              </>
            ) : group && screen === 'about' ? (
              <>
                <h1>About</h1>
                <div className="about-brand">
                  <img src="/move.svg" alt="" width="68" height="68" />
                  <div>
                    <h2>Move Together</h2>
                    <small>Version 1.0</small>
                  </div>
                </div>
                <p>
                  A shared fitness journal for you and your people. Record
                  walks, runs, hikes, dance sessions and gym workouts in one
                  place.
                </p>
                <h3>Group progress</h3>
                <p>
                  Each entry adds 50 XP. Complete the week’s challenges for
                  another 150 XP. A milestone earns 100 XP and each repeatable
                  tier earns 50 XP.
                </p>
                <h3>Effort ranking</h3>
                <p>
                  Time, distance, ascent and gym sets shape your score. Compare
                  effort this week or since joining. Your score never changes
                  the XP for an entry.
                </p>
                <h3>Weekly challenges</h3>
                <p>
                  Every Monday, your group gets goals based on up to four
                  previous weeks. Rest days never cost XP.
                </p>
              </>
            ) : group &&
              (screen === 'members' ||
                screen === 'invitations' ||
                screen === 'inviteShortcut') ? (
              <GroupSettings
                group={group}
                code={secret?.code ?? null}
                onInvitation={updateInvitation}
                invitations={screen !== 'members'}
                refresh={refresh}
                onError={onError}
              />
            ) : group && screen === 'leave' ? (
              <>
                <h1>Leave {group.name}?</h1>
                <p>
                  You’ll lose access to this group. Your contributions stay in
                  its history under a playful nickname and a skull emblem.
                </p>
                {group.owner && (
                  <p>
                    {group.count === 1
                      ? 'If you’re the last member, the group will be archived permanently.'
                      : 'Ownership will pass to the longest-serving remaining member.'}{' '}
                    Any active invitation will be revoked.
                  </p>
                )}
                <button
                  className="secondary danger"
                  disabled={busy}
                  onClick={() => run(() => groupApi.leave(group))}
                >
                  Confirm departure
                </button>
                <button className="primary" disabled={busy} onClick={back}>
                  Stay in group
                </button>
              </>
            ) : account && ['create', 'edit', 'join'].includes(screen) ? (
              <GroupForm
                group={group ?? undefined}
                join={screen === 'join'}
                run={run}
                busy={busy}
                back={back}
              />
            ) : (
              <>
                <div className="welcome-symbols" aria-hidden>
                  {Object.entries(sports).map(([key, { icon: Icon }]) => (
                    <span key={key} className={'badge ' + key}>
                      <Icon size={24} />
                    </span>
                  ))}
                </div>
                {account ? (
                  <>
                    <h1>Welcome, {account.display_name}.</h1>
                    <p>
                      Create a group or join friends to start your shared
                      journal.
                    </p>
                    <button className="primary" onClick={() => go('create')}>
                      <UsersRound size={20} />
                      Create a group
                    </button>
                    <button className="secondary" onClick={() => go('join')}>
                      Join with an invite
                    </button>
                  </>
                ) : (
                  <>
                    <h1>
                      Move together.
                      <br />
                      Keep a journal.
                    </h1>
                    <p>
                      Your group can see your activities and total
                      effort. Invite only people you trust.
                    </p>
                    {!configured ? (
                      <p className="notice">
                        This build needs an HTTPS API address before you can
                        sign in.
                      </p>
                    ) : native ? (
                      <button className="apple" onClick={() => run(signIn)}>
                        <span aria-hidden="true"></span> Sign in with Apple
                      </button>
                    ) : (
                      <p className="notice">
                        Open the iPhone app to sign in with Apple.
                      </p>
                    )}
                    <PublicLinks />
                  </>
                )}
              </>
            )}
            {error && <p role="alert">{error}</p>}
          </section>
          <footer>
            {account ? (
              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    set(null)
                    go('home')
                    await logout()
                    return null
                  })
                }
              >
                <LogOut size={17} />
                Sign out
              </button>
            ) : (
              <>
                <LockKeyhole size={15} /> Private by default
              </>
            )}
          </footer>
        </>
      )}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
