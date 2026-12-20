import { useState, useEffect } from 'react'
import { ApiError, request } from './api'
import { watchVisible } from './refresh'
import { compact } from './journal'
import type { Entry, AwardKey, Sport } from './journal'

type Event = {
  created_at: string
  event_id: number
  day: string
  id: number
  xp: number
} & (
  | { type: 'activity'; entry: Entry }
  | { type: 'quest'; week: string }
  | { type: 'achievement'; key: AwardKey; tier: number }
  | { type: 'level' }
)
export type Journey = {
  timezone: string
  next: number | null
  chapters: {
    month: string
    count: number
    seconds: number
    xp: number
    events: Event[]
  }[]
}
export type Point = {
  date: string
  unit: 'day' | 'month' | 'year'
  count: number
  seconds: number
  meters: number
}
export type Stats = {
  count: number
  seconds: number
  days: number
  weeks: number
  timezone: string
  from: string | null
  to: string | null
  consistency: { run: number; best: number }
  series: Point[]
  distribution: { sport: Sport; count: number; seconds: number }[]
  meters?: number
  longest?: number
  ascent_m?: number | null
  max_ascent_m?: number | null
  ascent_count?: number
  sets?: number
  reps?: number
  volume_kg?: number
  distinct?: number
  last_page?: number
  details?: ({ label: string } & (
    | { kg: number; record: number; day: string }
    | { count: number; seconds: number }
  ))[]
}

export function useReport<T>(
  period: number,
  path: string,
  refresh: () => void,
) {
  const url = '/journal/' + period + '/' + path
  const [result, set] = useState<{ url: string; value: T }>()
  const [error, fail] = useState('')
  const [attempt, retry] = useState(0)
  useEffect(() => {
    if (!path) return
    return watchVisible(async (current) => {
      try {
        const value = await request<T>(url)
        if (current()) {
          set({ url, value })
          fail('')
        }
      } catch (e) {
        if (!current()) return
        if (e instanceof ApiError && [401, 403, 409].includes(e.status)) {
          set(undefined)
          refresh()
        }
        fail(url)
      }
    }, true)
  }, [url, path, refresh, attempt])
  return {
    data: result?.url === url ? result.value : undefined,
    error: error === url,
    retry: () => retry((n) => n + 1),
  }
}

export function dayLabel(day: string, unit: Point['unit'] = 'day') {
  return new Date(day + 'T12:00:00Z').toLocaleDateString(undefined, {
    timeZone: 'UTC',
    year: unit === 'day' ? undefined : 'numeric',
    month: unit === 'year' ? undefined : unit === 'month' ? 'long' : 'short',
    day: unit === 'day' ? 'numeric' : undefined,
  })
}
export function duration(seconds: number) {
  return (
    [
      compact(Math.floor(seconds / 3600)) + 'h',
      Math.floor((seconds % 3600) / 60) + 'm',
      (seconds % 60) + 's',
    ]
      .filter((v) => parseInt(v))
      .join(' ') || '0s'
  )
}
