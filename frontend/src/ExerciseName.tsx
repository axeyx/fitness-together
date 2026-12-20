import { useEffect, useId, useState } from 'react'
import { searchExercises } from './exerciseSearch'

export function ExerciseName({
  value,
  change,
}: {
  value: string
  change: (name: string) => void
}) {
  const id = useId()
  const [open, show] = useState(false)
  const [active, highlight] = useState(-1)
  const options = open ? searchExercises(value) : []

  useEffect(() => {
    if (open && active >= 0)
      document.getElementById(id + '-' + active)?.scrollIntoView({ block: 'nearest' })
  }, [active, id, open])

  function choose(name: string) {
    change(name)
    show(false)
    highlight(-1)
  }

  return (
    <div className="exercise-name">
      <label htmlFor={id}>Exercise name</label>
      <input
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? id + '-list' : undefined}
        aria-activedescendant={open && active >= 0 ? id + '-' + active : undefined}
        placeholder="Search exercises"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        maxLength={100}
        required
        value={value}
        onFocus={(event) => {
          event.target.select()
          show(true)
          highlight(-1)
        }}
        onClick={() => show(true)}
        onBlur={() => show(false)}
        onChange={(event) => {
          change(event.target.value)
          show(true)
          highlight(-1)
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Escape') {
            show(false)
          } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            show(true)
            const next = event.key === 'ArrowDown' ? active + 1 : active - 1
            highlight(!open || next < 0 || next >= options.length ? 0 : next)
          } else if (open && event.key === 'Enter') {
            event.preventDefault()
            if (active >= 0 || options.length > 1 || value.toLowerCase() === 'other')
              choose(options[Math.max(0, active)])
          }
        }}
      />
      {open && (
        <div key={value} id={id + '-list'} role="listbox" aria-label="Exercise suggestions">
          {options.map((name, i) => (
            <button
              type="button"
              role="option"
              key={name}
              id={id + '-' + i}
              tabIndex={-1}
              aria-selected={active === i}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(name)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
