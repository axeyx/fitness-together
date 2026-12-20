import { useState, useEffect } from 'react'
import { ChartColumn, ChevronDown } from 'lucide-react'
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts'
import { compact, sports, pace, localTime, clock, type Sport } from './journal'
import {
  useReport,
  duration,
  dayLabel,
  type Stats,
  type Point,
} from './reports'
import { feedback } from './controls'

type Filter = Sport | 'all'
const ranges = {
  week: 'This week',
  month: 'This month',
  year: 'This year',
  all: 'All time',
  custom: 'Custom dates',
}
const number = (n: number) => compact(n)
function trendDate(point: Point) {
  return point.unit === 'month'
    ? new Date(point.date + 'T12:00Z').toLocaleDateString(undefined, {
        month: 'short',
        year: '2-digit',
        timeZone: 'UTC',
      })
    : dayLabel(point.date, point.unit)
}

function Trend({
  series,
  kind,
}: {
  series: Point[]
  kind: 'sessions' | 'kilometres' | 'duration' | 'pace'
}) {
  const points = series.map((point) => ({
    ...point,
    label: trendDate(point),
    value:
      kind === 'pace'
        ? point.meters
          ? Math.round((point.seconds * 1000) / point.meters)
          : null
        : kind === 'kilometres'
          ? point.meters / 1000
          : kind === 'duration'
            ? point.seconds
            : point.count,
  }))
  const title =
    {
      sessions: 'Activities',
      kilometres: 'Distance (km)',
      duration: 'Dance time',
      pace: 'Pace (min/km)',
    }[kind] +
    ' by ' +
    series[0].unit
  const format = (n: number) =>
    kind === 'pace' ? clock(n) : kind === 'duration' ? duration(n) : number(n)
  return (
    <section className="trend" aria-label={title}>
      <h3>{title}</h3>
      <div className="plot">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart
            data={points}
            margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
            aria-label={title}
          >
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tickMargin={9}
              minTickGap={20}
              tick={{ fontSize: 11, fill: 'var(--sub)' }}
            />
            <YAxis
              width={kind === 'duration' ? 65 : 42}
              tickFormatter={format}
              allowDecimals={kind === 'kilometres'}
              orientation="right"
              tick={{ fontSize: 11, fill: 'var(--sub)' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: 'var(--soft)' }}
              isAnimationActive={false}
              contentStyle={{
                background: 'var(--paper)',
                border: '1px solid var(--line)',
                borderRadius: 14,
                fontSize: 13,
              }}
              formatter={(v) => [format(Number(v)), title.split(' by ')[0]]}
            />
            <Bar
              dataKey="value"
              maxBarSize={38}
              radius={[5, 5, 0, 0]}
              fill="var(--accent)"
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="sr-only">
        {points.map((p) => (
          <div className="row" key={p.date}>
            <span>{p.label}</span>
            <b>{p.value === null ? '—' : format(p.value)}</b>
          </div>
        ))}
      </div>
    </section>
  )
}

function Results({
  data: d,
  sport,
  mine,
  page,
  change,
}: {
  data: Stats
  sport: Filter
  mine: boolean
  page: number
  change: (n: number) => void
}) {
  const distance =
    sport === 'running' || sport === 'walking' || sport === 'hiking'
  const personalPace = mine && sport === 'running'
  const unit = distance
    ? 'kilometres'
    : sport === 'dancing'
      ? 'duration'
      : 'sessions'
  const metrics: [string, string | number][] = [
    [mine ? 'Active time' : 'Combined time', duration(d.seconds)],
    ['Active days', compact(d.days)],
    ['Active weeks', compact(d.weeks)],
    ['Best streak', compact(d.consistency.best) + ' wk'],
  ]
  if (distance)
    metrics.push(
      ['Distance', number(d.meters! / 1000) + ' km'],
      [
        sport === 'hiking'
          ? 'Longest hike'
          : sport === 'running'
            ? 'Longest run'
            : 'Longest walk',
        number(d.longest! / 1000) + ' km',
      ],
    )
  if (sport === 'hiking' && d.count) {
    metrics.push(
      [
        'Average speed',
        compact(Number(((d.meters! * 3.6) / d.seconds).toFixed(2))) + ' km/h',
      ],
      ['Elevation gain', d.ascent_m == null ? '—' : compact(d.ascent_m) + ' m'],
      [
        'Most gain in one hike',
        d.max_ascent_m == null ? '—' : compact(d.max_ascent_m) + ' m',
      ],
    )
  }
  if (personalPace)
    metrics.push(['Average pace', pace(d.meters!, d.seconds) + ' min/km'])
  if (sport === 'gym')
    metrics.push(
      [mine ? 'Sets' : 'Combined sets', compact(d.sets!)],
      [mine ? 'Reps' : 'Combined reps', compact(d.reps!)],
      [
        mine ? 'Weighted volume' : 'Combined weighted volume',
        number(d.volume_kg!) + ' kg',
      ],
    )
  return (
    <>
      <div className="report-total">
        <h2>
          {number(d.count)} {d.count === 1 ? 'activity' : 'activities'}
        </h2>
        <small>
          {d.from && d.to
            ? new Intl.DateTimeFormat(undefined, {
                timeZone: 'UTC',
                dateStyle: 'medium',
              }).formatRange(
                new Date(d.from + 'T12:00Z'),
                new Date(d.to + 'T12:00Z'),
              )
            : 'All time'}{' '}
          · {d.timezone}
        </small>
      </div>
      {!d.count ? (
        <div className="empty">
          <ChartColumn size={32} />
          <h3>No matching activities</h3>
          <p>Try another sport or date range.</p>
        </div>
      ) : (
        <>
          <dl className="report-grid">
            {metrics.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {sport === 'hiking' && d.ascent_count !== d.count && (
            <small>
              Elevation recorded for {compact(d.ascent_count ?? 0)} of{' '}
              {compact(d.count)} hikes.
            </small>
          )}
          {sport === 'gym' && <small>Volume counts weighted sets only.</small>}
          <Trend series={d.series} kind={unit} />
          {personalPace && <Trend series={d.series} kind="pace" />}
          {sport === 'all' && (
            <section className="breakdown">
              <h3>Activity mix</h3>
              {d.distribution.map((row) => {
                const Icon = sports[row.sport].icon
                return (
                  <div key={row.sport} className="mix-row">
                    <span className={'badge ' + row.sport}>
                      <Icon size={19} />
                    </span>
                    <div className="grow">
                      <div className="row">
                        <strong>{sports[row.sport].label}</strong>
                        <small>
                          {compact(row.count)} · {duration(row.seconds)}
                        </small>
                      </div>
                      <div className="mix-track">
                        <div
                          style={{ width: (row.count / d.count) * 100 + '%' }}
                        />
                      </div>
                    </div>
                  </div>
                )
              })}
            </section>
          )}
          {d.details && (
            <section className="breakdown">
              <h3>
                {sport === 'gym' ? 'Load history' : 'Dance genres · ' + d.distinct}
              </h3>
              {sport === 'gym' && (
                <small>
                  Heaviest weighted set per exercise and workout. Records cover
                  the selected dates. Other is excluded from records.
                </small>
              )}
              {!d.details.length && <p>No comparable weighted sets in this range.</p>}
              {d.details.map((item, i) => (
                <div className="report-line row" key={i}>
                  <div>
                    <strong>{item.label}</strong>
                    <small>
                      {'kg' in item
                        ? item.day
                        : compact(item.count) +
                          (item.count === 1 ? ' session' : ' sessions')}
                    </small>
                  </div>
                  {'kg' in item ? (
                    <div>
                      <strong>{number(item.kg)} kg</strong>
                      <small>Record {number(item.record)} kg</small>
                    </div>
                  ) : (
                    <b>{duration(item.seconds)}</b>
                  )}
                </div>
              ))}
              {(d.last_page ?? 1) > 1 && (
                <div className="row pager">
                  <button
                    disabled={page === 1}
                    onClick={() => change(page - 1)}
                  >
                    Previous
                  </button>
                  {page} / {d.last_page}
                  <button
                    disabled={page === d.last_page}
                    onClick={() => change(page + 1)}
                  >
                    Next
                  </button>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </>
  )
}

export default function Statistics({
  period,
  refresh,
}: {
  period: number
  refresh: () => void
}) {
  const [mine, personal] = useState(false)
  const [sport, filter] = useState<Filter>('all')
  const [range, choose] = useState<keyof typeof ranges>('week')
  const today = localTime(new Date()).slice(0, 10)
  const [from, start] = useState(today.slice(0, 8) + '01')
  const [to, end] = useState(today)
  const [page, change] = useState(1)
  const valid = range !== 'custom' || (from && to && from <= to)
  const query = new URLSearchParams({
    scope: mine ? 'mine' : 'group',
    sport,
    range,
    page: String(page),
  })
  if (mine)
    query.set(
      'timezone',
      Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    )
  if (range === 'custom') {
    query.set('from', from)
    query.set('to', to)
  }
  const { data, error, retry } = useReport<Stats>(
    period,
    valid ? 'statistics?' + query : '',
    refresh,
  )
  useEffect(() => {
    if (data?.last_page && page > data.last_page) change(data.last_page)
  }, [page, data])
  return (
    <section className="reports">
      <div className="scope" role="group" aria-label="Statistics scope">
        {['Group', 'Personal'].map((label, i) => (
          <button
            key={label}
            aria-pressed={mine === !!i}
            onClick={() => {
              personal(!!i)
              change(1)
              feedback()
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="report-filters">
        <label>
          <select
            aria-label="Sport"
            value={sport}
            onChange={(e) => {
              filter(e.target.value as Filter)
              change(1)
            }}
          >
            <option value="all">All activities</option>
            {Object.entries(sports).map(([key, v]) => (
              <option key={key} value={key}>
                {v.label}
              </option>
            ))}
          </select>
          <ChevronDown size={16} />
        </label>
        <label>
          <select
            aria-label="Date range"
            value={range}
            onChange={(e) => {
              choose(e.target.value as keyof typeof ranges)
              change(1)
            }}
          >
            {Object.entries(ranges).map(([key, v]) => (
              <option key={key} value={key}>
                {v}
              </option>
            ))}
          </select>
          <ChevronDown size={16} />
        </label>
        {range === 'custom' && (
          <>
            <label>
              From
              <input
                type="date"
                value={from}
                onChange={(e) => {
                  start(e.target.value)
                  change(1)
                }}
              />
            </label>
            <label>
              Through
              <input
                type="date"
                value={to}
                onChange={(e) => {
                  end(e.target.value)
                  change(1)
                }}
              />
            </label>
          </>
        )}
      </div>
      {!valid ? (
        <p role="alert">Choose a start date on or before the end date.</p>
      ) : (
        <>
          {error && (
            <button className="secondary" onClick={retry}>
              Retry loading statistics
            </button>
          )}
          {data ? (
            <Results
              data={data}
              sport={sport}
              mine={mine}
              page={page}
              change={change}
            />
          ) : (
            !error && <p role="status">Loading statistics…</p>
          )}
        </>
      )}
    </section>
  )
}
