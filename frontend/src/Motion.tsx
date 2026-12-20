import type { CSSProperties } from 'react'

// CSS handles the short flight and disables it completely for reduced motion.
export function Confetti() {
  return (
    <span aria-hidden="true" className="confetti">
      {Array.from({ length: 36 }, (_, i) => {
        const direction = (i * 137.5 * Math.PI) / 180
        const radius = 50 + ((i * 29) % 110)
        return (
          <i
            key={i}
            style={
              {
                '--x': Math.cos(direction) * radius + 'px',
                '--y': Math.sin(direction) * radius * 0.65 - 70 + 'px',
                '--spin': (i % 2 ? -1 : 1) * (220 + i * 13) + 'deg',
                animationDelay: (i % 7) * 24 + 'ms',
                background: [
                  '#caff69',
                  '#a596ff',
                  '#ff9973',
                  '#50dccc',
                  '#ffd255',
                  '#7161ff',
                ][i % 6],
              } as CSSProperties
            }
          />
        )
      })}
    </span>
  )
}
