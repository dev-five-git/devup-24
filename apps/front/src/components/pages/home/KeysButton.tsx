'use client'

import { useTransition } from 'react'

import { chooseCustomer } from '@/actions/customers'
import { Button } from '@/components/common/Button'
import { leaveFor } from '@/lib/leave-for'

/**
 * [API 키 보기] of the band (SCR-03-K1). With another customer's key among them the list opens in
 * 전체 보기: in the chosen one's it would not be there (하린 12/22).
 */
export function KeysButton({ everyone }: { everyone: boolean }) {
  const [pending, start] = useTransition()
  if (!everyone)
    return (
      <Button href="/api-keys" size="sm" touch variant="secondary">
        API 키 보기
      </Button>
    )
  return (
    <Button
      aria-busy={pending}
      onClick={() =>
        start(async () => leaveFor(await chooseCustomer(null, '/api-keys')))
      }
      size="sm"
      touch
      variant="secondary"
    >
      API 키 보기
    </Button>
  )
}
