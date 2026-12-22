'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'

import { TextLink } from '@/components/common/TextLink'
import { withCustomer } from '@/lib/customer'

/**
 * [알림 채널 새로 만들기 ↗] (05-2 4:4311): opens 알림 채널 in a new tab so nothing typed here
 * is lost; back on this tab the list of 알림 받을 곳 is loaded again so the new channel shows.
 * The new channel is the monitor's customer's, so that tab does not ask in 전체 보기.
 */
export function NewChannelLink({ customerId }: { customerId: number }) {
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
        href={withCustomer('/channels?new=1', customerId)}
        icon="plus"
        iconPosition="start"
      >
        알림 채널 새로 만들기
      </TextLink>
    </span>
  )
}
