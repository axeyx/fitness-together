import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import {
  type Contributions,
  type Progression,
  type Detail,
  compact,
  awardAmount,
  labels,
} from './journal'
import { Confetti } from './Motion'
import { Ring } from './LevelCard'
import { rewardFeedback } from './controls'
import { CloseButton } from './CloseButton'

export type Reward = {
  result: Contributions
  previous?: Progression
  entry?: Detail
  away: boolean
  delta: number
  level: boolean
}
function Counter({ total }: { total: number }) {
  const [n, set] = useState(0)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      set(total)
      return
    }
    let frame = 0
    const start = performance.now()
    function tick(t: number) {
      const progress = Math.min(1, Math.max(0, (t - start) / 700))
      set(Math.round(progress * total))
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [total])
  return <strong aria-label={total + ' group XP'}>+{compact(n)} XP</strong>
}

export function Rewards({
  reward,
  close,
}: {
  reward: Reward
  close: () => void
}) {
  const { result, entry, away, previous, level, delta } = reward
  const { updates, weekly, progression } = result
  const q = weekly.quest
  const recent = updates.recent
  const achievements = recent.filter((e) => e.kind === 'achievement')
  const quest = recent.some((e) => e.kind === 'quest')
  const major = level || achievements.some((e) => !e.tier)
  const title = away
    ? 'While you were away'
    : level
      ? 'Group level up!'
      : achievements.length
        ? 'Achievement unlocked'
        : quest
          ? 'Weekly challenges complete'
          : entry
            ? 'Activity saved'
            : 'Group progress'
  const dialog = useRef<HTMLDialogElement>(null)
  const timeout = useEffectEvent(close)
  const duration = major || away ? 8500 : 4200
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    rewardFeedback()
    const timer = window.setTimeout(() => timeout(), duration)
    return () => window.clearTimeout(timer)
  }, [duration])
  return (
    <dialog
      ref={dialog}
      className={'reward-note' + (level ? ' level-up' : '')}
      aria-labelledby="reward-title"
      onCancel={(event) => event.preventDefault()}
    >
      {major && <Confetti />}
      <div className="reward-scroll">
        <header>
          <strong id="reward-title">{title}</strong>
          <CloseButton label="Dismiss progress" onClick={close} />
        </header>
        <div className="reward-body">
          {level && <Ring progress={progression} previous={previous} />}
          <div className="reward-copy">
            <div className="reward-count">
              <Counter total={delta} />
              {entry && <span>{compact(entry.effort ?? 0)} effort</span>}
            </div>
            {!level && (
              <>
                <progress
                  value={progression.level_xp}
                  max={progression.level_cost}
                  aria-label="Group level progress"
                />
                <small>
                  Level {compact(progression.level)} ·{' '}
                  {compact(progression.level_xp)} /{' '}
                  {compact(progression.level_cost)} XP
                </small>
              </>
            )}
            {quest && <b>Weekly bonus +{weekly.xp} XP</b>}
            {achievements.slice(0, 3).map((e) => (
              <b key={e.source}>
                {e.code && labels[e.code][0]}
                {e.code && e.tier ? ' · ' + awardAmount(e.code, e.tier) : ''}
              </b>
            ))}
            {(achievements.length > 3 ||
              (away && updates.new_keys.length > 3)) && (
              <small>More in Collection</small>
            )}
            {!quest && !achievements.length && (
              <small>
                Weekly activities · {Math.min(q.activities, q.target)} /{' '}
                {q.target}
              </small>
            )}
          </div>
        </div>
      </div>
      <div
        className="reward-timer"
        aria-hidden="true"
        style={{ animationDuration: duration + 'ms' }}
      />
    </dialog>
  )
}
