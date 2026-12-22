'use client'

import { useRouter } from 'next/navigation'
import { type ReactNode, useEffect, useEffectEvent, useState } from 'react'

import { VisuallyHidden } from '@/components/common/VisuallyHidden'
import { withBase } from '@/lib/base-path'
import { eventTime } from '@/lib/timezone'

import { DISCONNECTED, LiveContext, RECONNECTED } from './live-context'

/** SCR-03-7: "30초마다 저절로 다시 연결합니다". */
export const RETRY_MS = 30_000
/** Several checks finishing together cause one refresh. */
export const REFRESH_DELAY_MS = 1000
/** How long a click or a save may take to open the next page; a refresh waits no longer. */
export const MOVE_MS = 4000
const LOOK_AGAIN_MS = 100

/**
 * Keeps the signed-in screens live (SCR-03 화면 설명 12: 5초 안에 반영): listens to the API's
 * server-sent "check" events and re-renders the server components; on a dropped connection
 * LiveBadge and ConnectionBanner show SCR-03-7 and it retries every 30 seconds.
 *
 * A refresh takes the place of a move still on its way (vinext 1.0 to 1.4): the link pressed does
 * not open, and a form that was saved comes back empty. So it waits for the address to change.
 * 마지막 갱신 moves only when the screen's data is refreshed, never on a failed attempt.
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
  const [connecting, setConnecting] = useState(false)
  // Read once by screen readers: the banner title when the stream drops, then
  // '다시 연결했습니다' when it comes back.
  const [announcement, setAnnouncement] = useState('')
  // The page was rendered with fresh data, so that is the first "마지막 갱신". Only the
  // client shows it (the banner never renders while connected), so SSR time cannot mismatch.
  const [lastUpdate, setLastUpdate] = useState(() =>
    eventTime(new Date().toISOString(), timezone, new Date()),
  )
  const [attempt, setAttempt] = useState(0)

  // Effect events read the latest state without reopening the stream.
  const refreshPage = useEffectEvent(() => {
    router.refresh()
    setLastUpdate(eventTime(new Date().toISOString(), timezone, new Date()))
  })
  const opened = useEffectEvent(() => {
    setConnecting(false)
    if (online) return
    setOnline(true)
    setAnnouncement(RECONNECTED)
    // Checks finished while the stream was down: catch up at once.
    refreshPage()
  })
  const failed = useEffectEvent(() => {
    setConnecting(false)
    if (!online) return
    setOnline(false)
    setAnnouncement(DISCONNECTED)
  })

  useEffect(() => {
    const source = new EventSource(withBase('/api/stream'))
    let refresh: ReturnType<typeof setTimeout> | undefined
    let retry: ReturnType<typeof setTimeout> | undefined
    // The address when something that may open another page was pressed or sent.
    let leaving: string | undefined
    let stayed: ReturnType<typeof setTimeout> | undefined
    function mayLeave(event: Event) {
      const { target, type } = event
      if (type === 'click' && !(target as Element).closest('a, button')) return
      leaving = window.location.href
      clearTimeout(stayed)
      stayed = setTimeout(() => {
        leaving = undefined
      }, MOVE_MS)
    }
    document.addEventListener('click', mayLeave, true)
    document.addEventListener('submit', mayLeave, true)
    function refreshIn(delay: number, patience: number) {
      refresh = setTimeout(() => {
        if (patience > 0 && leaving === window.location.href) {
          refreshIn(LOOK_AGAIN_MS, patience - LOOK_AGAIN_MS)
          return
        }
        refresh = undefined
        refreshPage()
      }, delay)
    }
    source.onopen = () => opened()
    source.addEventListener('check', () => {
      if (refresh === undefined) refreshIn(REFRESH_DELAY_MS, MOVE_MS)
    })
    source.onerror = () => {
      source.close()
      failed()
      retry = setTimeout(() => {
        setConnecting(true)
        setAttempt((n) => n + 1)
      }, RETRY_MS)
    }
    return () => {
      source.close()
      document.removeEventListener('click', mayLeave, true)
      document.removeEventListener('submit', mayLeave, true)
      clearTimeout(stayed)
      clearTimeout(refresh)
      clearTimeout(retry)
    }
  }, [attempt])

  function reconnect() {
    setConnecting(true)
    setAttempt((n) => n + 1)
  }

  return (
    <LiveContext value={{ connecting, lastUpdate, online, reconnect }}>
      {/* Before the page: after it, its 1px would make a page that just fits scroll. */}
      <VisuallyHidden as="output">{announcement}</VisuallyHidden>
      {children}
    </LiveContext>
  )
}
