import { use, useEffect, useEffectEvent, useState } from 'react'

import { LiveContext } from '@/components/layout/live-context'
import { leftText } from '@/lib/maintenance-text'

/** The server ends a turn within 5 seconds of its time. */
const OVERDUE_MS = 6000

/**
 * "38분", going down by itself (명세 31:43264). Once it is over the lists are asked for again until
 * the turn is no longer among them: nothing tells of it when no target is checked (일시 정지).
 */
export function useTimeLeft(
  /** Counted by the server: the clock of this browser may be wrong. */
  ms: number,
): string {
  const live = use(LiveContext)
  const [shown, setShown] = useState({ ms, text: leftText(ms) })
  const over = useEffectEvent(() => live?.refresh())
  useEffect(() => {
    const until = Date.now() + ms
    let ask = Math.max(until, Date.now()) + OVERDUE_MS
    const timer = setInterval(() => {
      const now = Date.now()
      setShown((was) => {
        const text = leftText(until - now)
        return was.ms === ms && was.text === text ? was : { ms, text }
      })
      if (now < ask) return
      ask = now + OVERDUE_MS
      over()
    }, 1000)
    return () => clearInterval(timer)
  }, [ms])
  // Another end, or a fresh count: at once, not at the next second.
  return shown.ms === ms ? shown.text : leftText(ms)
}
