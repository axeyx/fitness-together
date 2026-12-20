import { GroupHeader } from './Groups'
import type { Group } from './api'
import { compact, type Progression } from './journal'
import { useEffect, useRef } from 'react'

export function Ring({
  progress: p,
  previous,
}: {
  progress: Progression
  previous?: Progression
}) {
  const ref = useRef<SVGCircleElement>(null)
  const percent = (100 * p.level_xp) / p.level_cost
  const crossed = previous && p.level > previous.level
  const from = previous ? (100 * previous.level_xp) / previous.level_cost : 0
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const animation = ref.current?.animate(
      crossed
        ? [
            {
              strokeDashoffset: 100 - from,
              opacity: 1,
              offset: 0,
              easing: 'ease-in-out',
            },
            {
              strokeDashoffset: 0,
              opacity: 1,
              offset: 0.43,
              easing: 'ease-out',
            },
            { strokeDashoffset: 0, opacity: 0, offset: 0.57 },
            {
              strokeDashoffset: 100,
              opacity: 0,
              offset: 0.58,
              easing: 'ease-out',
            },
            { strokeDashoffset: 100 - percent, opacity: 1, offset: 1 },
          ]
        : [
            { strokeDashoffset: 100 - from },
            { strokeDashoffset: 100 - percent },
          ],
      {
        duration: crossed ? 1600 : 750,
        easing: crossed ? 'linear' : 'ease-out',
      },
    )
    return () => animation?.cancel()
  }, [from, percent, crossed])
  return (
    <div
      className={crossed ? 'level-ring crossing' : 'level-ring'}
      role="progressbar"
      aria-label="Current level XP"
      aria-valuenow={p.level_xp}
      aria-valuemax={p.level_cost}
      aria-valuemin={0}
    >
      <svg viewBox="0 0 120 120" aria-hidden>
        <circle cx="60" cy="60" r="52" stroke="var(--ring-track)" />
        <circle
          ref={ref}
          cx="60"
          cy="60"
          r="52"
          pathLength="100"
          stroke="currentColor"
          strokeDasharray="100"
          strokeDashoffset={100 - percent}
          strokeLinecap={percent ? 'round' : 'butt'}
          transform="rotate(-90 60 60)"
        />
      </svg>
      <h2 key={p.level}>Level {compact(p.level)}</h2>
      <small>
        {compact(p.level_xp)} / {compact(p.level_cost)} XP
      </small>
    </div>
  )
}
export function LevelCard({
  onInvite,
  group,
  progress: p,
  previous,
}: {
  onInvite: () => void
  group: Group
  progress: Progression
  previous?: Progression
}) {
  return (
    <section className="level-card" aria-label="Group progress">
      <GroupHeader group={group} onInvite={onInvite} />
      <Ring progress={p} previous={previous} />
      <div
        className="lifetime"
        data-xp={p.lifetime_xp}
        aria-label={p.lifetime_xp + ' lifetime XP'}
      >
        {compact(p.lifetime_xp)} lifetime XP
      </div>
      <div className="next-level">
        {compact(p.remaining_xp)} XP to level {compact(p.level + 1)}
      </div>
    </section>
  )
}
