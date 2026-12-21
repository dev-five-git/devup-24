'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'

import { TextLink } from '@/components/common/TextLink'

/**
 * [알림 채널 새로 만들기 ↗] (05-2 4:4311): opens 알림 채널 in a new tab so nothing typed here
 * is lost; back on this tab the list of 알림 받을 곳 is loaded again so the new channel shows.
 */
export function NewChannelLink() {
  const router = useRouter()
  const away = useRef(false)
  useEffect(() => {
    function back() {
      if (!away.current || document.visibilityState !== 'visible') return
      away.current = false
      router.refresh()
    }
    window.addEventListener('focus', back)
    document.addEventListener('visibilitychange', back)
    return () => {
      window.removeEventListener('focus', back)
      document.removeEventListener('visibilitychange', back)
    }
  }, [router])
  return (
    <span onClickCapture={() => (away.current = true)}>
      <TextLink
        external
        href="/channels?new=1"
        icon="plus"
        iconPosition="start"
      >
        알림 채널 새로 만들기
      </TextLink>
    </span>
  )
}
