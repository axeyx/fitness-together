// Only the account check owns a timer. Views subscribe to revision changes.
export function changed() {
  window.dispatchEvent(new Event('journal-change'))
}
export function watchVisible(
  read: (current: () => boolean) => Promise<void | boolean>,
  immediate = false,
  poll = false,
) {
  let active = true,
    running = false,
    queued = false,
    delay = 4000
  let timer: number | undefined
  function schedule() {
    if (active && poll && !document.hidden)
      timer = window.setTimeout(update, delay)
  }
  async function update() {
    window.clearTimeout(timer)
    if (document.hidden || !active) return
    if (running) {
      queued = true
      return
    }
    running = true
    try {
      const ok = await read(() => active)
      delay = ok === false ? Math.min(delay * 2, 32000) : 4000
    } finally {
      running = false
      if (queued) {
        queued = false
        void update()
      } else schedule()
    }
  }
  document.addEventListener('visibilitychange', update)
  window.addEventListener('online', update)
  if (!poll) window.addEventListener('journal-change', update)
  if (immediate) void update()
  else schedule()
  return () => {
    active = false
    window.clearTimeout(timer)
    document.removeEventListener('visibilitychange', update)
    window.removeEventListener('online', update)
    window.removeEventListener('journal-change', update)
  }
}
