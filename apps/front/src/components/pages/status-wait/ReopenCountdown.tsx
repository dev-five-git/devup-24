'use client'

import { useEffect, useState } from 'react'

import { PublicMessageText } from '@/components/public-status/PublicMessageText'
import { TOO_MANY_WHY } from '@/lib/rate-limit'

/**
 * The seconds count down and the same address opens again at 0 (09-6-3 39:40009). Nothing is
 * announced as they change (no live region), so a screen reader reads them once.
 */
export function ReopenCountdown({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds)

  // An effect, not a handler: nobody presses anything here. By the clock, because a browser
  // slows the timers of a tab in the background.
  useEffect(() => {
    const opensAt = Date.now() + seconds * 1000
    const timer = setInterval(() => {
      const next = Math.max(0, Math.ceil((opensAt - Date.now()) / 1000))
      setLeft(next)
      if (next > 0) return
      clearInterval(timer)
      window.location.reload()
    }, 1000)
    return () => clearInterval(timer)
  }, [seconds])

  return (
    <PublicMessageText id="reopens">
      {`${TOO_MANY_WHY}\n${left}초 뒤에 저절로 다시 열립니다.`}
    </PublicMessageText>
  )
}
