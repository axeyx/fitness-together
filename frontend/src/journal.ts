import { request } from './api'
import {
  Dumbbell,
  Footprints,
  Music2,
  Activity,
  MountainSnow,
} from 'lucide-react'
export const sports = {
  walking: { label: 'Walking', icon: Footprints },
  hiking: { label: 'Hiking', icon: MountainSnow },
  running: { label: 'Running', icon: Activity },
  dancing: { label: 'Dancing', icon: Music2 },
  gym: { label: 'Gym', icon: Dumbbell },
}
export type Sport = keyof typeof sports
export const modes = {
  weighted: 'Weighted',
  bodyweight: 'Bodyweight',
  assisted: 'Assisted',
  timed: 'Timed',
}
export type Mode = keyof typeof modes
export type WorkoutSet = { reps?: number; kg?: string; seconds?: number }
export type Movement = {
  name: string
  mode: Mode
  sets: WorkoutSet[]
}
export type Scope = 'mine' | 'group'
export type Entry = {
  id: number
  sport: Sport
  seconds: number
  started_at: string
  completed_at: string
  own: boolean
  former: boolean
  author: string
  metrics: {
    meters?: number
    ascent_m?: number
    genre?: string
    sets?: number
    volume_kg?: number
  }
}
export type ActivityInput = {
  retry_key: string
  completed_at: string
  seconds: number
  revision?: number
} & (
  | { sport: 'hiking'; meters: number; ascent_m?: number }
  | { sport: 'running' | 'walking'; meters: number }
  | { sport: 'dancing'; genre: string }
  | { sport: 'gym'; exercises: Movement[] }
)
export type Detail = Entry & {
  effort?: number
  revision?: number
  exercises?: Movement[]
}
// Keep only the highest observed level during this membership view.
export function elapsed(seconds: number) {
  return seconds >= 3600
    ? Math.floor(seconds / 3600) + 'h ' + clock(seconds % 3600) + ' min'
    : clock(seconds) + ' min'
}
export type Progression = {
  lifetime_xp: number
  level: number
  level_xp: number
  level_cost: number
  remaining_xp: number
}
type Quest = {
  goal?: 'days' | 'sports' | 'duration' | 'members' | 'effort' | null
  progress: number
  amount: number
  week: string
  completed_on: string | null
  target: number
  sport: Sport | null
}
export type Weekly = {
  quest: Quest & { activities: number; sport_met: number; version: number }
  consistency: { active: number; run: number; best: number }
  history: Quest[]
  last_page: number
  xp: number
}
export type AwardKey =
  | Sport
  | 'high_ground'
  | 'trail_mates'
  | 'hiking_ascent'
  | 'beginning'
  | 'better_together'
  | 'side_by_side'
  | 'beyond_barrier'
  | 'all_rounders'
  | 'balanced_team'
  | 'everyone_counts'
  | 'comeback'
  | 'seasons'
  | 'stronger_together'
  | 'our_story'
  | 'active_weeks'
export type CollectionData = {
  cards: {
    key: AwardKey
    value: number
    repeatable: boolean
    target: number
    unlocks: { tier: number; date: string; created_at: string | null }[]
  }[]
  unique_xp: number
  tier_xp: number
}
export type Updates = {
  latest: number
  unseen: number
  delta: number
  new_keys: AwardKey[]
  recent: {
    event_id: number
    kind: 'activity' | 'quest' | 'achievement' | 'level'
    source: number
    xp: number
    code: AwardKey | null
    tier: number | null
  }[]
}
export type Contributions = {
  updates: Updates
  weekly: Weekly
  progression: Progression
  data: { name: string; self: boolean; effort: number; rank: number }[]
  meta: { last_page: number; activity_xp: number }
}
type Page = { data: Entry[]; meta: { last_page: number } }
export function journal(period: number) {
  const base = '/journal/' + period
  const path = base + '/activities'
  return {
    period,
    seen: (area: 'collection' | 'journey', through: number) =>
      request<void>(base + '/seen', 'POST', { area, through }),
    collection: () => request<CollectionData>(base + '/collection'),
    contributions: (page: number, history = 1) =>
      request<Contributions>(
        base + '/contributions?page=' + page + '&history=' + history,
      ),
    list: (scope: Scope, page: number) =>
      request<Page>(path + '?scope=' + scope + '&page=' + page),
    read: async (id: number, scope: Scope) =>
      (await request<{ data: Detail }>(path + '/' + id + '?scope=' + scope))
        .data,
    save: async (data: ActivityInput, id?: number) =>
      (
        await request<{ data: Detail }>(
          id ? path + '/' + id : path,
          id ? 'PATCH' : 'POST',
          data,
        )
      ).data,
    remove: (a: Detail) =>
      request<void>(path + '/' + a.id, 'DELETE', { revision: a.revision }),
  }
}
export type JournalApi = ReturnType<typeof journal>
export function clock(seconds: number) {
  return [Math.floor(seconds / 60), String(seconds % 60).padStart(2, '0')].join(
    ':',
  )
}
export function localTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 19)
}
export function toMeters(input: string) {
  const km = input.trim().replace(',', '.')
  if (!/^\d{1,5}(\.\d{1,5})?$/.test(km))
    throw Error('Use kilometres with up to three decimal places.')
  const meters = Math.round(Number(km) * 1000)
  if (meters < 1 || meters > 10000000)
    throw Error('Distance must be between 0.001 and 10,000 km.')
  return meters
}
export function pace(meters: number, seconds: number) {
  return clock(Math.round((seconds * 1000) / meters))
}
export function summary(a: Entry) {
  const { meters, genre, sets } = a.metrics
  return [
    meters ? compact(meters / 1000) + ' km' : (genre ?? sets + ' sets'),
    elapsed(a.seconds),
  ].join(' · ')
}
export function move<T>(items: T[], index: number, direction: number) {
  const next = items.slice()
  next.splice(index + direction, 0, ...next.splice(index, 1))
  return next
}

const short = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumSignificantDigits: 3,
})
export function compact(n: number) {
  return Math.abs(n) >= 1000 ? short.format(n) : n.toLocaleString()
}
export function awardAmount(key: AwardKey, n: number) {
  if (key === 'high_ground' || key === 'hiking_ascent') return compact(n) + ' m'
  if (key === 'walking' || key === 'running' || key === 'hiking')
    return compact(n / 1000) + ' km'
  if (key === 'dancing')
    return [
      compact(Math.floor(n / 3600)) + 'h',
      Math.floor((n % 3600) / 60) + 'm',
      (n % 60) + 's',
    ]
      .filter((part, i) => parseInt(part) || (!n && !i))
      .join(' ')
  return compact(n)
}

export const labels: Record<AwardKey, [string, string, Sport?]> = {
  beginning: ['The Beginning', 'Log your group’s first activity.'],
  better_together: [
    'Better Together',
    'Two members log activities on the same day.',
  ],
  side_by_side: [
    'Side by Side',
    'Two or more members log activities on 10 different days.',
  ],
  beyond_barrier: [
    'Beyond the Barrier',
    'Stay active for four consecutive weeks.',
  ],
  all_rounders: ['All-Rounders', 'Log a walk, run, dance and gym session.'],
  balanced_team: [
    'Balanced Team',
    'Log a walk, run, dance and gym session in one week.',
  ],
  everyone_counts: [
    'Everyone Counts',
    'Every full-week member logs an activity. Requires two or more and unlocks after Sunday.',
  ],
  comeback: ['The Comeback', 'Log an activity after 14 full days away.'],
  seasons: ['Through the Seasons', 'Log an activity in all four seasons.'],
  stronger_together: [
    'Stronger Together',
    'Two or more members log gym workouts on 100 different days.',
    'gym',
  ],
  our_story: ['Our Story', 'Log activities at least a year apart.'],
  gym: ['Gym sessions', 'Count every gym workout.', 'gym'],
  hiking: ['Hiking distance', 'Combine your hiking distances.', 'hiking'],
  hiking_ascent: [
    'Total ascent',
    'Add up elevation gained on hikes.',
    'hiking',
  ],
  high_ground: [
    'High Ground',
    'Gain 500 m of elevation on a single hike.',
    'hiking',
  ],
  trail_mates: [
    'Trail Mates',
    'Two or more members log hikes on the same day.',
    'hiking',
  ],
  walking: ['Walking distance', 'Combine your walking distances.', 'walking'],
  running: ['Running distance', 'Combine your running distances.', 'running'],
  dancing: ['Dance time', 'Add up time spent dancing.', 'dancing'],
  active_weeks: ['Active weeks', 'Log at least one activity in a week.'],
}
