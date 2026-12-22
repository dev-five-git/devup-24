'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'

import { Button } from '@/components/common/Button'
import { TOO_MANY_TITLE } from '@/lib/rate-limit'

import { PublicMessage } from './PublicMessage'

const never = () => () => undefined

/**
 * 요청이 너무 많음 (09-6-3 39:40009, 09-6-4 39:40041, NFR-004): the seconds count down and the
 * same address opens again at 0. Nothing is announced as they change (no live region), so a
 * screen reader reads them once. The server's HTML is 09-6-4, for a browser without scripts:
 * the number stands still there, so it has a link instead.
 */
export function TooManyRequests({
  seconds,
  path,
}: {
  seconds: number
  path: string
}) {
  const scripted = useSyncExternalStore(
    never,
    () => true,
    () => false,
  )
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
    <PublicMessage
      icon="hourglass-medium"
      text={`요청이 많아 잠시 멈췄습니다.\n${left}초 뒤에 ${scripted ? '저절로 다시 열립니다.' : '다시 열 수 있습니다.'}`}
      title={TOO_MANY_TITLE}
    >
      {!scripted && (
        <Button href={path} tall variant="secondary">
          다시 열기
        </Button>
      )}
    </PublicMessage>
  )
}
