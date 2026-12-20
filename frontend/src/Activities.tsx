import { exerciseName } from './exerciseSearch'
import catalogue from '../../backend/app/Journal/catalogue.json'
import { Report } from './Privacy'
import { CloseButton } from './CloseButton'
import { feedback } from './controls'
import { watchVisible } from './refresh'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useLayoutEffect,
  useState,
  type FormEvent,
} from 'react'
import {
  X,
  ArrowLeft,
  ChevronRight,
  Plus,
  Trash2,
  CircleCheck,
} from 'lucide-react'
import { ApiError } from './api'
import { Emblem } from './Groups'
import { Gym } from './Gym'
import {
  journal,
  modes,
  sports,
  summary,
  pace,
  elapsed,
  compact,
  localTime,
  toMeters,
  type Detail,
  type ActivityInput,
  type Entry,
  type JournalApi,
  type Sport,
  type Scope,
  type Movement,
} from './journal'

function Author({ entry: a }: { entry: Entry }) {
  return (
    <span className="author">
      {a.former && <Emblem name="skull" label="Former member" />}
      {a.author}
    </span>
  )
}
function date(value: string) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}
type Failure = (e: unknown) => void
type Shared = { api: JournalApi; fail: Failure }
function History({
  api,
  scope,
  open,
  fail,
}: { scope: Scope; open: (id: number) => void } & Shared) {
  const [page, setPage] = useState(1)
  const [last, total] = useState(1)
  const [rows, list] = useState<Entry[] | null>(null)
  const [error, warn] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let loaded = false
    return watchVisible(async (current) => {
      try {
        const { data, meta } = await api.list(scope, page)
        if (!current()) return
        loaded = true
        list(data)
        total(meta.last_page)
        warn(false)
      } catch (e) {
        if (!current()) return
        if (!loaded) warn(true)
        fail(e)
      }
    }, true)
  }, [page, scope, api, attempt, fail])
  function go(n: number) {
    list(null)
    setPage(n)
    warn(false)
    retry(attempt + 1)
  }
  if (error)
    return (
      <button className="secondary" onClick={() => go(page)}>
        Retry loading activities
      </button>
    )
  if (!rows) return <p role="status">Loading activities…</p>
  return (
    <>
      {!rows.length && (
        <div className="panel empty">
          <h3>No activities yet</h3>
        </div>
      )}
      {rows.map((a) => (
        <ActivityRow key={a.id} entry={a} open={open} />
      ))}
      {last > 1 && (
        <div className="row">
          <button disabled={page <= 1} onClick={() => go(page - 1)}>
            Previous
          </button>
          {page} / {last}
          <button disabled={page >= last} onClick={() => go(page + 1)}>
            Next
          </button>
        </div>
      )}
    </>
  )
}
export function ActivityRow({
  entry: a,
  open,
  logged,
}: {
  entry: Entry
  open: (id: number) => void
  logged?: string
}) {
  const Icon = sports[a.sport].icon
  return (
    <button className="entry" onClick={() => open(a.id)}>
      <span className={'badge ' + a.sport}>
        <Icon />
      </span>
      <span className="grow">
        <strong>{sports[a.sport].label}</strong> · <Author entry={a} />
        <small>{logged ? 'Logged ' + date(logged) : date(a.started_at)}</small>
        <span className="entry-summary">{summary(a)}</span>
      </span>
      <ChevronRight size={18} />
    </button>
  )
}
function Details({
  setOverlay,
  backLabel,
  entry: a,
  api,
  edit,
  back,
  fail,
}: {
  setOverlay: (mode: 'sheet' | null) => void
  backLabel: string
  entry: Detail
  edit: () => void
  back: () => void
} & Shared) {
  const [confirm, ask] = useState(false)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const { meters, genre, volume_kg, sets } = a.metrics
  const Icon = sports[a.sport].icon
  async function remove() {
    wait(true)
    try {
      await api.remove(a)
      window.dispatchEvent(new Event('journal-change'))
      back()
    } catch (e) {
      fail(e)
      warn(e instanceof ApiError ? e.message : 'Could not delete activity.')
      wait(false)
    }
  }
  return (
    <>
      <button disabled={busy} onClick={back}>
        <ArrowLeft size={17} />
        {backLabel}
      </button>
      <div className="group-heading">
        <span className={'badge ' + a.sport}>
          <Icon />
        </span>
        <div>
          <h2>{sports[a.sport].label}</h2>
          <Author entry={a} />
        </div>
      </div>
      <div>{date(a.started_at)}</div>
      <dl className="measure">
        <dt>Duration</dt>
        <dd>{elapsed(a.seconds)}</dd>
        {meters && (
          <>
            <dt>Distance</dt>
            <dd>{compact(meters / 1000)} km</dd>
            <dt>Average speed</dt>
            <dd>
              {compact(Number(((meters * 3.6) / a.seconds).toFixed(2)))} km/h
            </dd>
            {a.sport === 'hiking' && a.metrics.ascent_m !== undefined && (
              <>
                <dt>Elevation gain</dt>
                <dd>{compact(a.metrics.ascent_m)} m</dd>
              </>
            )}
            {a.sport === 'running' && (
              <>
                <dt>Pace</dt>
                <dd>{pace(meters, a.seconds)} min/km</dd>
              </>
            )}
          </>
        )}
        {genre && (
          <>
            <dt>Genre</dt>
            <dd>{genre}</dd>
          </>
        )}
        {sets && (
          <>
            <dt>Completed sets</dt>
            <dd>{sets}</dd>
            <dt>Weighted volume</dt>
            <dd>{compact(Number(volume_kg))} kg</dd>
          </>
        )}
        {a.effort !== undefined && (
          <>
            <dt>Effort score</dt>
            <dd>{compact(a.effort)}</dd>
          </>
        )}
      </dl>
      {a.exercises?.map((e, i) => (
        <div key={i} className="panel">
          <h3>{e.name}</h3>
          {modes[e.mode]}
          {e.sets.map((s, j) => (
            <div key={j} className="member">
              Set {j + 1}
              <strong>
                {s.seconds
                  ? elapsed(s.seconds)
                  : s.reps +
                    ' reps' +
                    (s.kg != null
                      ? ' · ' +
                        compact(Number(s.kg)) +
                        ' kg' +
                        (e.mode === 'assisted'
                          ? ' assistance'
                          : e.mode === 'bodyweight'
                            ? ' added'
                            : '')
                      : '')}
              </strong>
            </div>
          ))}
        </div>
      ))}
      {!a.own && (
        <Report
          setOverlay={setOverlay}
          key={a.id}
          period={api.period}
          activity={a.id}
        />
      )}
      {a.own &&
        (confirm ? (
          <div className="panel">
            <h3>Delete this activity?</h3>
            <button disabled={busy} className="danger" onClick={remove}>
              Confirm deletion
            </button>
            <button disabled={busy} onClick={() => ask(false)}>
              Keep activity
            </button>
          </div>
        ) : (
          <>
            <button className="secondary" onClick={edit}>
              Edit activity
            </button>
            <button className="danger w-full" onClick={() => ask(true)}>
              <Trash2 size={17} />
              Delete activity
            </button>
          </>
        ))}
      {error && <p role="alert">{error}</p>}
    </>
  )
}
function SportSheet({
  pick,
  close,
}: {
  pick: (key: Sport) => void
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="sports-title"
      className="sports-sheet glass"
      onCancel={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div>
        <div className="row">
          <h2 id="sports-title">Choose an activity</h2>
          <CloseButton onClick={close} />
        </div>
        {(Object.keys(sports) as Sport[]).map((key) => {
          const { icon: Icon, label } = sports[key]
          return (
            <button
              type="button"
              className="sport-choice"
              key={key}
              onClick={() => {
                feedback()
                pick(key)
              }}
            >
              <span className={'badge ' + key}>
                <Icon size={20} />
              </span>
              {label}
              <ChevronRight size={17} aria-hidden />
            </button>
          )
        })}
      </div>
    </dialog>
  )
}

function ActivityForm({
  startSport,
  api,
  initial,
  back,
  saved,
  fail,
}: {
  startSport: Sport
  initial?: Detail
  back: () => void
  saved: (a: Detail) => void
} & Shared) {
  const [sport, choose] = useState<Sport>(startSport)
  const [picking, setPicking] = useState(false)
  const Icon = sports[sport].icon
  const [finish] = useState(() =>
    initial ? localTime(new Date(initial.completed_at)).slice(0, 16) : '',
  )
  const [customTime, setCustomTime] = useState(finish)
  const [items, update] = useState<Movement[]>(initial?.exercises ?? [])
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const [pending, hold] = useState<ActivityInput>()
  async function send(payload: ActivityInput) {
    wait(true)
    warn('')
    try {
      saved(await api.save(payload, initial?.id))
    } catch (e) {
      fail(e)
      if (e instanceof ApiError && e.status < 500) {
        warn(e.message)
        if (e.status === 422) hold(undefined)
      } else {
        hold(payload)
        warn(
          'Save could not be confirmed. Retry this submission or check your history.',
        )
      }
    } finally {
      wait(false)
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return send(pending)
    const form = new FormData(event.currentTarget)
    const get = (name: string) => String(form.get(name) ?? '').trim()
    wait(true)
    warn('')
    try {
      const seconds =
        Number(get('hours')) * 3600 +
        Number(get('minutes')) * 60 +
        Number(get('seconds'))
      if (seconds < 1 || seconds > 604800)
        throw Error('Duration must be between 1 second and 168 hours.')
      const raw = get('finish')
      const end =
        raw && raw !== finish
          ? new Date(raw)
          : initial
            ? new Date(initial.completed_at)
            : new Date()
      const common = {
        seconds,
        completed_at: end.toISOString().slice(0, 19) + 'Z',
        revision: initial?.revision,
        retry_key: crypto.randomUUID(),
      }
      let payload: ActivityInput
      if (sport === 'walking' || sport === 'running' || sport === 'hiking') {
        const meters = toMeters(get('km'))
        if (sport === 'hiking') {
          const gain = get('ascent_m')
          if (gain && (!/^\d+$/.test(gain) || Number(gain) > 100000))
            throw Error(
              'Enter elevation gain in whole meters from 0 to 100,000.',
            )
          payload = {
            ...common,
            sport,
            meters,
            ...(gain ? { ascent_m: Number(gain) } : {}),
          }
        } else payload = { ...common, sport, meters }
      } else if (sport === 'dancing') {
        payload = { ...common, sport, genre: get('genre') }
      } else {
        if (!items.length || items.some((e) => !e.sets.length))
          throw Error('Add an exercise and at least one set per exercise.')
        payload = {
          ...common,
          sport,
          exercises: items.map(({ name, mode, sets }) => ({
            name: exerciseName(name),
            mode,
            sets,
          })),
        }
      }
      await send(payload)
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Check your entry.')
      wait(false)
    }
  }
  return (
    <form className="activity-form" autoComplete="off" onSubmit={submit}>
      <header className="row form-head">
        <button
          className="glass"
          aria-label="Cancel"
          type="button"
          onClick={back}
          disabled={busy}
        >
          <X size={21} />
        </button>
        <h1>{initial ? 'Edit activity' : 'New activity'}</h1>
      </header>
      <fieldset disabled={busy || !!pending}>
        <button
          type="button"
          className="change-sport"
          onClick={() => setPicking(true)}
        >
          <span className={'badge ' + sport}>
            <Icon />
          </span>
          {sports[sport].label}
          <ChevronRight size={18} aria-hidden />
        </button>
        {picking && (
          <SportSheet
            close={() => setPicking(false)}
            pick={(key) => {
              choose(key)
              setPicking(false)
            }}
          />
        )}
        <div className="fields">
          {customTime ? (
            <>
              <label>
                Finished at (optional)
                <input
                  type="datetime-local"
                  name="finish"
                  defaultValue={customTime}
                />
              </label>
              {initial ? (
                <small>Leave blank to keep the original time.</small>
              ) : (
                <button type="button" onClick={() => setCustomTime('')}>
                  Use now
                </button>
              )}
            </>
          ) : (
            <div className="row">
              <span>Finished at · Now</span>
              <button
                type="button"
                onClick={() =>
                  setCustomTime(localTime(new Date()).slice(0, 16))
                }
              >
                Change time
              </button>
            </div>
          )}
          <div className="duration grid grid-cols-3 gap-3">
            <label>
              Hours
              <input
                name="hours"
                placeholder="0"
                inputMode="numeric"
                type="number"
                min={0}
                max={168}
                defaultValue={initial ? Math.floor(initial.seconds / 3600) : ''}
              />
            </label>
            <label>
              Minutes
              <input
                placeholder="0"
                name="minutes"
                type="number"
                inputMode="numeric"
                min={0}
                max={59}
                defaultValue={
                  initial ? Math.floor(initial.seconds / 60) % 60 : ''
                }
              />
            </label>
            <label>
              Seconds
              <input
                placeholder="0"
                name="seconds"
                type="number"
                inputMode="numeric"
                min={0}
                max={59}
                defaultValue={initial ? initial.seconds % 60 : ''}
              />
            </label>
          </div>
          {(sport === 'walking' ||
            sport === 'running' ||
            sport === 'hiking') && (
            <label>
              Distance (km)
              <input
                name="km"
                inputMode="decimal"
                placeholder="0.000"
                required
                defaultValue={
                  initial?.metrics.meters ? initial.metrics.meters / 1000 : ''
                }
              />
            </label>
          )}
          {sport === 'hiking' && (
            <label>
              Elevation gain (m)
              <input
                name="ascent_m"
                inputMode="numeric"
                placeholder="Optional"
                defaultValue={initial?.metrics.ascent_m ?? ''}
              />
            </label>
          )}
          {sport === 'dancing' && (
            <label>
              Dance genre
              <select name="genre" required defaultValue={initial?.metrics.genre ?? ''}>
                <option value="" disabled>Choose a genre</option>
                {catalogue.genres.map((genre) => (
                  <option key={genre}>{genre}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        {sport === 'gym' && <Gym items={items} update={update} />}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="primary" disabled={busy}>
        {busy
          ? 'Saving…'
          : pending
            ? 'Retry save'
            : initial
              ? 'Save changes'
              : 'Save activity'}
      </button>
    </form>
  )
}
export function Activities({
  onSaved,
  children,
  setOverlay,
  period,
  refresh,
}: {
  onSaved?: (entry: Detail, created: boolean) => void
  children?: (open: (id: number) => void) => React.ReactNode
  setOverlay: (mode: 'form' | 'sheet' | null) => void
  period: number
  refresh: () => void
}) {
  const api = useMemo(() => journal(period), [period])
  const [scope, setScope] = useState<Scope>('group')
  const [selected, select] = useState<Detail>()
  const [form, edit] = useState<Sport>()
  const [picking, setPicking] = useState(false)
  useLayoutEffect(() => {
    setOverlay(form ? 'form' : picking ? 'sheet' : null)
  }, [form, picking, setOverlay])
  const [confirmation, confirmSave] = useState('')
  useEffect(() => {
    if (!confirmation) return
    const timer = window.setTimeout(() => confirmSave(''), 2000)
    return () => window.clearTimeout(timer)
  }, [confirmation])
  const journeyOffset = useRef(0)
  const journey = !!children
  const showingDetail = !!selected
  useLayoutEffect(() => {
    window.scrollTo(
      0,
      !form && !showingDetail && journey ? journeyOffset.current : 0,
    )
  }, [form, selected?.id, scope, journey, showingDetail])
  const [loading, wait] = useState(false)
  const [error, warn] = useState('')
  const fail = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && [401, 403, 409].includes(e.status)) refresh()
    },
    [refresh],
  )
  const selectedId = selected?.id

  useEffect(() => {
    if (!selectedId || form) return
    return watchVisible(async (current) => {
      try {
        const updated = await api.read(selectedId, scope)
        if (current()) select(updated)
      } catch (e) {
        if (!current()) return
        if (e instanceof ApiError && e.status === 404) select(undefined)
        else fail(e)
      }
    })
  }, [api, scope, selectedId, form, fail])
  async function open(id: number) {
    if (loading) return
    if (children) journeyOffset.current = window.scrollY
    wait(true)
    warn('')
    try {
      select(await api.read(id, scope))
    } catch (e) {
      fail(e)
      warn('Could not open this activity. Please refresh.')
    } finally {
      wait(false)
    }
  }
  function back() {
    confirmSave('')
    select(undefined)
    edit(undefined)
    warn('')
  }
  return (
    <>
      {children && (
        <div hidden={!!(form || selected)}>
          {children(open)}
          {error && <p role="alert">{error}</p>}
        </div>
      )}
      {(!children || form || selected) && (
        <section className="activities">
          {confirmation && selected && !form && (
            <div role="status" className="saved">
              <CircleCheck size={18} aria-hidden />
              {confirmation}
            </div>
          )}
          {form ? (
            <ActivityForm
              startSport={form}
              api={api}
              initial={selected}
              saved={(a) => {
                if (selected) feedback(true)
                onSaved?.(a, !selected)
                confirmSave(selected ? 'Changes saved' : 'Activity saved')
                select(a)
                edit(undefined)
              }}
              back={() => edit(undefined)}
              fail={fail}
            />
          ) : selected ? (
            <Details
              setOverlay={setOverlay}
              backLabel={children ? 'Back to Timeline' : 'All activities'}
              entry={selected}
              api={api}
              back={back}
              edit={() => {
                confirmSave('')
                edit(selected.sport)
              }}
              fail={fail}
            />
          ) : (
            <>
              <button
                className="primary"
                onClick={() => {
                  warn('')
                  setPicking(true)
                }}
                disabled={loading}
              >
                <Plus size={19} />
                Log activity
              </button>
              {picking && (
                <SportSheet
                  close={() => setPicking(false)}
                  pick={(key) => {
                    setPicking(false)
                    edit(key)
                  }}
                />
              )}
              <div className="row">
                <h3>{scope === 'mine' ? 'My history' : 'Group history'}</h3>
                {scope === 'group' ? (
                  <button disabled={loading} onClick={() => setScope('mine')}>
                    My history <ChevronRight size={17} />
                  </button>
                ) : (
                  <button disabled={loading} onClick={() => setScope('group')}>
                    <ArrowLeft size={17} />
                    Back to group
                  </button>
                )}
              </div>
              {error && <p role="alert">{error}</p>}
              {loading ? (
                <p role="status">Opening activity…</p>
              ) : (
                <History
                  key={scope}
                  api={api}
                  scope={scope}
                  open={open}
                  fail={fail}
                />
              )}
            </>
          )}
        </section>
      )}
    </>
  )
}
