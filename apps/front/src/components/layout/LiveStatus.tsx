'use client'

import { useRouter } from 'next/navigation'
import {
  type ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react'

import { VisuallyHidden } from '@/components/common/VisuallyHidden'
import { withBase } from '@/lib/base-path'
import { eventTime } from '@/lib/timezone'
import { MoveContext } from '@/lib/useMove'

import { DISCONNECTED, LiveContext, RECONNECTED } from './live-context'
import { useSureMove } from './useSureMove'

/** SCR-03-7: "30초마다 저절로 다시 연결합니다". */
export const RETRY_MS = 30_000
/** Several checks finishing together cause one refresh. */
export const REFRESH_DELAY_MS = 1000

/**
 * Keeps the signed-in screens live (SCR-03 화면 설명 12: 5초 안에 반영): listens to the API's
 * server-sent "check" events and re-renders the server components; on a dropped connection
 * LiveBadge and ConnectionBanner show SCR-03-7 and it retries every 30 seconds.
 * While a page is being opened the refresh waits for it: it would take its place (useSureMove).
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
  const missed = useRef(false)
  const { move, moving } = useSureMove(() => {
    if (!missed.current) return
    missed.current = false
    refresh()
  })

  function refresh() {
    router.refresh()
    setLastUpdate(eventTime(new Date().toISOString(), timezone, new Date()))
  }
  function catchUp() {
    if (moving) missed.current = true
    else refresh()
  }
  // Effect events read the latest state without reopening the stream.
  const refreshPage = useEffectEvent(() => catchUp())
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
    let soon: ReturnType<typeof setTimeout> | undefined
    let retry: ReturnType<typeof setTimeout> | undefined
    source.onopen = () => opened()
    source.addEventListener('check', () => {
      soon ??= setTimeout(() => {
        soon = undefined
        refreshPage()
      }, REFRESH_DELAY_MS)
    })
    source.onerror = () => {
      source.close()
      failed()
      retry = setTimeout(() => {
        setConnecting(true)
        setAttempt((n) => n + 1)
      }, RETRY_MS)
    }
    // A page left behind may be kept for Back, and its stream with it: a few of them use up the
    // browser's six connections to the server.
    function leave() {
      source.close()
    }
    function back(event: PageTransitionEvent) {
      if (!event.persisted) return
      setAttempt((n) => n + 1)
      refreshPage()
    }
    window.addEventListener('pagehide', leave)
    window.addEventListener('pageshow', back)
    return () => {
      window.removeEventListener('pagehide', leave)
      window.removeEventListener('pageshow', back)
      source.close()
      clearTimeout(soon)
      clearTimeout(retry)
    }
  }, [attempt])

  function reconnect() {
    setConnecting(true)
    setAttempt((n) => n + 1)
  }

  return (
    <LiveContext
      value={{ connecting, lastUpdate, online, reconnect, refresh: catchUp }}
    >
      {/* Before the page: after it, its 1px would make a page that just fits scroll. */}
      <VisuallyHidden as="output">{announcement}</VisuallyHidden>
      <MoveContext value={move}>{children}</MoveContext>
    </LiveContext>
  )
}
