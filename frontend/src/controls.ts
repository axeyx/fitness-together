import {
  Capacitor,
  registerPlugin,
  type PluginListenerHandle,
} from '@capacitor/core'
import { useEffect, useEffectEvent, useState } from 'react'

const controls = registerPlugin<{
  display(options: {
    index: number
    journey?: boolean
    collection?: boolean
    settings?: boolean
    reward?: boolean
  }): Promise<{ visible: boolean; overlap?: number }>
  addListener(
    event: 'choose',
    cb: (value: { index: number }) => void,
  ): Promise<PluginListenerHandle>
  feedback(options: { success: boolean; sound?: boolean }): Promise<void>
}>('JournalControls')

const available =
  Capacitor.getPlatform() === 'ios' &&
  Capacitor.isPluginAvailable('JournalControls')

export function feedback(success = false) {
  if (available) void controls.feedback({ success }).catch(() => {})
}

export function rewardFeedback() {
  if (document.hidden) return
  if (available) {
    void controls.feedback({ success: true, sound: true }).catch(() => {})
  } else {
    // Browsers can block audio until the first user gesture.
    const sound = new Audio('/reward.wav')
    void sound.play().catch(() => {})
  }
}

// Keep the web controls until the native layer confirms it is available.
export function useNativeControls(
  index: number,
  select: (index: number) => void,
  journey = false,
  collection = false,
  settings = true,
  reward = false,
) {
  const [ready, setReady] = useState(false)
  const choose = useEffectEvent((next: number) => {
    if (index >= 0 && next >= 0 && next <= 4) select(next)
  })
  useEffect(() => {
    if (!available) return
    let current = true
    const listener = controls.addListener('choose', ({ index }) => {
      if (current) choose(index)
    })
    return () => {
      current = false
      void listener.then((l) => l.remove()).catch(() => {})
      void controls.display({ index: -1 }).catch(() => {})
    }
  }, [])
  useEffect(() => {
    if (!available) return
    let current = true
    void controls
      .display({ index, journey, collection, settings, reward })
      .then(({ visible, overlap }) => {
        if (!current) return
        if (visible)
          document.documentElement.style.setProperty(
            '--tab-overlap',
            (overlap ?? 0) + 'px',
          )
        setReady(visible)
      })
      .catch(() => {
        if (current) setReady(false)
      })
    return () => {
      current = false
    }
  }, [index, journey, collection, settings, reward])
  return ready
}
