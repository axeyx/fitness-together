import { useState, useEffect } from 'react'
import {
  CheckCircle2,
  Circle,
  LockKeyhole,
  Flag,
  UsersRound,
  Handshake,
  Mountain,
  LayoutGrid,
  CalendarCheck,
  HeartHandshake,
  RotateCcw,
  Sun,
  Dumbbell,
  BookOpen,
  CalendarDays,
  Zap,
  Infinity as Repeat,
  Target,
} from 'lucide-react'
import { ApiError } from './api'
import {
  journal,
  awardAmount,
  compact,
  labels,
  sports,
  type Weekly,
  type CollectionData,
} from './journal'
import { watchVisible } from './refresh'

function unlocked(u: { date: string; created_at: string | null }) {
  return u.created_at
    ? new Date(u.created_at).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : date(u.date)
}
function date(day: string) {
  return new Date(day + 'T00:00:00Z').toLocaleDateString(undefined, {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function WeeklyCard({
  weekly,
  page,
  browse,
}: {
  weekly: Weekly
  page: number
  browse: (n: number) => void
}) {
  const { quest: q, consistency: c, xp, history, last_page } = weekly
  const Count = q.activities >= q.target ? CheckCircle2 : Circle
  const SportCheck = q.sport_met ? CheckCircle2 : Circle
  return (
    <section
      className={q.completed_on ? 'weekly completed' : 'weekly'}
      aria-label="Weekly quests"
    >
      <div className="row">
        <h2>Weekly quests</h2>
        <strong className="reward">
          <Zap size={13} fill="currentColor" aria-hidden />
          {xp} XP
        </strong>
      </div>
      <p>
        Week of {date(q.week)}
        {q.completed_on && ' · Bonus earned'}
      </p>
      <div className="row quest-item">
        <Count size={20} aria-hidden />
        <b>
          Log {q.target} {q.target === 1 ? 'activity' : 'activities'}
        </b>
        <span>
          {Math.min(q.activities, q.target)} / {q.target}
        </span>
      </div>
      {q.sport && (
        <div className="row quest-item">
          <SportCheck size={20} aria-hidden />
          <b>{sports[q.sport].label} · 1 activity</b>
          <span>{q.sport_met} / 1</span>
        </div>
      )}
      {q.goal && (
        <div className="row quest-item">
          {q.progress >= q.amount ? (
            <CheckCircle2 size={20} />
          ) : (
            <Circle size={20} />
          )}
          <b>
            {
              {
                days: 'Active days',
                duration: 'Active minutes',
                effort: 'Total effort',
                sports: 'Different sports',
                members: 'Active members',
              }[q.goal]
            }
          </b>
          <span>
            {compact(Math.min(q.progress, q.amount))} / {compact(q.amount)}
          </span>
        </div>
      )}
      <progress
        aria-label="Weekly activity progress"
        value={Math.min(q.target, q.activities)}
        max={q.target}
      />
      <dl className="weeks">
        {(
          [
            ['Active weeks', c.active],
            ['Current streak', c.run],
            ['Best streak', c.best],
          ] as const
        ).map(([label, n]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd key={n}>{compact(n)}</dd>
          </div>
        ))}
      </dl>
      {history.length > 0 && (
        <details>
          <summary>Completed weeks</summary>
          {history.map((h) => (
            <div className="row" key={h.week}>
              <span>{date(h.week)}</span>
              <span>
                {h.target} {h.target === 1 ? 'activity' : 'activities'}
                {h.sport && ' · ' + sports[h.sport].label}
              </span>
            </div>
          ))}
          {last_page > 1 && (
            <div className="row">
              <button disabled={page === 1} onClick={() => browse(page - 1)}>
                Newer
              </button>
              {page} / {last_page}
              <button
                disabled={page === last_page}
                onClick={() => browse(page + 1)}
              >
                Older
              </button>
            </div>
          )}
        </details>
      )}
    </section>
  )
}

const awardIcons = {
  beginning: Flag,
  better_together: UsersRound,
  side_by_side: Handshake,
  beyond_barrier: Mountain,
  all_rounders: LayoutGrid,
  balanced_team: CalendarCheck,
  everyone_counts: HeartHandshake,
  comeback: RotateCcw,
  seasons: Sun,
  stronger_together: Dumbbell,
  our_story: BookOpen,
  active_weeks: CalendarDays,
  gym: sports.gym.icon,
  hiking: sports.hiking.icon,
  hiking_ascent: Mountain,
  high_ground: Flag,
  trail_mates: UsersRound,
  running: sports.running.icon,
  walking: sports.walking.icon,
  dancing: sports.dancing.icon,
}
function Badge({
  card,
  fresh,
}: {
  fresh: boolean
  card: CollectionData['cards'][number]
}) {
  const { key, target, value, unlocks } = card
  const [title, description, sport] = labels[key]
  const last = unlocks.at(-1)
  const Icon = awardIcons[key]
  const showProgress = !last || card.repeatable
  return (
    <article
      className={
        'award' +
        (last ? ' earned' : '') +
        (fresh && last ? ' just-earned' : '')
      }
    >
      <div className="row">
        <span className={'seal ' + (sport ?? 'general')}>
          <Icon size={22} aria-hidden />
        </span>
        <div>
          <small>
            {sport ? sports[sport].label : 'General'} ·{' '}
            {last ? 'Unlocked' : 'Locked'}
          </small>
          <h3>{title}</h3>
          {fresh && <b className="fresh">New</b>}
        </div>
        {last ? (
          <CheckCircle2 className="status-icon" size={18} aria-hidden />
        ) : (
          <LockKeyhole className="status-icon" size={15} aria-hidden />
        )}
      </div>
      <p>{description}</p>
      {showProgress && (
        <>
          <div className="row">
            <span>
              {awardAmount(key, value)} / {awardAmount(key, target)}
            </span>
            {!!last && <span>Next tier</span>}
          </div>
          <progress aria-label={title} value={value} max={target} />
        </>
      )}
      {last &&
        (last.tier === 0 ? (
          <strong>Earned {unlocked(last)}</strong>
        ) : (
          <details>
            <summary>
              {awardAmount(key, last.tier)} reached · {unlocked(last)}
            </summary>
            {unlocks
              .slice()
              .reverse()
              .map((u) => (
                <div className="row" key={u.tier}>
                  <span>{awardAmount(key, u.tier)}</span>
                  {unlocked(u)}
                </div>
              ))}
          </details>
        ))}
    </article>
  )
}

export function Collection({
  highlights,
  period,
  refresh,
}: {
  highlights: CollectionData['cards'][number]['key'][]
  period: number
  refresh: () => void
}) {
  const [repeat, choose] = useState(false)
  const [data, show] = useState<CollectionData>()
  const [error, failed] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(
    () =>
      watchVisible(async (current) => {
        try {
          const next = await journal(period).collection()
          if (current()) {
            show(next)
            failed(false)
          }
        } catch (e) {
          if (!current()) return
          failed(true)
          if (e instanceof ApiError && [401, 403, 409].includes(e.status)) {
            show(undefined)
            refresh()
          }
        }
      }, true),
    [period, refresh, attempt],
  )
  if (error)
    return (
      <button className="secondary" onClick={() => retry(attempt + 1)}>
        Retry loading Collection
      </button>
    )
  if (!data) return <p role="status">Loading achievements…</p>
  const cards = data.cards
    .filter((c) => c.repeatable === repeat)
    .sort(
      (a, b) =>
        Number(highlights.includes(b.key)) -
          Number(highlights.includes(a.key)) ||
        (b.unlocks.at(-1)?.created_at ?? '').localeCompare(
          a.unlocks.at(-1)?.created_at ?? '',
        ),
    )
  const earned = cards.filter((c) => c.unlocks.length).length
  return (
    <div className="collection">
      <div className="scope">
        {['Milestones', 'Repeatable'].map((title, i) => (
          <button
            key={title}
            aria-pressed={repeat === !!i}
            onClick={() => choose(!!i)}
          >
            {title}
            {data.cards.some(
              (c) => c.repeatable === !!i && highlights.includes(c.key),
            ) && <i aria-label="New unlocks" className="fresh-dot" />}
          </button>
        ))}
      </div>
      {!repeat && (
        <div className="collection-intro">
          <div className="row">
            <strong>Group achievements</strong>
            <span>
              {earned} of {cards.length} unlocked
            </span>
          </div>
          <div aria-hidden className="segments">
            {cards.map((c, i) => (
              <i key={c.key} className={i < earned ? 'filled' : ''} />
            ))}
          </div>
        </div>
      )}
      {(
        [
          [
            'Milestones',
            Target,
            data.unique_xp,
            cards.filter((c) => !c.repeatable),
          ],
          [
            'Repeatable',
            Repeat,
            data.tier_xp,
            cards.filter((c) => c.repeatable),
          ],
        ] as const
      )
        .filter((_, i) => !!i === repeat)
        .map(([title, Icon, xp, list]) => (
          <section key={title}>
            <div className="row">
              <h2>
                <Icon aria-hidden size={21} />
                {title}
              </h2>
              <strong className="reward">
                +{xp} XP {title === 'Milestones' ? 'each' : 'per tier'}
              </strong>
            </div>
            {list.map((card) => (
              <Badge
                fresh={highlights.includes(card.key)}
                key={card.key}
                card={card}
              />
            ))}
          </section>
        ))}
    </div>
  )
}
