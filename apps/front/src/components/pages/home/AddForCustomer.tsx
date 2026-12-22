'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { Button } from '@/components/common/Button'
import { CustomerPicker } from '@/components/customers/CustomerPicker'
import { type Customer, withCustomer } from '@/lib/customer'

/**
 * [감시 대상 추가] and [첫 감시 대상 추가]: a link, or in 전체 보기 the customer first (03-6-2) and
 * then the same address with ?customer=.
 */
export function AddForCustomer({
  ask,
  href,
  children,
}: {
  /** 전체 보기: the customers to choose from. null: one is chosen already. */
  ask: Customer[] | null
  href: string
  children: string
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  if (!ask)
    return (
      <Button href={href} icon="plus">
        {children}
      </Button>
    )
  return (
    <>
      <Button icon="plus" onClick={() => setOpen(true)}>
        {children}
      </Button>
      {open && (
        <CustomerPicker
          customers={ask}
          onClose={() => setOpen(false)}
          onNext={(id) => router.push(withCustomer(href, id))}
        />
      )}
    </>
  )
}
