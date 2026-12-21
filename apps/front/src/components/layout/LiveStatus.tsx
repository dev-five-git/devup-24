'use client'

import { useRouter } from 'next/navigation'
import { type ReactNode, useEffect, useEffectEvent, useState } from 'react'

import { eventTime } from '@/lib/timezone'

import { LiveContext } from './live-context'

/** SCR-03-7: "30초마다 저절로 다시 연결합니다". */
export const RETRY_MS = 30_000
/** Several checks finishing together cause one refresh. */
export const REFRESH_DELAY_MS = 1000

/**
 * Keeps the signed-in screens live (SCR-03 화면 설명 12: 5초 안에 반영): listens to the API's
 * server-sent "check" events and re-renders the server components; on a dropped connection
 * LiveBadge and ConnectionBanner show SCR-03-7 and it retries every 30 seconds.
 */
export function LiveStatus({
  children,
  timezone,
}: {
  children: ReactNode
  timezone: string
}) {
  const router = useRouter()
  const [online, setOnline] = useState(true)
  // The page was rendered with fresh data, so that is the first "마지막 갱신". Only the
  // client shows it (the banner never renders while connected), so SSR time cannot mismatch.
  const [lastUpdate, setLastUpdate] = useState(() =>
    eventTime(new Date().toISOString(), timezone, new Date()),
  )
  const [attempt, setAttempt] = useState(0)

  // Effect events: a new router object or time zone must not reopen the stream.
  const received = useEffectEvent(() => {
    setOnline(true)
    setLastUpdate(eventTime(new Date().toISOString(), timezone, new Date()))
  })
  const refreshPage = useEffectEvent(() => router.refresh())

  useEffect(() => {
    const source = new EventSource('/api/stream')
    let refresh: ReturnType<typeof setTimeout> | undefined
    let retry: ReturnType<typeof setTimeout> | undefined
    source.onopen = () => received()
    source.addEventListener('check', () => {
      received()
      refresh ??= setTimeout(() => {
        refresh = undefined
        refreshPage()
      }, REFRESH_DELAY_MS)
    })
    source.onerror = () => {
      source.close()
      setOnline(false)
      retry = setTimeout(() => setAttempt((n) => n + 1), RETRY_MS)
    }
    return () => {
      source.close()
      clearTimeout(refresh)
      clearTimeout(retry)
    }
  }, [attempt])

  function reconnect() {
    setAttempt((n) => n + 1)
  }

  return (
    <LiveContext value={{ lastUpdate, online, reconnect }}>
      {children}
    </LiveContext>
  )
}
