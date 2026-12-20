import { ExerciseName } from './ExerciseName'
import { ChevronUp, ChevronDown, Plus, Trash2 } from 'lucide-react'
import { modes, move, type Mode, type Movement } from './journal'

function Order({
  index,
  count,
  kind,
  change,
}: {
  index: number
  count: number
  kind: string
  change: (direction: number) => void
}) {
  return (
    <div className="flex">
      {count > 1 && (
        <>
          <button
            type="button"
            aria-label={'Move ' + kind + ' up'}
            disabled={!index}
            onClick={() => change(-1)}
          >
            <ChevronUp size={18} />
          </button>
          <button
            type="button"
            aria-label={'Move ' + kind + ' down'}
            disabled={index === count - 1}
            onClick={() => change(1)}
          >
            <ChevronDown size={18} />
          </button>
        </>
      )}
      <button
        type="button"
        className="danger"
        aria-label={'Remove ' + kind}
        onClick={() => change(0)}
      >
        <Trash2 size={16} />
      </button>
    </div>
  )
}
function ModeChoice({ mode, set }: { mode: Mode; set: (v: Mode) => void }) {
  return (
    <label>
      Tracking mode
      <select value={mode} onChange={(e) => set(e.target.value as Mode)}>
        {Object.entries(modes).map(([v, name]) => (
          <option key={v} value={v}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Gym({
  items,
  update,
}: {
  items: Movement[]
  update: (v: Movement[]) => void
}) {
  return (
    <div className="gym">
      {items.map((e, i) => {
        function patch(changes: Partial<Movement>) {
          update(
            items.map((item, k) => (k === i ? { ...e, ...changes } : item)),
          )
        }
        return (
          <div key={i} className="panel">
            <div className="row">
              <h3>Exercise {i + 1}</h3>
              <Order
                kind="exercise"
                count={items.length}
                index={i}
                change={(d) =>
                  update(
                    d ? move(items, i, d) : items.filter((_, k) => k !== i),
                  )
                }
              />
            </div>
            <ExerciseName value={e.name} change={(name) => patch({ name })} />
            <ModeChoice
              mode={e.mode}
              set={(mode) => patch({ mode, sets: e.sets.map(() => ({})) })}
            />
            {e.sets.map((s, j) => {
              function field(
                key: 'seconds' | 'reps' | 'kg',
                label: string,
                max: number,
                min = 1,
              ) {
                return (
                  <label>
                    {label}
                    <input
                      type="number"
                      inputMode={key === 'kg' ? 'decimal' : 'numeric'}
                      min={min}
                      max={max}
                      step={key === 'kg' ? 0.01 : 1}
                      required={key !== 'kg' || e.mode !== 'bodyweight'}
                      value={s[key] ?? ''}
                      onChange={(event) => {
                        const raw = event.target.value
                        const value =
                          raw === ''
                            ? undefined
                            : key === 'kg'
                              ? raw
                              : Number(raw)
                        patch({
                          sets: e.sets.map((set, k) =>
                            k === j ? { ...set, [key]: value } : set,
                          ),
                        })
                      }}
                    />
                  </label>
                )
              }
              return (
                <div className="set-line" key={j}>
                  <div className="row">
                    <strong>Set {j + 1}</strong>
                    <Order
                      kind="set"
                      count={e.sets.length}
                      index={j}
                      change={(d) =>
                        patch({
                          sets: d
                            ? move(e.sets, j, d)
                            : e.sets.filter((_, k) => k !== j),
                        })
                      }
                    />
                  </div>
                  <div
                    className={
                      e.mode === 'timed'
                        ? 'grid grid-cols-1'
                        : 'grid grid-cols-2 gap-3'
                    }
                  >
                    {e.mode === 'timed' ? (
                      field('seconds', 'Set seconds', 86400)
                    ) : (
                      <>
                        {field('reps', 'Reps', 1000)}
                        {field(
                          'kg',
                          e.mode === 'assisted'
                            ? 'Assistance (kg)'
                            : e.mode === 'bodyweight'
                              ? 'Added kg (opt.)'
                              : 'Load (kg)',
                          2000,
                          e.mode === 'bodyweight' ? 0 : 0.01,
                        )}
                      </>
                    )}
                  </div>
                </div>
              )
            })}
            <button
              type="button"
              disabled={e.sets.length >= 30}
              onClick={() => patch({ sets: [...e.sets, {}] })}
            >
              <Plus size={18} />
              Add set
            </button>
          </div>
        )
      })}
      <button
        type="button"
        className="secondary"
        disabled={items.length >= 30}
        onClick={() =>
          update([...items, { name: '', mode: 'weighted', sets: [{}] }])
        }
      >
        <Plus size={18} />
        Add exercise
      </button>
    </div>
  )
}
