import { Award, CalendarCheck, TrendingUp } from 'lucide-react'
import { ActivityRow } from './Activities'
import { compact, labels, awardAmount } from './journal'
import { useReport, dayLabel, duration, type Journey } from './reports'
import { useRef, useEffect, useState } from 'react'

type Props = { period: number; refresh: () => void; open: (id: number) => void }
export function Timeline(props: Props) {
  return (
    <section className="timeline" aria-label="Group timeline">
      <Page {...props} />
    </section>
  )
}
function Page({
  period,
  refresh,
  open,
  before,
  previous,
}: { before?: number; previous?: string } & Props) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  const { data, error, retry } = useReport<Journey>(
    period,
    'journey?timezone=' +
      encodeURIComponent(zone) +
      (before ? '&before=' + before : ''),
    refresh,
  )
  const more = useRef<HTMLButtonElement>(null)
  const [load, setLoad] = useState(false)
  useEffect(() => {
    const el = more.current
    if (!el || !window.IntersectionObserver) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setLoad(true)
      },
      { rootMargin: '240px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [data?.next, load])
  return (
    <>
      {error && <button onClick={retry}>Retry loading timeline</button>}
      {!data && !error && <p role="status">Loading timeline…</p>}
      {!before && data && !data.chapters.length && (
        <p>Your first activity will start the group’s story.</p>
      )}
      {data?.chapters.map((c) => (
        <article key={c.month}>
          {c.month !== previous && (
            <header>
              <h3>{dayLabel(c.month + '-01', 'month')}</h3>
              <small>
                {compact(c.count)} {c.count === 1 ? 'activity' : 'activities'} ·{' '}
                {duration(c.seconds)} combined · {compact(c.xp)} XP
              </small>
            </header>
          )}
          {c.events.map((event) => {
            const key = event.type + event.id
            if (event.type === 'activity')
              return (
                <ActivityRow
                  key={key}
                  entry={event.entry}
                  open={open}
                  logged={event.created_at}
                />
              )
            const Icon =
              event.type === 'quest'
                ? CalendarCheck
                : event.type === 'level'
                  ? TrendingUp
                  : Award
            const title =
              event.type === 'quest'
                ? 'Weekly quests completed'
                : event.type === 'level'
                  ? 'Reached level ' + compact(event.id)
                  : labels[event.key][0] +
                    (event.tier
                      ? ' · ' + awardAmount(event.key, event.tier)
                      : '')
            return (
              <div key={key} className="milestone">
                <span className="badge">
                  <Icon size={19} />
                </span>
                <div className="grow">
                  <strong>{title}</strong>
                  <small>
                    {new Date(event.created_at).toLocaleString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                    {event.type === 'quest'
                      ? ' · Week of ' + dayLabel(event.week)
                      : event.type === 'achievement'
                        ? ' · Achievement'
                        : ''}
                  </small>
                </div>
                {event.xp > 0 && <b>+{event.xp} XP</b>}
              </div>
            )
          })}
        </article>
      ))}
      {data?.next &&
        (load ? (
          <Page
            key={data.next}
            before={data.next}
            period={period}
            refresh={refresh}
            open={open}
            previous={data.chapters.at(-1)?.month}
          />
        ) : (
          <button
            className="secondary"
            ref={more}
            onClick={() => setLoad(true)}
          >
            Load earlier events
          </button>
        ))}
    </>
  )
}
